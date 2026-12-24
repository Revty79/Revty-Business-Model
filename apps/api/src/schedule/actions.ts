import { shiftSlot, shiftWork, evidence } from '../training/eligibility.js'
import { library } from '../training/library.js'
import { z } from 'zod'
import {
  definition,
  preferences,
  eligibility,
  assigned,
  remaining,
  restrictions,
  overlapIssue,
  validate,
  type Definition,
  type ScheduleData,
  type Shift,
} from '../../../../packages/shared/schedule.js'
import type { Context } from '../time/core.js'
import { management, manage, create } from './management.js'
import {
  right,
  check,
  record,
  inform,
  audience,
  staff,
  readSchedule,
  release,
  person,
  invalidate,
  validatedFields,
} from './store.js'

const id = z.uuid(),
  note = z.string().trim().max(1000),
  version = z.int().positive()
const command = z.discriminatedUnion('op', [
  z.strictObject({ op: z.literal('availability'), data: preferences }),
  z.strictObject({
    op: z.enum(['claim', 'pass']),
    id,
    version,
    slot: z.int().min(1).max(500).optional(),
  }),
  z.strictObject({ op: z.literal('release'), id, version, text: note }),
  z.strictObject({ op: z.literal('offer'), id, version, user: id.nullable(), swap: id.nullable() }),
  z.strictObject({
    op: z.literal('exchange'),
    id,
    decision: z.enum(['Take', 'Decline', 'Approve', 'Reject', 'Withdraw']),
    text: note,
  }),
  z.strictObject({ op: z.literal('propose'), data: definition, benefit: note.min(1) }),
  z.strictObject({
    op: z.literal('respond'),
    id,
    version,
    decision: z.enum(['Approve', 'Reject', 'Clarify', 'Modify', 'Confirm', 'Reply', 'First', 'Publish']),
    text: note,
    data: definition.optional(),
  }),
  z.strictObject({
    op: z.literal('attendance'),
    id,
    version,
    status: z.enum(['Completed', 'Partially completed', 'Missed', 'Needs review']),
    text: note.min(1),
  }),
])
type Command = z.infer<typeof command>
export const scheduleInput = z.union([command, management])

