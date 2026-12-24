import { taskWork, gate } from '../training/eligibility.js'
import { library } from '../training/library.js'
import type { Task, TaskRecord } from '../../generated/client.js'
import type { Context } from '../time/core.js'
import { check, staff } from '../schedule/store.js'
import { canonical, delivery, scope, shiftRoom, touch } from '../messages/access.js'
import { crew } from './creation.js'
import { active, alert, assign, history, manager, option, permit } from './store.js'
import type { Command } from './actions.js'

export async function postDiscussion(c: Context, t: Task, body: string, handover: boolean) {
  const r = t.shiftId
    ? await shiftRoom(c, t.shiftId)
    : await scope(c, (await canonical(c, 'General', 'general', 'General')).id)
  permit(!r.shift || r.shift.state === 'Published')
  const m = await c.tx.chatMessage.create({
    data: {
      roomId: r.room.id,
      kind: handover ? 'Handover' : 'Text',
      authorId: c.me.id,
      body,
      createdAt: c.now,
    },
  })
  await c.tx.taskMessage.create({ data: { messageId: m.id, taskId: t.id } })
  await touch(c, r.room.id)
  await delivery(c, r)
  await history(c, t.id, handover ? 'Handover shared' : 'Discussion linked')
}
async function candidates(
  c: Context,
  to: string,
  recipient: string | null,
  target: string | null,
  actor: string,
) {
  if (to === 'Management') return staff(c)
  if (to === 'Partner') {
    permit(recipient && active(c, recipient))
    return [recipient]
  }
  if (to === 'Shift') {
    permit(target)
    const { s, users } = await crew(c, target)
    check(s.state === 'Published' && s.end > c.now, 'Choose an upcoming or ongoing shift.')
    return users.filter((id) => id !== actor)
  }
  if (to === 'Team') {
    const open = await c.tx.workSession.findMany({ where: { end: null } })
    return c.people
      .filter(
        (p) => p.status === 'ACTIVE' && p.id !== actor && open.some((s) => s.memberId === p.memberId),
      )
      .map((p) => p.id)
  }
  return c.people.filter((p) => p.status === 'ACTIVE' && p.id !== actor).map((p) => p.id)
}
export async function handover(
  c: Context,
  t: Task,
  x: Extract<Command, { op: 'handover' }>,
  people: string[],
) {
  const { tx, me } = c
  const handing = people.includes(me.id) ? me.id : people[0]
  check(handing, 'Assign a primary partner first.')
  const recipientId = x.to === 'Partner' ? x.recipient : null,
    targetId = x.to === 'Shift' ? x.shift : null
  if (x.to === 'Partner') check(recipientId && recipientId !== handing, 'Choose another partner.')
  if (x.to === 'Shift') check(targetId !== t.shiftId, 'Choose a different occurrence.')
  const ids = await candidates(c, x.to, recipientId ?? null, targetId ?? null, handing)
  check(ids.length || targetId, 'No eligible recipient right now.')
  const items = await tx.taskItem.findMany({ where: { taskId: t.id, at: { not: null } } })
  const records = await tx.taskRecord.findMany({ where: { taskId: t.id } })
  const deps = await tx.taskDependency.findMany({
    where: { taskId: t.id, state: 'Required' },
    include: { prior: true },
  })
  const contributorIds = [
    ...new Set(records.filter((r) => r.kind === 'Contribution').map((r) => r.actorId)),
  ]
  const details = {
    handing,
    remaining: x.remaining,
    instructions: option(t).instructions,
    done: items.map((i) => i.text).join(' · '),
    contributors: c.people
      .filter((p) => contributorIds.includes(p.id))
      .map((p) => p.name)
      .join(', '),
    obstacles: records
      .filter((r) => r.kind === 'Block' && r.state === 'Open')
      .map((r) => r.category)
      .join(', '),
    prerequisites: deps
      .filter((d) => d.prior.state !== 'Completed' || d.prior.review)
      .map((d) => d.prior.title)
      .join(', '),
  }
  await tx.taskRecord.create({
    data: {
      taskId: t.id,
      kind: 'Handover',
      actorId: me.id,
      at: c.now,
      state: 'Open',
      text: x.text,
      category: x.to,
      recipientId,
      targetId,
      details,
    },
  })
  await alert(c, t.id, ids, 'Handover awaiting acceptance')
  if (x.share) await postDiscussion(c, t, 'Handover requested · ' + x.remaining, true)
}
export async function respond(
  c: Context,
  t: Task,
  r: TaskRecord,
  people: string[],
  x: Extract<Command, { op: 'answer' }>,
) {
  const details = r.details as Record<string, string>,
    me = c.me.id
  if (x.decision === 'Withdrawn') {
    permit(me === r.actorId || manager(c) || me === details.handing)
    check(x.text, 'Explain the withdrawal.')
    return 'Withdrawn'
  }
  if (x.decision === 'Reply') {
    permit(r.state === 'Clarification' && r.actorId === me)
    check(x.text, 'Provide clarification.')
    return 'Open'
  }
  const ids = await candidates(c, r.category, r.recipientId, r.targetId, details.handing)
  permit(ids.includes(me) && me !== details.handing)
  check(['Accepted', 'Declined', 'Clarification'].includes(x.decision))
  if (x.decision !== 'Accepted') {
    check(x.text, 'Explain your decision.')
    return x.decision
  }
  check(people.includes(details.handing), 'The original assignment changed.')
  const queue = r.category === 'Management'
  if (queue) permit(manager(c))
  const next = people.filter((id) => id !== details.handing)
  if (!queue && !next.includes(me)) next.push(me)
  const shiftId =
    r.targetId ??
    (t.shiftId && !queue && (await crew(c, t.shiftId)).users.includes(me) ? t.shiftId : null)
  if (shiftId) {
    const roster = await crew(c, shiftId)
    check(
      next.every((id) => roster.users.includes(id)),
      'Transfer individual commitments separately before moving the shared task.',
    )
  }
  const kind = queue ? 'Ongoing' : next.length > 1 ? 'Shared' : 'Individual'
  const updated = await c.tx.task.update({
    where: { id: t.id },
    data: { shiftId, kind, details: { ...option(t), shiftId, kind, people: next } },
  })
  let receiving: number | undefined
  if (!queue && option(t).access) {
    const w = await taskWork(c, updated)
    receiving = w.seats.find((a) => a.userId === details.handing)?.slot
    w.seats = w.seats.filter((a) => a.userId !== details.handing)
    check(
      receiving && gate(await library(c), w, me, receiving).allowed,
      'Check qualifications for the transferred responsibility.',
    )
    check(
      !w.access.positions.length || !people.includes(me),
      'Arrange separate coverage for the vacated position.',
    )
  }
  await assign(c, updated, next, 'Handover', receiving)
  await history(c, t.id, 'Responsibility transferred', '', {
    from: t.shiftId,
    to: shiftId,
    people: next,
  })
  return 'Accepted'
}
