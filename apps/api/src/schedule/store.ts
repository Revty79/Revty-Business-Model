import { validateAccess } from '../training/eligibility.js'
import type { Shift, ShiftAssignment } from '../../generated/client.js'
import { audit, Problem, type Tx } from '../security.js'
import { notify, fail, type Context, type Worker } from '../time/core.js'
import {
  standard,
  initialPreferences,
  type Definition,
  type Rule,
  type Policy,
  type Preferences,
  type ScheduleData,
  type Assignment,
} from '../../../../packages/shared/schedule.js'

export const millis = (v: Date | null) => (v ? +v : null)
export const date = (n: number | null) => (n === null ? null : new Date(n))
export const policyFor = async (tx: Tx, businessId: string) =>
  ((await tx.schedulePolicy.findUnique({ where: { businessId } }))?.settings as Policy | undefined) ??
  standard
export const zoneOf = async (c: Context) =>
  (await c.tx.businessSettings.findUniqueOrThrow({ where: { businessId: c.businessId } })).timezone
export const staff = (c: Context) =>
  c.people.filter((p) => p.status === 'ACTIVE' && p.role !== 'PARTNER').map((p) => p.id)
export function right(valid: unknown): asserts valid {
  if (!valid) throw new Problem(403, 'You cannot perform this scheduling action.')
}
export function check(
  valid: unknown,
  message = 'Schedule changed. Refresh and check the latest details.',
): asserts valid {
  if (!valid) fail(message)
}
export function person(c: Context, id: string) {
  const p = c.people.find((m) => m.id === id)
  check(p?.status === 'ACTIVE', 'Choose an active partner.')
  return p
}
export async function record(
  c: Context,
  action: string,
  targetId: string,
  details: object = {},
  changes: Record<string, string | number | boolean> = {},
) {
  // Only non-sensitive fields go into the shared audit feed.
  const e = await audit(c.tx, c.businessId, c.me.id, action, 'Schedule', targetId, changes)
  await c.tx.scheduleEvent.create({
    data: {
      id: e.id,
      actorId: c.me.memberId,
      action,
      targetId,
      snapshot: JSON.parse(JSON.stringify(details, (_, v) => (typeof v === 'bigint' ? String(v) : v))),
    },
  })
  return 'schedule/' + e.id
}
export const inform = (c: Context, ids: string[], event: string, message: string) =>
  notify(c.tx, ids, event, message)