async function assign(c: Context, s: Shift, user: string, slot: number) {
  await shiftSlot(c, s, user, slot, true)
  if (s.access) await evidence(await library(c), shiftWork(s), user, slot, 'Shift assigned')
  const a = await c.tx.shiftAssignment.create({
    data: {
      shiftId: s.id,
      start: new Date(s.start),
      end: new Date(s.end),
      slot,
      memberId: person(c, user).memberId,
    },
  })
  if (s.priority) await c.tx.shift.update({ where: { id: s.id }, data: { priorityId: null } })
  const event = await record(c, 'SHIFT_CLAIMED', a.id, a, { shiftId: s.id, user, slot })
  await inform(c, [user], event, s.title + ' · Shift claimed')
}
async function exchange(c: Context, x: Extract<Command, { op: 'exchange' | 'offer' }>, s: ScheduleData) {
  const { me, tx, now } = c
  const assignments = s.shifts.flatMap((o) => o.assignments)
  const slot = (id: string) => assignments.find((a) => a.id === id)
  const shift = (id: string) => s.shifts.find((o) => o.id === id)!
  const e = s.exchanges.find((o) => o.id === x.id)
  const a = slot(x.op === 'offer' ? x.id : (e?.offeredId ?? ''))
  check(a?.state === 'Claimed')
  const from = shift(a.shiftId)
  if (x.op === 'offer') {
    right(a.userId === me.id)
    check(a.version === x.version && a.start > +now, 'Choose a future commitment.')
    check(
      !s.exchanges.some((o) => o.offeredId === a.id && ['Offered', 'Review'].includes(o.state)),
      'This assignment already has an offer.',
    )
    const receiver = x.user ? person(c, x.user) : null
    check(receiver?.id !== me.id)
    const swap = x.swap ? slot(x.swap) : null
    check(
      !x.swap ||
        (receiver &&
          swap?.userId === x.user &&
          swap.state === 'Claimed' &&
          swap.start > +now &&
          swap.shiftId !== a.shiftId),
    )
    check(
      !(await tx.shiftWork.count({ where: { assignmentId: a.id } })),
      'Work already recorded. Contact management.',
    )
    const offer = await tx.shiftExchange.create({
      data: { offeredId: a.id, receiverId: receiver?.memberId, swapId: x.swap },
    })
    const event = await record(c, 'EXCHANGE_OFFERED', offer.id, offer)
    return inform(
      c,
      receiver ? [receiver.id] : (await audience(c, 'offers')).filter((id) => id !== me.id),
      event,
      from.title + ' · Shift exchange offered',
    )
  }
  check(e && ['Offered', 'Review'].includes(e.state))
  const taking = x.decision === 'Take'
  const to = taking ? me.id : e.receiver
  const finish = async (state: string, issue = '') => {
    const row = await tx.shiftExchange.update({
      where: { id: e.id },
      data: {
        state,
        receiverId: to ? person(c, to).memberId : null,
        issue,
        decidedAt: state === 'Review' ? null : now,
      },
    })
    const event = await record(c, 'EXCHANGE_' + state.toUpperCase(), row.id, {
      before: e,
      after: row,
      text: x.text,
    })
    await inform(
      c,
      [a.userId, ...(to ? [to] : []), ...(state === 'Review' ? staff(c) : [])],
      event,
      from.title + ' · Exchange ' + state.toLowerCase() + (issue ? ' · ' + issue : ''),
    )
  }
  if (x.decision === 'Withdraw') {
    right(a.userId === me.id || e.receiver === me.id)
    return finish('Withdrawn')
  }
  if (x.decision === 'Decline') {
    right(e.receiver === me.id)
    return finish('Declined')
  }
  if (taking) right(e.state === 'Offered' && a.userId !== me.id && (!e.receiver || e.receiver === me.id))
  else {
    right(e.state === 'Review' && me.role !== 'PARTNER')
    if (x.decision === 'Reject') return finish('Rejected')
  }
  check(to)
  const b = e.swapId ? slot(e.swapId) : null
  check(!e.swapId || (b && b.state === 'Claimed' && b.userId === to && b.start > +now))
  check(a.start > +now, 'This shift has started.')
  const ids = b ? [a.id, b.id] : [a.id]
  check(
    !(await tx.shiftWork.count({ where: { assignmentId: { in: ids } } })),
    'Work already recorded. Contact management.',
  )
  person(c, to)
  person(c, a.userId)
  const other = (user: string, removed?: string) =>
    assigned(s.shifts, user).filter((o) => o.id !== removed)
  await shiftSlot(c, from, to, a.slot, true)
  if (b) await shiftSlot(c, shift(b.shiftId), a.userId, b.slot, true)
  const issues = restrictions(from, other(to, b?.shiftId), s.policy, +now)
  if (b) issues.push(...restrictions(shift(b.shiftId), other(a.userId, a.shiftId), s.policy, +now))
  const reason = [...new Set(issues)].join(', ')
  if (taking && (issues.length || s.policy.review)) return finish('Review', reason)
  check(!issues.includes(overlapIssue), 'Resolve overlapping assignments first.')
  if (issues.length) {
    check(x.text, 'Document the policy exception.')
    await record(c, 'SCHEDULE_EXCEPTION', e.id, { reason, text: x.text })
  }
  // Both partners have consented. Release and replace slots inside the same locked transaction.
  await finish('Completed')
  await tx.shiftAssignment.updateMany({
    where: { id: { in: ids } },
    data: { state: 'Exchanged', closedAt: now, version: { increment: 1 } },
  })
  await invalidate(c, ids)
  await assign(c, from, to, a.slot)
  if (b) await assign(c, shift(b.shiftId), a.userId, b.slot)
}

