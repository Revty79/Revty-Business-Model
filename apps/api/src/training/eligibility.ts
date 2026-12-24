import { type Access, type Gate, type Position, vacant } from '../../../../packages/shared/learning.js'
import type { Task as Row } from '../../generated/client.js'
import type { Spec } from '../../../../packages/shared/tasks.js'
import { type Shift } from '../../../../packages/shared/schedule.js'
import type { Context } from '../time/core.js'
import { check } from '../schedule/store.js'
import { type Library, library, active, standing, live, add, revision } from './library.js'
export type Seat = { userId: string; slot: number }
export type Work = {
  id: string
  start: number
  end: number
  access: Access
  seats: Seat[]
  shift?: boolean
}
type Occurrence = Pick<Shift, 'id' | 'access' | 'start' | 'end' | 'assignments' | 'capacity'>
const claimed = (s: Occurrence) => s.assignments.filter((r) => r.state === 'Claimed')
export const shiftWork = (s: Occurrence): Work => ({
  id: s.id,
  start: s.start,
  end: s.end,
  shift: true,
  access: s.access!,
  seats: claimed(s),
})
export const position = (w: Work, slot: number): Position =>
  w.access.positions.find((p) => p.slot === slot) ?? vacant(slot)
export function gate(l: Library, w: Work, user: string, slot: number): Gate {
  const p = position(w, slot),
    a = w.access
  const from = Math.max(+l.c.now, w.start),
    to = a.whole ? Math.max(from, w.end - 1) : from
  const messages: string[] = [],
    missing: string[] = [],
    preferred: string[] = [],
    alternatives: string[][] = []
  const name = (id: string) => live(l, id)?.data.title ?? 'Unavailable qualification'
  const problem = (id: string, person = user) => {
    const skill = live(l, id)
    if (!skill || skill.kind !== 'Qualification') return 'Qualification unavailable'
    const first = standing(l, person, skill, from)
    if (!first.valid)
      return first.status === 'Expired' && first.until! > +l.c.now
        ? 'Certification expires before shift'
        : first.status
    if (!standing(l, person, skill, to).valid) return 'Expires during work'
    // A future renewal may follow a gap inside an overnight assignment.
    if (
      to > from &&
      l.facts.some(
        (r) =>
          r.userId === person &&
          r.until &&
          r.until > from &&
          r.until <= to &&
          !standing(l, person, skill, r.until).valid,
      )
    )
      return 'Validity gap during work'
    return ''
  }
  for (const rule of [a, p]) {
    for (const id of rule.required) {
      const reason = problem(id)
      if (reason) {
        missing.push(id)
        messages.push(name(id) + ' · ' + reason)
      }
    }
    if (rule.any.length && rule.any.every((id) => problem(id))) {
      alternatives.push(rule.any)
      missing.push(...rule.any)
      messages.push('One required · ' + rule.any.map(name).join(' or '))
    }
    for (const id of rule.preferred) if (problem(id)) preferred.push(name(id))
  }
  if (!active(l.c, user)) messages.push('Inactive account')
  if (p.mode !== 'Independent' && p.supervisorSkill) {
    const person = p.supervisor && w.seats.find((r) => r.userId === p.supervisor)
    if (
      !person ||
      person.userId === user ||
      position(w, person.slot).mode !== 'Independent' ||
      !active(l.c, person.userId) ||
      problem(p.supervisorSkill, person.userId) ||
      !gate(l, w, person.userId, person.slot).allowed
    )
      messages.push('Qualified supervisor unavailable')
  }
  return {
    slot,
    label: p.label || 'Position ' + slot,
    mode: p.mode,
    allowed: !messages.length,
    missing: [...new Set(missing)],
    messages,
    preferred,
    alternatives,
    open: !w.seats.some((s) => s.slot === slot),
  }
}
export function slots(capacity: number) {
  return Array.from({ length: capacity }, (_, i) => i + 1)
}
export async function validateAccess(
  c: Context,
  v: { access?: Access; procedure?: string; capacity: number; minimum?: number },
) {
  if (!v.access && !v.procedure) return
  const l = await library(c)
  if (v.procedure) {
    const p = revision(l, v.procedure, false)
    check(
      p.kind === 'Procedure' && !p.data.restricted && !l.items.find((i) => i.id === p.itemId)?.archived,
      'Choose an applicable published team procedure.',
    )
  }
  const a = v.access
  if (!a) return
  if (
    a.required.length ||
    a.any.length ||
    a.positions.some((p) => p.required.length || p.any.length || p.mode !== 'Independent')
  )
    check(a.reason, 'Explain the operational need for these requirements.')
  check(
    new Set(a.positions.map((p) => p.slot)).size === a.positions.length &&
      a.positions.every((p) => p.slot <= v.capacity),
    'Choose distinct positions within capacity.',
  )
  check(
    v.capacity - a.positions.filter((p) => p.mode !== 'Independent').length >= (v.minimum ?? 0),
    'Leave enough independent positions for minimum staffing.',
  )
  for (const band of [a, ...a.positions]) {
    const ids = [...band.required, ...band.any, ...band.preferred]
    check(ids.length === new Set(ids).size, 'Select each qualification once per group.')
    for (const id of ids)
      check(live(l, id)?.kind === 'Qualification', 'Choose a published qualification.')
  }
  for (const p of a.positions) {
    if (p.mode === 'Independent') check(!p.supervisor && !p.supervisorSkill)
    else
      check(
        p.supervisorSkill &&
          p.supervisor &&
          active(c, p.supervisor) &&
          live(l, p.supervisorSkill)?.kind === 'Qualification',
        'Select an active supervisor and required qualification.',
      )
  }
}
export async function shiftSlot(
  c: Context,
  s: Occurrence,
  user: string,
  requested?: number,
  replace = false,
) {
  const free = slots(s.capacity).filter(
    (slot) => !claimed(s).some((r) => r.slot === slot) || (replace && slot === requested),
  )
  if (requested) check(free.includes(requested), 'That position is unavailable.')
  if (!s.access) return requested ?? free[0]
  const l = await library(c),
    w = shiftWork(s)
  if (replace) w.seats = w.seats.filter((r) => r.slot !== requested)
  const selected = (requested ? [requested] : free)
    .map((slot) => gate(l, w, user, slot))
    .find((r) => r.allowed)
  check(selected, 'Check position qualifications, expiry and supervisor coverage in Training.')
  return selected.slot
}
export async function evidence(l: Library, w: Work, userId: string, slot: number, state: string) {
  const p = position(w, slot)
  const ids = [...w.access.required, ...w.access.any, ...p.required, ...p.any]
  const versions = l.facts
    .filter((f) => f.userId === userId && f.kind === 'Credential' && ids.includes(f.itemId!))
    .map((f) => f.id)
  await add(
    l,
    'Authorization',
    state,
    null,
    { slot, versions, needs: ids, text: p.mode, source: p.supervisor ?? undefined },
    { userId, workId: w.id },
  )
}
export async function taskWork(c: Context, t: Row): Promise<Work> {
  const shift = t.shiftId ? await c.tx.shift.findUnique({ where: { id: t.shiftId } }) : null
  const seats = await c.tx.taskAssignment.findMany({
    where: { taskId: t.id, endedAt: null },
    orderBy: { at: 'asc' },
  })
  return {
    id: t.id,
    access: (t.details as Spec).access!,
    start: +(t.earliest ?? shift?.start ?? c.now),
    end: +(t.due ?? shift?.end ?? c.now),
    seats: seats.map((r, i) => ({ userId: r.userId, slot: r.slot ?? i + 1 })),
  }
}
export async function assignmentSlots(
  c: Context,
  t: Row,
  users: string[],
  source: string,
  requested?: number,
) {
  const access = (t.details as Spec).access
  if (!access) return new Map<string, number>()
  const w = await taskWork(c, t),
    l = await library(c)
  w.seats = w.seats.filter((a) => users.includes(a.userId))
  const result = new Map(w.seats.map((a) => [a.userId, a.slot]))
  for (const user of users) {
    if (result.has(user)) {
      if (source === 'Published')
        check(gate(l, w, user, result.get(user)!).allowed, 'Review the receiving position.')
      continue
    }
    const free = slots(t.capacity).filter(
      (i) => !w.seats.some((a) => a.slot === i) && (!requested || requested === i),
    )
    const slot = free.find((i) => gate(l, w, user, i).allowed)
    check(slot, 'An assignee needs a qualification or supervisor. Review eligible positions.')
    result.set(user, slot)
    w.seats.push({ userId: user, slot })
    await evidence(l, w, user, slot, source)
  }
  for (const a of w.seats)
    check(a.slot <= t.capacity, 'Reassign occupied positions before reducing capacity.')
  return result
}
export async function taskAuthority(
  c: Context,
  t: Row,
  user: string,
  review = false,
  submitter?: string,
) {
  const shift = t.shiftId
    ? await c.tx.shift.findUnique({
        where: { id: t.shiftId },
        include: { assignments: { where: { state: 'Claimed' } } },
      })
    : null
  const access = (t.details as Spec).access
  if (!access && !(shift?.details as Spec | undefined)?.access) return
  const l = await library(c)
  if (shift && !review && (shift.details as Spec).access) {
    const seats = shift.assignments.map((a) => ({
      slot: a.slot,
      userId: c.people.find((m) => m.memberId === a.memberId)!.id,
    }))
    const seat = seats.find((s) => s.userId === user)
    const shiftGate =
      seat &&
      gate(
        l,
        {
          id: shift.id,
          seats,
          start: +shift.start,
          end: +shift.end,
          access: (shift.details as Spec).access!,
        },
        user,
        seat.slot,
      )
    check(
      shiftGate?.allowed && !['Observation', 'Practical assessment'].includes(shiftGate.mode),
      'Shift qualification or supervision required. Record actual time separately.',
    )
  }
  if (!access) return
  const w = await taskWork(c, t),
    seat = w.seats.find((a) => a.userId === (submitter ?? user))
  check(seat || !access.positions.length, 'Choose a qualified assigned position first.')
  const slot = seat?.slot ?? 1
  const g = gate(l, w, user, slot)
  check(g.allowed, g.messages.join(' · '))
  if (review && access.positions.length && submitter && user !== submitter) {
    const own = w.seats.find((a) => a.userId === user)
    if (own) check(position(w, own.slot).mode === 'Independent', 'Independent verification required.')
  }
  if (!review)
    check(
      !['Observation', 'Practical assessment'].includes(g.mode),
      'Only independent or supervised working positions can perform this task.',
    )
  await evidence(l, w, user, slot, review ? 'Verification' : 'Work')
}
export async function readyCrew(c: Context, t: Row, users: string[]) {
  if (!(t.details as Spec).access) return users
  const w = await taskWork(c, t),
    l = await library(c)
  const old = w.seats.filter((a) => users.includes(a.userId))
  w.seats = old.slice()
  const next = old.map((a) => a.userId)
  for (const user of users.filter((u) => !next.includes(u))) {
    const slot = slots(t.capacity).find(
      (i) => !w.seats.some((a) => a.slot === i) && gate(l, w, user, i).allowed,
    )
    if (slot) {
      w.seats.push({ userId: user, slot })
      next.push(user)
    }
  }
  return next
}
