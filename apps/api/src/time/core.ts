import { settle } from '../ideas/ballots.js'
import { learningReminders } from '../training/review.js'
import { reconcile } from '../tasks/creation.js'
import { reminders } from '../tasks/store.js'
import { messagingAccessEnded } from '../messages/access.js'
import { depart } from '../schedule/store.js'
import { scheduleReminders, stopFlag } from '../schedule/clock.js'
import type { WorkSession, TimeRequest } from '../../generated/client.js'
import { audit, Problem, type Tx, type Identity } from '../security.js'
import {
  defaults,
  duration,
  hour,
  lastPause,
  type Member,
  type Pause,
  type Snapshot,
} from '../../../../packages/shared/time.js'

export const fail = (message: string): never => {
  throw new Problem(409, message)
}
export function requireRight(valid: unknown): asserts valid {
  if (!valid) throw new Problem(403, 'You do not have permission for this time record.')
}
export const team = async (tx: Tx, businessId: string) => tx.$queryRaw<
  (Member & { memberId: string })[]
>`
 SELECT m.id AS "memberId",u.id,m.role,u.name,u.status,
 coalesce(r.enabled AND m.role='PARTNER' AND u.status='ACTIVE',false) AS reviewer
 FROM "Membership" m JOIN "User" u ON u.id=m."userId" LEFT JOIN "TimeReviewer" r ON r."memberId"=m.id
 WHERE m."businessId"=${businessId}::uuid ORDER BY m."joinedAt",m.id`
export type Worker = Awaited<ReturnType<typeof team>>[number]
export const canEdit = (actor: Member, target: Member) =>
  actor.id === target.id ||
  actor.role === 'OWNER' ||
  (actor.role === 'MANAGER' && target.role === 'PARTNER')
export const mayReview = (actor: Member, target: Member) =>
  actor.status === 'ACTIVE' &&
  actor.id !== target.id &&
  (actor.role !== 'PARTNER' || (actor.reviewer && target.role === 'OWNER'))
export const candidates = (people: Worker[], target: Worker, actorId: string) =>
  people.filter((m) => mayReview(m, target) && actorId !== m.id)
export const canOverride = (person: Worker, subject: Worker, initiator: string, eligible: Worker[]) =>
  person.role === 'OWNER' && person.id === subject.id && person.id === initiator && !eligible.length
export const span = (s: WorkSession) => ({
  start: +s.start,
  end: s.end ? +s.end : null,
  pauses: s.pauses as Pause[],
})
export function snapshot(s: WorkSession, now = Date.now()): Snapshot {
  const t = span(s)
  return { ...t, summary: s.summary, net: duration(t, now).net }
}
export const conflict = (tx: Tx, memberId: string, id: string | undefined, value: Snapshot) =>
  tx.workSession.findFirst({
    where: {
      memberId,
      id: id ? { not: id } : undefined,
      state: { in: ['Open', 'Accepted'] },
      start: { lt: new Date(value.end!) },
      OR: [{ end: null }, { end: { gt: new Date(value.start) } }],
    },
    select: { id: true },
  })
export async function notify(tx: Tx, ids: string[], event: string, message: string, sessionId?: string) {
  const data = [...new Set(ids)].map((userId) => ({ userId, event, message, sessionId }))
  if (data.length) await tx.timeNotice.createMany({ data, skipDuplicates: true })
}
export const policy = async (tx: Tx, businessId: string) =>
  (await tx.timePolicy.findUnique({ where: { businessId } }))?.hours ?? defaults