async function proposal(c: Context, x: Extract<Command, { op: 'propose' | 'respond' }>) {
  const { tx, me } = c
  if (x.op === 'propose') {
    right(!x.data.access && !x.data.procedure)
    check(!validate(x.data) && x.data.start > +c.now, 'Check the proposed times and positions.')
    await validatedFields(c, x.data)
    const p = await tx.shiftProposal.create({
      data: { memberId: me.memberId, data: x.data, benefit: x.benefit },
    })
    const event = await record(c, 'PROPOSAL_SUBMITTED', p.id, p)
    return inform(c, staff(c), event, me.name + ' proposed an additional shift.')
  }
  const r = await tx.shiftProposal.findFirst({
    where: { id: x.id, version: x.version, member: { businessId: c.businessId } },
  })
  check(r)
  const user = c.people.find((m) => m.memberId === r.memberId)!
  const reply = x.decision === 'Confirm' || x.decision === 'Reply'
  if (reply) right(user.id === me.id)
  else right(me.role !== 'PARTNER')
  const states = {
    Approve: 'Approved',
    Reject: 'Rejected',
    Clarify: 'Clarification',
    Modify: 'Confirmation',
    Reply: 'Pending',
    Confirm: 'Confirmed',
    Publish: 'Published',
    First: 'First offer',
  }
  const state = states[x.decision]
  const publish = x.decision === 'First' || x.decision === 'Publish'
  check(
    publish
      ? r.state === 'Approved'
      : x.decision === 'Confirm'
        ? r.state === 'Confirmation'
        : x.decision === 'Reply'
          ? r.state === 'Clarification'
          : x.decision === 'Reject'
            ? ['Pending', 'Confirmation', 'Clarification', 'Confirmed', 'Approved'].includes(r.state)
            : ['Pending', 'Confirmed'].includes(r.state),
  )
  if (['Reject', 'Clarify', 'Reply', 'Modify'].includes(x.decision))
    check(x.text, 'Include an explanation.')
  const data = x.decision === 'Modify' ? x.data : (r.data as Definition)
  check(data && !validate(data), 'Check the proposed details.')
  if (x.decision === 'Modify') await validatedFields(c, data)
  if (x.decision === 'First') person(c, user.id)
  if (['First', 'Approve', 'Confirm'].includes(x.decision) && data.access)
    await shiftSlot(c, { ...data, id: r.id, assignments: [] }, user.id)
  const shift = publish
    ? await create(c, data, true, undefined, undefined, x.decision === 'First' ? r.memberId : undefined)
    : null
  const after = await tx.shiftProposal.update({
    where: { id: r.id },
    data: { data, state, response: x.text, shiftId: shift?.id, version: { increment: 1 } },
  })
  const event = await record(c, 'PROPOSAL_' + x.decision.toUpperCase(), r.id, {
    before: r,
    after,
    text: x.text,
  })
  await inform(c, reply ? staff(c) : [user.id], event, 'Additional shift · ' + state)
  if (x.decision === 'Publish')
    await inform(c, await audience(c, 'news'), event + '-public', data.title + ' · New shift published')
}
async function attendanceReview(c: Context, x: Extract<Command, { op: 'attendance' }>) {
  right(c.me.role !== 'PARTNER')
  const a = await c.tx.shiftAssignment.findFirst({
    where: { id: x.id, version: x.version, member: { businessId: c.businessId } },
    include: { shift: true },
  })
  check(
    a &&
      +a.end <= +c.now &&
      (a.state === 'Claimed' || (a.state === 'Released' && Number(a.noticeMs) <= 0)),
  )
  const sessions = await c.tx.workSession.findMany({
    where: { schedule: { assignmentId: a.id } },
    include: { requests: true },
  })
  const disputed = await c.tx.timeDispute.count({
    where: { sessionId: { in: sessions.map((s) => s.id) }, state: { not: 'Resolved' } },
  })
  if (x.status !== 'Needs review') {
    check(
      !sessions.some(
        (s) =>
          ['Open', 'Summary required', 'Needs review'].includes(s.state) ||
          s.requests.some((q) => ['Pending', 'Clarification'].includes(q.state)),
      ) && !disputed,
      'Finish time review first.',
    )
    check(
      (x.status === 'Missed') !== sessions.some((s) => s.state === 'Accepted'),
      'Check accepted work before resolving attendance.',
    )
  }
  await c.tx.shiftAssignment.update({
    where: { id: a.id },
    data: { resolution: x.status, decision: x.text, version: { increment: 1 } },
  })
  const event = await record(
    c,
    'ATTENDANCE_RESOLVED',
    a.id,
    { before: a.resolution, text: x.status + ' · ' + x.text },
    { status: x.status },
  )
  await inform(
    c,
    [c.people.find((p) => p.memberId === a.memberId)!.id],
    event,
    a.shift.title + ' · Attendance reviewed · ' + x.status,
  )
}
export async function scheduleAction(c: Context, x: z.infer<typeof scheduleInput>) {
  const { me, tx } = c
  switch (x.op) {
    case 'availability': {
      check(
        !x.data.available.some((d) => x.data.unavailable.includes(d)),
        'A date cannot be both available and unavailable.',
      )
      const memberId = me.memberId
      await tx.partnerAvailability.upsert({
        where: { memberId },
        create: { memberId, data: x.data },
        update: { data: x.data },
      })
      await record(c, 'AVAILABILITY_UPDATED', memberId)
      return
    }
    case 'claim':
    case 'pass': {
      const s = await readSchedule(c, true),
        shift = s.shifts.find((o) => o.id === x.id)
      check(shift && shift.version === x.version)
      if (x.op === 'pass') {
        right(shift.priority === me.id)
        await tx.shift.update({
          where: { id: x.id },
          data: { priorityId: null, version: { increment: 1 } },
        })
        const event = await record(c, 'FIRST_OFFER_DECLINED', x.id)
        return inform(c, await audience(c, 'news'), event, shift.title + ' · Open to everyone')
      }
      const issues = eligibility(shift, me.id, assigned(s.shifts, me.id), s.policy, +c.now)
      check(!issues.length, issues.join(' · '))
      const slot = await shiftSlot(c, shift, me.id, x.slot)
      check(slot && remaining(shift))
      return assign(c, shift, me.id, slot)
    }
    case 'release': {
      const a = await tx.shiftAssignment.findUnique({ where: { id: x.id } })
      right(a?.memberId === me.memberId)
      check(a.state === 'Claimed' && a.version === x.version && a.end > c.now)
      return release(c, a, false, x.text)
    }
    case 'offer':
    case 'exchange':
      return exchange(c, x, await readSchedule(c, true))
    case 'propose':
    case 'respond':
      return proposal(c, x)
    case 'attendance':
      return attendanceReview(c, x)
    default:
      try {
        return await manage(c, x)
      } catch (err) {
        if (
          err instanceof RangeError ||
          (err instanceof Error && err.message.includes('skipped by the clock change'))
        )
          check(false, 'The requested dates cross an invalid local time. Review the clock change.')
        throw err
      }
  }
}