export async function audience(c: Context, preference: 'news' | 'offers') {
  const prefs = await c.tx.partnerAvailability.findMany()
  return c.people
    .filter(
      (m) =>
        m.status === 'ACTIVE' &&
        ((prefs.find((p) => p.memberId === m.memberId)?.data as Preferences | undefined) ??
          initialPreferences)[preference],
    )
    .map((m) => m.id)
}
export function fields(d: Definition, labels: string[]) {
  const { start, end, opens, deadline, title, minimum, capacity, ...rest } = d
  return {
    start: new Date(start),
    end: new Date(end),
    opens: date(opens),
    deadline: date(deadline),
    title,
    minimum,
    capacity,
    details: { ...rest, labels },
  }
}
export async function validatedFields(c: Context, d: Definition) {
  await validateAccess(c, d)
  const rows = await c.tx.workCategory.findMany({ where: { id: { in: d.categories }, archived: false } })
  check(rows.length === d.categories.length, 'Choose distinct active work categories.')
  return fields(
    d,
    d.categories.map((id) => rows.find((r) => r.id === id)!.name),
  )
}
export function shape(s: Shift): Definition {
  const { title, minimum, capacity, start, end, opens, deadline } = s
  const { labels: _, ...rest } = s.details as Definition & { labels: string[] }
  return {
    ...rest,
    title,
    minimum,
    capacity,
    start: +start,
    end: +end,
    opens: millis(opens),
    deadline: millis(deadline),
  }
}
export async function readSchedule(c: Context, internal = false): Promise<ScheduleData> {
  const { tx, me, people, businessId } = c
  const admin = internal || me.role !== 'PARTNER'
  const byMember = new Map(people.map((p) => [p.memberId, p]))
  const who = (id: string) => byMember.get(id)!
  const visible = (id: string) => admin || id === me.memberId
  const business = { businessId }
  const prefs = await tx.partnerAvailability.findMany({ where: { member: business } })
  const config = await tx.schedulePolicy.findUnique({ where: { businessId } })
  const shifts = await tx.shift.findMany({
    where: { creator: business, ...(!admin ? { publishedAt: { not: null } } : {}) },
    include: { assignments: { orderBy: { slot: 'asc' } } },
    orderBy: [{ start: 'asc' }, { id: 'asc' }],
  })
  const history = await tx.scheduleEvent.findMany({
    where: {
      actor: business,
      OR: [{ action: 'ATTENDANCE_RESOLVED' }, { action: { startsWith: 'PROPOSAL_' } }],
    },
    orderBy: { at: 'asc' },
  })
  const events = (targetId: string) =>
    history
      .filter((e) => e.targetId === targetId)
      .map((e) => ({
        action: e.action,
        at: +e.at,
        name: who(e.actorId).name,
        text: (e.snapshot as { text?: string }).text ?? '',
      }))
  const offers = await tx.shiftExchange.findMany({
    where: { offered: { member: business } },
    include: { offered: true },
    orderBy: { createdAt: 'desc' },
  })
  const exchangeHistory = new Set(
    offers
      .filter((o) => o.offered.memberId === me.memberId || o.receiverId === me.memberId)
      .flatMap((o) => [o.offeredId, o.swapId]),
  )
  const assignment = (a: ShiftAssignment): Assignment => ({
    id: a.id,
    shiftId: a.shiftId,
    userId: who(a.memberId).id,
    name: who(a.memberId).name,
    version: a.version,
    slot: a.slot,
    state: a.state,
    start: +a.start,
    end: +a.end,
    claimedAt: +a.claimedAt,
    closedAt: millis(a.closedAt),
    late: a.late,
    remaining: a.remaining,
    noticeMs: a.noticeMs === null ? null : Number(a.noticeMs),
    resolution: visible(a.memberId) ? a.resolution : '',
    decision: visible(a.memberId) ? a.decision : '',
    explanation: visible(a.memberId) ? a.explanation : '',
    reviews: visible(a.memberId) ? events(a.id) : [],
  })
  const requests = await tx.shiftProposal.findMany({
    where: { member: business, ...(!admin ? { memberId: me.memberId } : {}) },
    orderBy: { createdAt: 'desc' },
  })
  return {
    shifts: shifts.map((s) => ({
      ...shape(s),
      labels: (s.details as { labels: string[] }).labels,
      id: s.id,
      state: s.state,
      creator: who(s.creatorId).name,
      priority: s.priorityId ? who(s.priorityId).id : null,
      seriesId: s.seriesId,
      ordinal: s.ordinal,
      version: s.version,
      publishedAt: millis(s.publishedAt),
      assignments: s.assignments
        .filter((a) => visible(a.memberId) || a.state === 'Claimed' || exchangeHistory.has(a.id))
        .map(assignment),
    })),
    policy: (config?.settings as Policy | undefined) ?? standard,
    version: config?.version ?? 0,
    availability: prefs
      .filter((p) => visible(p.memberId))
      .map((p) => ({ userId: who(p.memberId).id, data: p.data as Preferences })),
    templates: admin
      ? (
          await tx.shiftTemplate.findMany({
            where: { creator: business },
            orderBy: { createdAt: 'desc' },
          })
        ).map((t) => ({ id: t.id, data: t.data as Definition }))
      : [],
    series: admin
      ? (await tx.shiftSeries.findMany({ where: { shifts: { some: { creator: business } } } })).map(
          (r) => ({ ...r, rule: r.rule as Rule, anchor: r.anchor as Definition }),
        )
      : [],
    exchanges: offers
      .filter(
        (o) =>
          visible(o.offered.memberId) ||
          o.receiverId === me.memberId ||
          (!o.receiverId && o.state === 'Offered'),
      )
      .map((o) => ({
        id: o.id,
        state: o.state,
        offeredId: o.offeredId,
        receiver: o.receiverId ? who(o.receiverId).id : null,
        swapId: o.swapId,
        issue: o.issue,
        createdAt: +o.createdAt,
        decidedAt: millis(o.decidedAt),
      })),
    proposals: requests
      .filter((r) => visible(r.memberId))
      .map((r) => ({
        id: r.id,
        userId: who(r.memberId).id,
        data: r.data as Definition,
        benefit: r.benefit,
        response: r.response,
        state: r.state,
        version: r.version,
        shiftId: r.shiftId,
        history: events(r.id),
      })),
  }
}

