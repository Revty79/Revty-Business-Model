import { idea, ideaInput } from '../ideas/actions.js'
import { learningInput, learn } from '../training/actions.js'
import { taskInput, perform } from '../tasks/actions.js'
import { reconcile } from '../tasks/creation.js'
import { scheduleAction, scheduleInput } from '../schedule/actions.js'
import { associate, respondToEnd } from '../schedule/clock.js'
import { z } from 'zod'
import type { WorkSession } from '../../generated/client.js'
import {
  duration,
  lastPause,
  validSpan,
  type Snapshot,
  concerns,
} from '../../../../packages/shared/time.js'
import { audit, Problem } from '../security.js'
import {
  apply,
  candidates,
  canEdit,
  canOverride,
  changeReviewer,
  checkThresholds,
  conflict,
  fail,
  log,
  mayReview,
  notify,
  openReview,
  pending,
  requireRight,
  snapshot,
  span,
  stop,
  subject,
  type Context,
} from './core.js'

const id = z.uuid(),
  note = z.string().trim().max(1000),
  reason = note.min(1)
const summary = z.string().trim().min(1).max(4000)
const entry = { id, version: z.int().positive() }
const activity = z.strictObject({
  categoryId: id,
  text: z.string().trim().min(1).max(220),
  notes: note,
  done: z.boolean(),
})
const instant = z.int().min(0).max(8640000000000000)
const interval = z.strictObject({ start: instant, end: instant })
const timing = interval.extend({ pauses: z.array(interval).max(200), summary })
const command = z.discriminatedUnion('action', [
  z.strictObject({ action: z.literal('idea'), viewer: id, command: ideaInput }),
  z.strictObject({ action: z.literal('learn'), viewer: id, command: learningInput }),
  z.strictObject({ action: z.literal('task'), viewer: id, command: taskInput }),
  z.strictObject({ action: z.literal('schedule'), command: scheduleInput }),
  z.strictObject({
    action: z.literal('shiftEnd'),
    ...entry,
    answer: z.enum(['Continue', 'Extension', 'Earlier']),
    text: note,
    end: instant.optional(),
    summary: summary.optional(),
  }),
  z.strictObject({ action: z.literal('in'), assignment: id.nullable().optional() }),
  z.strictObject({ action: z.enum(['out', 'resume', 'confirm']), ...entry }),
  z.strictObject({ action: z.literal('pause'), ...entry, note: note.default('') }),
  z.strictObject({ action: z.literal('activity'), ...entry, activity, activityId: id.optional() }),
  z.strictObject({ action: z.literal('remove'), ...entry, activityId: id }),
  z.strictObject({
    action: z.literal('summary'),
    ...entry,
    summary,
    draft: z.boolean().default(false),
    reason: note.default(''),
  }),
  z.strictObject({
    action: z.literal('manual'),
    userId: id,
    span: timing,
    reason,
    activities: z.array(activity).max(40),
  }),
  z.strictObject({ action: z.literal('correct'), ...entry, span: timing, reason }),
  z.strictObject({ action: z.literal('void'), ...entry, reason }),
  z.strictObject({
    action: z.literal('decision'),
    ...entry,
    requestId: id,
    step: z.int().nonnegative(),
    decision: z.enum(['Accepted', 'Rejected', 'Clarification', 'Response']),
    reason: note,
    override: z.boolean().default(false),
  }),
  z.strictObject({ action: z.literal('dispute'), ...entry, concern: z.enum(concerns), reason }),
  z.strictObject({
    action: z.literal('discuss'),
    ...entry,
    disputeId: id,
    decision: z.enum(['Additional information', 'Under review', 'Resolved']),
    reason,
  }),
  z.strictObject({
    action: z.literal('category'),
    name: z.string().trim().min(1).max(60),
    categoryId: id.optional(),
    archived: z.boolean(),
  }),
  z.strictObject({ action: z.literal('assign'), userId: id, enabled: z.boolean() }),
  z.strictObject({
    action: z.literal('hours'),
    hours: z
      .array(z.int().min(1).max(168))
      .length(4)
      .refine((a) => a.every((v, i) => !i || a[i - 1] < v)),
  }),
  z.strictObject({ action: z.literal('read'), noticeId: id.optional() }),
])
type Input = z.infer<typeof command>
const stale = () => fail('This record changed. Refresh and review the latest details before continuing.')
async function addActivity(
  c: Context,
  s: WorkSession,
  a: z.infer<typeof activity>,
  activityId?: string,
) {
  const existing = activityId
    ? await c.tx.workActivity.findFirst({ where: { id: activityId, sessionId: s.id, removed: false } })
    : null
  if (activityId && !existing) throw new Problem(409, 'Refresh the activity list.')
  const category = await c.tx.workCategory.findUnique({ where: { id: a.categoryId } })
  if (!category || (category.archived && existing?.categoryId !== category.id))
    throw new Problem(409, 'Choose an available category.')
  const label = existing?.categoryId === category.id ? existing.label : category.name
  if (existing) await c.tx.workActivity.update({ where: { id: existing.id }, data: { ...a, label } })
  else await c.tx.workActivity.create({ data: { sessionId: s.id, ...a, label } })
}
function checked(t: z.infer<typeof timing>, c: Context): Snapshot {
  if (!validSpan(t, +c.now))
    throw new Problem(
      400,
      'Use a past start and end, with ordered, separate pauses inside the session and positive working time.',
    )
  return { ...t, net: duration(t, +c.now).net }
}
async function administrative(c: Context, x: Exclude<Input, { id: string }>) {
  const { tx, me, people, businessId, now } = c
  switch (x.action) {
    case 'idea':
      requireRight(x.viewer === me.id)
      return idea(c, x.command)
    case 'learn':
      requireRight(x.viewer === me.id)
      return learn(c, x.command)
    case 'task':
      requireRight(x.viewer === me.id)
      return perform(c, x.command)
    case 'schedule':
      await scheduleAction(c, x.command)
      return reconcile(c)
    case 'read':
      await tx.timeNotice.updateMany({
        where: { userId: me.id, id: x.noticeId, read: false },
        data: { read: true },
      })
      return
    case 'category': {
      requireRight(me.role !== 'PARTNER')
      const previous = x.categoryId
        ? await tx.workCategory.findUnique({ where: { id: x.categoryId } })
        : null
      if (x.categoryId && !previous) throw new Problem(404, 'Category unavailable.')
      if (previous?.builtIn && previous.name !== x.name)
        throw new Problem(403, 'Only custom categories can be renamed.')
      if (
        await tx.workCategory.findFirst({
          where: { name: { equals: x.name, mode: 'insensitive' }, id: { not: x.categoryId } },
        })
      )
        fail('Choose a different category name.')
      const fields = { name: x.name, archived: x.archived }
      const row = previous
        ? await tx.workCategory.update({ where: { id: previous.id }, data: fields })
        : await tx.workCategory.create({ data: fields })
      await audit(tx, businessId, me.id, 'WORK_CATEGORY_CHANGED', 'WorkCategory', row.id, {
        archived: row.archived,
      })
      return
    }
    case 'hours':
      requireRight(me.role === 'OWNER')
      await tx.timePolicy.upsert({
        where: { businessId },
        create: { businessId, hours: x.hours },
        update: { hours: x.hours },
      })
      await audit(tx, businessId, me.id, 'TIME_REMINDERS_CHANGED', 'Business', businessId, {
        hours: x.hours,
      })
      return
    case 'assign': {
      requireRight(me.role === 'OWNER')
      const person = people.find((p) => p.id === x.userId)
      requireRight(person?.role === 'PARTNER' && person.status === 'ACTIVE')
      if (person.reviewer !== x.enabled) await changeReviewer(c, person, x.enabled)
      return
    }
    case 'in': {
      if (await tx.workSession.findFirst({ where: { memberId: me.memberId, end: null } }))
        fail('You already have a running or paused session. Refresh to see it.')
      const row = await tx.workSession.create({
        data: { memberId: me.memberId, authorId: me.id, start: now },
      })
      await associate(c, row, x.assignment)
      await tx.clockEvent.create({
        data: { actorId: me.id, sessionId: row.id, action: 'Clock in', at: now },
      })
      await log(c, 'CLOCK_IN', row.id)
      return
    }
    case 'manual': {
      const person = people.find((p) => p.id === x.userId)
      requireRight(person && canEdit(me, person))
      const value = checked(x.span, c)
      const overlap = await conflict(tx, person.memberId, undefined, value)
      const row = await tx.workSession.create({
        data: {
          memberId: person.memberId,
          authorId: me.id,
          start: new Date(value.start),
          end: new Date(value.end!),
          pauses: value.pauses,
          summary: value.summary,
          method: 'Manual',
          state: 'Needs review',
          flag: overlap ? 'Overlap' : '',
        },
      })
      await associate(c, row)
      for (const a of x.activities) await addActivity(c, row, a)
      await openReview(c, row, 'Manual entry', x.reason)
      return
    }
  }
}
async function live(c: Context, s: WorkSession, x: Input) {
  const { tx, me, now } = c
  requireRight(me.memberId === s.memberId)
  if (s.end) throw new Problem(409, 'The clock is already stopped. Refresh your history.')
  s = await checkThresholds(tx, s, c.people, c.hours, now)
  const t = span(s),
    p = lastPause(t)
  if (+now < (p?.start ?? t.pauses.at(-1)?.end ?? t.start))
    fail('Server clock changed. Refresh the timer.')
  const key = { sessionId: s.id, actorId: me.id, at: now }
  switch (x.action) {
    case 'shiftEnd':
      return respondToEnd(c, s, x.answer, x.text, x.end, x.summary)
    case 'out':
      return stop(c, s)
    case 'pause':
      if (p) fail('Work is already paused.')
      t.pauses.push({ start: +now, end: null })
      await tx.clockEvent.create({ data: { ...key, action: 'Pause', privateNote: x.note } })
      break
    case 'resume':
      if (!p) throw new Problem(409, 'Work is already running.')
      p.end = +now
      await tx.clockEvent.create({ data: { ...key, action: 'Resume' } })
      break
    case 'confirm':
      if (
        s.confirmedAt ||
        !(await tx.clockEvent.findFirst({ where: { sessionId: s.id, threshold: 2 } }))
      )
        fail('Confirmation is not required.')
      await tx.clockEvent.create({ data: { ...key, action: 'Confirmed' } })
      break
    default:
      throw new Problem(400, 'Invalid clock action.')
  }
  await tx.workSession.update({
    where: { id: s.id },
    data: {
      version: { increment: 1 },
      pauses: t.pauses,
      ...(x.action === 'confirm' ? { confirmedAt: now } : {}),
    },
  })
  await log(c, 'CLOCK_' + x.action.toUpperCase(), s.id)
}