// Adapter sends UTC wall fields and normalizes returned offsets to +00.
// Pin this transaction only, after the existing account/session checks.
export async function timeZone(tx: Tx) {
  await tx.$executeRawUnsafe("SET LOCAL TIME ZONE 'UTC'")
}
export async function context(tx: Tx, user: Identity) {
  await timeZone(tx)
  const people = await team(tx, user.businessId)
  const me = people.find((m) => m.id === user.viewer.id)!
  return {
    tx,
    people,
    me,
    businessId: user.businessId,
    now: new Date(),
    hours: await policy(tx, user.businessId),
  }
}
export type Context = Awaited<ReturnType<typeof context>>
export function subject(c: Context, s: WorkSession) {
  const m = c.people.find((p) => p.memberId === s.memberId)
  requireRight(m)
  return m
}
export const log = (
  c: Context,
  action: string,
  id: string,
  changes: Record<string, string | number | boolean> = {},
) => audit(c.tx, c.businessId, c.me.id, action, 'WorkSession', id, changes)

export async function openReview(
  c: Context,
  s: WorkSession,
  kind: string,
  reason: string,
  proposed = snapshot(s),
) {
  const original = snapshot(s)
  const adjustment = kind === 'Voiding' ? -original.net : proposed.net - original.net
  const request = await c.tx.timeRequest.create({
    data: {
      actorId: c.me.id,
      sessionId: s.id,
      kind,
      reason,
      version: s.version,
      original,
      proposed,
      adjustment,
    },
  })
  const target = subject(c, s)
  const reviewers = candidates(c.people, target, c.me.id)
  await notify(
    c.tx,
    [target.id, ...reviewers.map((m) => m.id)],
    request.id,
    kind + ' submitted for review · ' + target.name,
    s.id,
  )
  await log(c, 'TIME_REQUESTED', s.id, { kind, requestId: request.id, adjustment })
  return request
}
export const pending = { state: { in: ['Pending', 'Clarification'] } }
export async function apply(c: Context, s: WorkSession, r: TimeRequest, accepted: boolean) {
  const link = await c.tx.shiftWork.findUnique({ where: { sessionId: s.id } })
  if (accepted && link?.assignmentId)
    await c.tx.shiftAssignment.updateMany({
      where: { id: link.assignmentId, resolution: { not: '' } },
      data: { resolution: 'Needs review', version: { increment: 1 } },
    })
  const p = r.proposed as Snapshot
  const update = accepted
    ? {
        start: new Date(p.start),
        end: new Date(p.end!),
        pauses: p.pauses,
        summary: p.summary,
        state: r.kind === 'Voiding' ? 'Voided' : 'Accepted',
        flag: '',
      }
    : s.state === 'Needs review'
      ? { state: 'Rejected' }
      : {}
  await c.tx.workSession.update({ where: { id: s.id }, data: { ...update, version: { increment: 1 } } })
}

