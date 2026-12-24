import { peerAccess } from './peers.js'
import {
  external,
  documentKind,
  type Access,
  type TrainingData,
  type Revision,
  type Item,
  type Gate,
} from '../../../../packages/shared/learning.js'
import { type ScheduleData, assigned, eligibility } from '../../../../packages/shared/schedule.js'
import type { TaskData, Spec } from '../../../../packages/shared/tasks.js'
import { zoned } from '../../../../packages/shared/time.js'
import { type Context, notify } from '../time/core.js'
import { staff, check } from '../schedule/store.js'
import { gate, position, slots, shiftWork, taskWork, type Work } from './eligibility.js'
import {
  library,
  allow,
  admin,
  needs,
  visible,
  standing,
  canReview,
  add,
  live,
  type Library,
} from './library.js'
import { preview } from './restore.js'

async function lookup(c: Context, id: string) {
  const s = await c.tx.shift.findFirst({
    where: { id, creator: { businessId: c.businessId }, state: 'Published' },
    include: { assignments: { where: { state: 'Claimed' } } },
  })
  if (s) {
    const seats = s.assignments.map((a) => ({
      slot: a.slot,
      userId: c.people.find((p) => p.memberId === a.memberId)!.id,
    }))
    return { id, start: +s.start, end: +s.end, seats, access: (s.details as Spec).access! }
  }
  const task = await c.tx.task.findFirst({
    where: { id, businessId: c.businessId, state: { notIn: ['Draft', 'Cancelled'] } },
  })
  allow(task)
  return taskWork(c, task)
}
export async function evaluateWork(
  l: Library,
  x: {
    work: string
    slot: number
    user: string
    checks: boolean[]
    passed: boolean
    text: string
    practice: string
  },
) {
  const w = await lookup(l.c, x.work)
  allow(w.access && w.seats.some((a) => a.slot === x.slot && a.userId === x.user))
  const p = position(w, x.slot)
  allow(
    p.supervisor === l.c.me.id &&
      p.supervisorSkill &&
      x.user !== l.c.me.id &&
      gate(l, w, x.user, x.slot).allowed,
  )
  const skill = live(l, p.supervisorSkill)
  allow(skill && standing(l, l.c.me.id, skill).valid && canReview(l, l.c.me.id, skill))
  check(
    w.start <= +l.c.now &&
      x.checks.length === p.checks.length &&
      (x.passed ? x.checks.every(Boolean) : x.practice),
    'Record observed checks or further practice after work begins.',
  )
  await add(
    l,
    'Supervision',
    x.passed ? 'Passed' : 'Practice needed',
    skill,
    { slot: x.slot, feedback: x.text, text: x.practice, checks: p.checks.filter((_, i) => x.checks[i]) },
    { userId: x.user, workId: w.id },
  )
  await notify(
    l.c.tx,
    [x.user],
    'training/work/' + w.id + '/' + l.facts[0].id,
    'Training · Observation recorded',
  )
}
function projection(v: Revision): Revision {
  // Answer keys stay server-side, even in management and prior-revision responses.
  const d = v.data
  return {
    ...v,
    data: {
      ...d,
      modules: d.modules.map((m) => ({
        ...m,
        questions: m.questions.map((q) => ({ ...q, correct: [], explanation: '' })),
      })),
    },
  }
}
export async function readLearning(
  c: Context,
  schedule: ScheduleData,
  tasks: TaskData,
): Promise<TrainingData> {
  const l = await library(c),
    manage = admin(c),
    user = c.me.id
  const items: Item[] = []
  for (const item of l.items) {
    const history = item.history.filter((r) => visible(l, r)).map(projection)
    if (!history.length) continue
    items.push({
      ...item,
      version: manage ? item.version : item.current!.number,
      current: history.find((r) => r.id === item.current?.id) ?? null,
      history,
    })
  }
  const current = items.flatMap((i) => (i.current && !i.archived ? [i.current] : []))
  const reviewable = current
    .filter((v) => !documentKind(v.kind) && canReview(l, user, v))
    .map((v) => v.itemId)
  const facts = l.facts.flatMap((f) => {
    const peer = peerAccess(l, f)
    if (peer !== undefined) return peer ? [f] : []
    const v = f.revisionId ? l.revisions.get(f.revisionId) : undefined
    if ((v && !visible(l, v)) || ['Authorization'].includes(f.kind)) return []
    const mine = f.userId === user
    if (!mine && ['Viewed', 'Bookmark'].includes(f.kind)) return []
    const delegated =
      v &&
      ((f.kind === 'Request' && f.state !== 'External' && live(l, v.itemId)?.id === v.id) ||
        (f.kind === 'Attempt' && f.state === 'Pending')) &&
      !l.facts.some((r) => r.parentId === f.id) &&
      canReview(l, user, v)
    if (!manage && !mine && !delegated && !(f.kind === 'Supervision' && f.actorId === user)) return []
    const data = { ...f.data }
    if (!manage && !mine && v && f.kind === 'Attempt')
      data.answers = data.answers?.map((a, i) =>
        Array.isArray(a) && v.data.modules[data.index!].questions[i] ? [] : a,
      )
    if (mine) delete data.privateNote
    if (!manage) {
      delete data.privateNote
      if (!mine) {
        delete data.reference
        delete data.issuer
      }
    }
    return [{ ...f, data }]
  })
  const people = c.people.filter((p) => p.status === 'ACTIVE')
  const skills = current.filter((v) => v.kind === 'Qualification')
  const matrix = skills.flatMap((v) => (manage ? people : [c.me]).map((p) => standing(l, p.id, v)))
  const gates: Record<string, Gate[]> = {},
    restoration: TrainingData['restoration'] = {}
  const fill = (w: Work, capacity: number, applicable: (u: string) => boolean) => {
    const result: Gate[] = []
    for (const slot of slots(capacity)) {
      const g = gate(l, w, user, slot)
      const occupied = w.seats.find((s) => s.slot === slot)
      if (occupied && occupied.userId !== user) g.open = false
      if (occupied?.userId === user) g.mine = true
      if (position(w, slot).supervisor === user || manage) g.trainee = occupied?.userId
      if (manage) {
        g.eligible = people
          .filter(
            (p) => gate(l, w, p.id, slot).allowed && (occupied?.userId === p.id || applicable(p.id)),
          )
          .map((p) => p.id)
        g.count = g.eligible.length
        g.affected = !!occupied && !gate(l, w, occupied.userId, slot).allowed
      }
      result.push(g)
    }
    gates[w.id] = result
  }
  for (const s of schedule.shifts) {
    if (manage && s.state === 'Cancelled' && s.start > +c.now) restoration[s.id] = await preview(l, s.id)
    if (s.access && s.state === 'Published')
      fill(
        shiftWork(s),
        s.capacity,
        (u) => !eligibility(s, u, assigned(schedule.shifts, u), schedule.policy, +c.now).length,
      )
  }
  const all = await c.tx.taskAssignment.findMany({
    where: { endedAt: null, task: { businessId: c.businessId } },
  })
  for (const t of tasks.rows) {
    if (!t.access) continue
    const s = schedule.shifts.find((s) => s.id === t.shiftId)
    const seats = t.people.map((userId, i) => ({
      userId,
      slot: all.find((a) => a.userId === userId && a.taskId === t.id)?.slot ?? i + 1,
    }))
    fill(
      {
        id: t.id,
        seats,
        start: t.earliest ?? s?.start ?? +c.now,
        end: t.due ?? s?.end ?? +c.now,
        access: t.access,
      },
      t.kind === 'Shift'
        ? Math.max(1, t.people.length, ...t.access.positions.map((p) => p.slot))
        : t.capacity,
      (u) =>
        !t.people.includes(u) &&
        (!s || s.assignments.some((a) => a.userId === u && a.state === 'Claimed')),
    )
  }
  return {
    items,
    facts,
    gates,
    restoration,
    standing: matrix,
    categories: l.categories,
    reviewable,
    needs: Object.fromEntries(current.map((v) => [v.itemId, needs(l, user, v)])),
    names: Object.fromEntries(
      c.people
        .filter((p) => manage || p.status === 'ACTIVE' || facts.some((f) => f.actorId === p.id))
        .map((p) => [p.id, p.name]),
    ),
    assignable: current.filter((v) => !documentKind(v.kind) && !external(v.data)).map((v) => v.itemId),
  }
}
// Run in the same serialized transaction as the regular time reminder sweep.
export async function learningReminders(c: Context) {
  const l = await library(c),
    now = +c.now
  const people = c.people.filter((p) => p.status === 'ACTIVE')

  for (const item of l.items) {
    const v = item.current
    if (!v || item.archived) continue
    if (v.data.ack || v.change === 'Retraining required')
      await notify(
        c.tx,
        people.filter((p) => !v.data.restricted || p.role !== 'PARTNER').map((p) => p.id),
        'training/revision/' + v.id,
        v.data.ack
          ? 'Training · Reading acknowledgment required'
          : 'Training · Revised instruction requires review',
      )
    if (v.kind !== 'Qualification' && !v.data.renew) continue
    for (const p of people) {
      const f = l.facts.find(
        (r) =>
          r.itemId === item.id &&
          r.userId === p.id &&
          ['Credential', 'Acknowledgment', 'Completion'].includes(r.kind),
      )
      if (!f?.until || !f.effective || (v.data.restricted && p.role === 'PARTNER')) continue
      const days = zoned(now, l.zone).toPlainDate().until(zoned(f.until, l.zone).toPlainDate()).days
      const threshold = [...v.data.reminders]
        .sort((a, b) => a - b)
        .find((n) => days <= n && n * 86400000 < f.until! - f.effective!)
      if (days > 0 && !threshold) continue
      await notify(
        c.tx,
        [p.id, ...(v.kind === 'Qualification' ? staff(c) : [])],
        'training/expiration/' + f.id + '/' + (days <= 0 ? 0 : threshold),
        days <= 0 ? 'Training · Validity ended' : 'Training · Upcoming expiration',
      )
    }
  }
  const warn = async (w: Work) => {
    for (const seat of w.seats)
      if (!gate(l, w, seat.userId, seat.slot).allowed) {
        await notify(
          c.tx,
          [seat.userId, ...staff(c)],
          'training/coverage/' + w.id + '/' + seat.userId + '/' + seat.slot,
          'Training · Assignment requires review. Check requirements and supervision.',
        )
      }
  }
  const shifts = await c.tx.shift.findMany({
    where: { state: 'Published', end: { gt: c.now }, creator: { businessId: c.businessId } },
    include: { assignments: { where: { state: 'Claimed' } } },
  })
  for (const s of shifts) {
    const access = (s.details as { access?: Access }).access
    if (access)
      await warn({
        id: s.id,
        start: +s.start,
        end: +s.end,
        access,
        seats: s.assignments.map((a) => ({
          slot: a.slot,
          userId: c.people.find((p) => p.memberId === a.memberId)!.id,
        })),
      })
  }
  const tasks = await c.tx.task.findMany({
    where: { businessId: c.businessId, state: { notIn: ['Draft', 'Cancelled', 'Completed'] } },
  })
  for (const t of tasks) if ((t.details as Spec).access) await warn(await taskWork(c, t))
}