export async function invalidate(c: Context, ids: string[], member?: Worker) {
  if (!ids.length && !member) return
  const exchanges = await c.tx.shiftExchange.findMany({
    where: {
      state: { in: ['Offered', 'Review'] },
      OR: [
        { offeredId: { in: ids } },
        { swapId: { in: ids } },
        ...(member ? [{ receiverId: member.memberId }] : []),
      ],
    },
    include: { offered: true },
  })
  for (const e of exchanges) {
    await c.tx.shiftExchange.update({
      where: { id: e.id },
      data: { state: 'Withdrawn', decidedAt: c.now },
    })
    const event = await record(c, 'EXCHANGE_WITHDRAWN', e.id, e)
    await inform(
      c,
      c.people.filter((p) => [e.offered.memberId, e.receiverId].includes(p.memberId)).map((p) => p.id),
      event,
      'Exchange closed after an assignment or access change.',
    )
  }
}
export async function release(c: Context, a: ShiftAssignment, access = false, explanation = '') {
  const { tx, now } = c
  const s = await tx.shift.findUniqueOrThrow({ where: { id: a.shiftId } })
  const count = await tx.shiftAssignment.count({ where: { shiftId: s.id, state: 'Claimed' } })
  const noticeMs = +s.start - +now,
    late = noticeMs < (await policyFor(tx, c.businessId)).notice * 3600000
  const remaining = s.capacity - count + 1
  const data = {
    state: 'Released',
    closedAt: now,
    noticeMs: BigInt(noticeMs),
    remaining,
    late,
    explanation,
    version: { increment: 1 },
  }
  await tx.shiftAssignment.update({ where: { id: a.id }, data })
  await invalidate(c, [a.id])
  const event = await record(
    c,
    'SHIFT_RELEASED',
    a.id,
    { ...a, ...data },
    { shiftId: s.id, late, access, noticeMs, remaining },
  )
  const supervised =
    shape(s)
      .access?.positions.filter((p) => p.mode !== 'Independent')
      .map((p) => p.slot) ?? []
  const independent = supervised.length
    ? await tx.shiftAssignment.count({
        where: { shiftId: s.id, state: 'Claimed', slot: { notIn: supervised } },
      })
    : count - 1
  const shortage = independent < s.minimum
  const subject = c.people.find((m) => m.memberId === a.memberId)!
  await inform(
    c,
    [subject.id, ...(access || shortage || noticeMs <= 0 ? staff(c) : [])],
    event,
    s.title +
      ' · Released by ' +
      subject.name +
      (shortage ? ' · Staffing shortage' : '') +
      (access || noticeMs <= 0 ? ' · Needs review' : ''),
  )
}
export async function depart(c: Context, m: Worker) {
  const where = { memberId: m.memberId, state: 'Claimed', end: { gt: c.now } }
  for (const a of await c.tx.shiftAssignment.findMany({ where })) await release(c, a, true)
  await invalidate(c, [], m)
  for (const s of await c.tx.shift.findMany({ where: { priorityId: m.memberId, end: { gt: c.now } } })) {
    await c.tx.shift.update({
      where: { id: s.id },
      data: { priorityId: null, version: { increment: 1 } },
    })
    const event = await record(c, 'FIRST_OFFER_ENDED', s.id, { priority: m.memberId })
    await inform(c, await audience(c, 'news'), event, s.title + ' · Now open to the team')
  }
}