export async function checkThresholds(
  tx: Tx,
  s: WorkSession,
  people: Worker[],
  hours: number[],
  now: Date,
) {
  if (s.end) return s
  const time = span(s)
  const net = duration(time, +now).net
  const worker = people.find((m) => m.memberId === s.memberId)!
  const alerts = [
    'Your timer is still running.',
    'Please confirm that you are still working.',
    'Long session needs review.',
    'Check for a forgotten clock-out and reconcile the time.',
  ]
  for (const [i, h] of hours.entries()) {
    if (net < h * hour) continue
    const result = await tx.clockEvent.createMany({
      data: [
        {
          sessionId: s.id,
          actorId: worker.id,
          at: now,
          action: 'Reminder',
          threshold: i + 1,
          snapshot: { hours: h },
        },
      ],
      skipDuplicates: true,
    })
    if (result.count) {
      const reviewers = i >= 2 ? candidates(people, worker, worker.id) : []
      await notify(
        tx,
        [worker.id, ...reviewers.map((p) => p.id)],
        s.id + '-reminder-' + i,
        h + ' hours · ' + worker.name + ' · ' + alerts[i],
        s.id,
      )
    }
  }
  const flag =
    net >= hours[3] * hour ? 'Reconcile' : net >= hours[2] * hour && !s.flag ? 'Long session' : s.flag
  return s.flag === flag ? s : tx.workSession.update({ where: { id: s.id }, data: { flag } })
}
export async function sweep(tx: Tx) {
  await timeZone(tx)
  const sessions = await tx.workSession.findMany({ where: { end: null } })
  const business = await tx.business.findFirst()
  if (!business) return
  const members = await team(tx, business.id)
  await settle(tx, business.id)
  await scheduleReminders(tx, business.id, members, new Date())
  await reminders(tx, business.id, members, new Date())
  const hours = await policy(tx, business.id)
  if (members.length && (await tx.learningItem.count({ where: { businessId: business.id } })))
    await learningReminders({
      tx,
      people: members,
      businessId: business.id,
      me: members[0],
      now: new Date(),
      hours,
    })
  for (const s of sessions) await checkThresholds(tx, s, members, hours, new Date())
}
export async function stop(c: Context, s: WorkSession, suspended = false) {
  const target = subject(c, s)
  const t = span(s)
  if (+c.now < (lastPause(t)?.start ?? t.pauses.at(-1)?.end ?? t.start))
    fail('Server clock changed. Refresh and check the timer.')
  const pause = lastPause(t)
  if (pause) pause.end = +c.now
  const activities = await c.tx.workActivity.findMany({
    where: { sessionId: s.id, done: true, removed: false },
    orderBy: { createdAt: 'asc' },
  })
  const summary = activities
    .map((a) => a.text)
    .join('. ')
    .slice(0, 4000)
  const row = await c.tx.workSession.update({
    where: { id: s.id },
    data: {
      end: c.now,
      pauses: t.pauses,
      summary,
      state: 'Summary required',
      flag: suspended ? 'Access ended' : await stopFlag(c, s),
      version: { increment: 1 },
    },
  })
  await c.tx.clockEvent.create({
    data: {
      sessionId: s.id,
      action: suspended ? 'Access ended' : 'Clock out',
      at: c.now,
      actorId: c.me.id,
      snapshot: snapshot(row),
    },
  })
  await log(c, suspended ? 'TIME_ACCESS_STOPPED' : 'CLOCK_OUT', s.id)
  await notify(
    c.tx,
    [target.id, ...candidates(c.people, target, target.id).map((p) => p.id)],
    'summary-' + s.id,
    suspended
      ? 'Access ended · reconcile the stopped timer for ' + target.name
      : 'Work summary required · ' + target.name,
    s.id,
  )
}
export async function memberChanged(tx: Tx, user: Identity, id: string, accessEnded: boolean) {
  const c = await context(tx, user)
  const m = c.people.find((p) => p.id === id)!
  const off = await tx.timeReviewer.updateMany({
    where: { memberId: m.memberId, enabled: true },
    data: { enabled: false },
  })
  if (off.count) await changeReviewer(c, m, false)
  if (accessEnded) {
    await depart(c, m)
    await (await import('../inventory/store.js')).reconcile(c, id)
    await reconcile(c, id)
    await messagingAccessEnded(c, id)
    const s = await tx.workSession.findFirst({ where: { memberId: m.memberId, end: null } })
    if (s) await stop(c, await checkThresholds(tx, s, c.people, c.hours, c.now), true)
  }
}
export async function changeReviewer(c: Context, m: Worker, enabled: boolean) {
  await c.tx.timeReviewer.upsert({
    where: { memberId: m.memberId },
    create: { memberId: m.memberId, enabled },
    update: { enabled },
  })
  const event = await audit(
    c.tx,
    c.businessId,
    c.me.id,
    enabled ? 'TIME_REVIEWER_ASSIGNED' : 'TIME_REVIEWER_REMOVED',
    'Membership',
    m.memberId,
  )
  await notify(
    c.tx,
    [m.id],
    event.id,
    enabled
      ? 'You are now a designated time reviewer for the owner.'
      : 'Your designated time reviewer permission was removed.',
  )
}