async function decide(c: Context, s: WorkSession, x: Extract<Input, { action: 'decision' }>) {
  const { tx, me, people } = c
  const target = subject(c, s)
  const r = await tx.timeRequest.findFirst({
    where: { id: x.requestId, sessionId: s.id, ...pending },
    include: { decisions: true },
  })
  if (!r || r.version !== s.version || r.decisions.length !== x.step)
    throw new Problem(409, 'Review changed. Reload before deciding.')
  const eligible = candidates(people, target, r.actorId)
  const accept = x.decision === 'Accepted'
  const reply = x.decision === 'Response'
  if (!x.reason && (!accept || x.override))
    throw new Problem(400, 'Explain this decision before continuing.')
  if (x.override) requireRight(accept && canOverride(me, target, r.actorId, eligible))
  else if (reply) requireRight(r.actorId === me.id && r.state === 'Clarification')
  else requireRight(eligible.some((p) => p.id === me.id) && r.state === 'Pending')
  if (accept && r.kind !== 'Voiding' && (await conflict(tx, s.memberId, s.id, r.proposed as Snapshot)))
    fail('These hours overlap another session. Correct the times before accepting.')
  const change = x.override
    ? await tx.auditEvent.findFirst({
        where: {
          businessId: c.businessId,
          action: { in: ['TIME_REVIEWER_REMOVED', 'TIME_MANAGER_UNAVAILABLE'] },
        },
        orderBy: { occurredAt: 'desc' },
      })
    : null
  const decision = await tx.timeDecision.create({
    data: {
      requestId: r.id,
      actorId: me.id,
      action: x.decision,
      override: x.override,
      reason: x.reason,
      changeId: change?.id,
    },
  })
  await tx.timeRequest.update({ where: { id: r.id }, data: { state: reply ? 'Pending' : x.decision } })
  if (accept || x.decision === 'Rejected') await apply(c, s, r, accept)
  const ids = x.override
    ? people.filter((p) => p.status === 'ACTIVE').map((p) => p.id)
    : [r.actorId, target.id, ...(reply ? eligible.map((p) => p.id) : [])]
  await notify(
    tx,
    ids,
    decision.id,
    x.override
      ? 'Owner override · independent review unavailable'
      : r.kind + ' · ' + x.decision + ' · ' + target.name,
    s.id,
  )
  await log(c, x.override ? 'TIME_OWNER_OVERRIDE' : 'TIME_DECISION', s.id, {
    requestId: r.id,
    decision: x.decision,
    original: (r.original as Snapshot).net,
    adjusted: r.kind === 'Voiding' ? 0 : (r.proposed as Snapshot).net,
    change: change?.id ?? '',
  })
}
async function discuss(
  c: Context,
  s: WorkSession,
  x: Extract<Input, { action: 'dispute' | 'discuss' }>,
) {
  const { tx, people, me } = c
  const target = subject(c, s)
  const d =
    x.action === 'dispute'
      ? null
      : await tx.timeDispute.findFirst({ where: { id: x.disputeId, sessionId: s.id } })
  if (x.action === 'discuss' && !d) throw new Problem(404, 'Concern unavailable.')
  const reviewer = mayReview(me, target) && me.id !== d?.reporterId
  const action = x.action === 'dispute' ? 'Submitted' : x.decision
  if (d) {
    requireRight(
      reviewer ||
        ((target.id === me.id || d.reporterId === me.id) && action === 'Additional information'),
    )
    if (d.state === 'Resolved') fail('This concern is already resolved.')
    if (action !== 'Additional information')
      await tx.timeDispute.update({ where: { id: d.id }, data: { state: action } })
  } else {
    requireRight(s.state === 'Accepted' || target.id === me.id)
  }
  const row =
    d ??
    (await tx.timeDispute.create({
      data: {
        sessionId: s.id,
        reporterId: me.id,
        version: s.version,
        concern: x.action === 'dispute' ? x.concern : 'Other',
      },
    }))
  const event = await tx.timeMessage.create({
    data: { disputeId: row.id, actorId: me.id, action, text: x.reason },
  })
  await log(c, 'TIME_DISPUTE', s.id, { action, disputeId: row.id })
  await notify(
    tx,
    [target.id, row.reporterId, ...candidates(people, target, row.reporterId).map((p) => p.id)],
    event.id,
    'Time concern · ' + action,
    s.id,
  )
}
export async function execute(c: Context, body: unknown) {
  const { key, input } = z.strictObject({ key: id, input: command }).parse(body)
  const { tx, me } = c
  if (await tx.timeCommand.findUnique({ where: { id: key } }))
    fail('Already received. Refresh and check the record before retrying.')
  await tx.timeCommand.create({ data: { id: key, actorId: me.id } })
  const x = input
  if (!('id' in x)) return administrative(c, x)
  const s = await tx.workSession.findUnique({ where: { id: x.id } })
  if (!s || s.version !== x.version)
    throw new Problem(409, 'This record changed. Refresh and check the latest details.')
  const target = subject(c, s),
    self = target.id === me.id
  switch (x.action) {
    case 'dispute':
    case 'discuss':
      return discuss(c, s, x)
    case 'decision':
      return decide(c, s, x)
    case 'activity':
    case 'remove':
      requireRight(self && (s.state === 'Open' || s.state === 'Summary required'))
      if (x.action === 'remove') {
        const result = await tx.workActivity.updateMany({
          where: { sessionId: s.id, id: x.activityId, removed: false },
          data: { removed: true },
        })
        if (!result.count) stale()
      } else await addActivity(c, s, x.activity, x.activityId)
      await tx.workSession.update({ where: { id: s.id }, data: { version: { increment: 1 } } })
      await log(c, 'WORK_ACTIVITY_CHANGED', s.id)
      return
    case 'summary': {
      requireRight(self && s.state === 'Summary required')
      if (x.draft) {
        await tx.workSession.update({
          where: { id: s.id },
          data: { summary: x.summary, version: { increment: 1 } },
        })
        return
      }
      const value = snapshot(s)
      if (value.net <= 0) fail('No positive time recorded. Request a correction or void this entry.')
      if (
        !x.reason &&
        (await tx.shiftWork.findFirst({ where: { sessionId: s.id, assignmentId: null } }))
      )
        fail('Explain why the unscheduled work was needed.')
      if (s.flag === 'Reconcile' && !x.reason)
        fail('Explain the recorded end time or request a correction to reconcile this session.')
      const overlap = await conflict(tx, s.memberId, s.id, value)
      const disputed = await tx.timeDispute.findFirst({
        where: { sessionId: s.id, state: { not: 'Resolved' } },
      })
      const flag = s.flag || (overlap ? 'Overlap' : disputed ? 'Dispute' : '')
      const row = await tx.workSession.update({
        where: { id: s.id },
        data: {
          summary: x.summary,
          state: flag ? 'Needs review' : 'Accepted',
          flag,
          version: { increment: 1 },
        },
      })
      await tx.clockEvent.create({
        data: {
          actorId: me.id,
          sessionId: s.id,
          action: flag ? 'Submitted' : 'Auto accepted',
          snapshot: snapshot(row),
        },
      })
      if (flag) await openReview(c, row, flag, x.reason || flag)
      await log(c, flag ? 'TIME_SUMMARY_SUBMITTED' : 'TIME_AUTO_ACCEPTED', s.id)
      return
    }
    case 'correct':
    case 'void': {
      requireRight(canEdit(me, target) && !!s.end && s.state !== 'Voided')
      const r = await tx.timeRequest.findFirst({ where: { sessionId: s.id, ...pending } })
      if (r) {
        requireRight(me.id === r.actorId || self)
        await tx.timeRequest.update({ where: { id: r.id }, data: { state: 'Superseded' } })
        await notify(
          tx,
          [r.actorId],
          r.id + '-superseded',
          'An updated request replaced your proposal.',
          s.id,
        )
      }
      const value = x.action === 'correct' ? checked(x.span, c) : snapshot(s)
      const row = await tx.workSession.update({
        where: { id: s.id },
        data: {
          version: { increment: 1 },
          state: s.state === 'Accepted' || s.state === 'Rejected' ? s.state : 'Needs review',
        },
      })
      await openReview(c, row, x.action === 'void' ? 'Voiding' : 'Correction', x.reason, value)
      return
    }
    default:
      return live(c, s, x)
  }
}
