import { assignmentSlots } from '../training/eligibility.js'
import type { Task as Row, TaskTemplate } from '../../generated/client.js'
import { Problem, audit, type Tx } from '../security.js'
import type { Context, Worker } from '../time/core.js'
import { millis, staff, check } from '../schedule/store.js'
import {
  waitMap,
  type Spec,
  type Task,
  type TaskData,
  type Template,
} from '../../../../packages/shared/tasks.js'

export const manager = (c: Context) => c.me.role !== 'PARTNER'
export function permit(ok: unknown): asserts ok {
  if (!ok) throw new Problem(403, 'This responsibility or action is unavailable.')
}
export const active = (c: Context, user: string) =>
  c.people.some((p) => p.id === user && p.status === 'ACTIVE')
export const option = (r: Row) => r.details as Spec
export const blueprint = (t: TaskTemplate): Template => ({
  id: t.id,
  version: t.version,
  zone: t.zone,
  kind: t.kind,
  cursor: t.cursor,
  ...(t.data as Pick<Template, 'spec' | 'series'>),
})
export async function readTasks(c: Context): Promise<TaskData> {
  const { tx, businessId, people, me } = c,
    admin = manager(c)
  const list = await tx.task.findMany({
    where: { businessId, ...(!admin ? { state: { not: 'Draft' } } : {}) },
    orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
  })
  // Load one relation at a time on the transaction's single PostgreSQL connection.
  const taskId = { in: list.map((t) => t.id) }
  const group = <T extends { taskId: string | null }>(entries: T[]) => {
    const groups = new Map<string, T[]>()
    for (const entry of entries)
      if (entry.taskId) {
        const list = groups.get(entry.taskId) ?? []
        list.push(entry)
        groups.set(entry.taskId, list)
      }
    return groups
  }
  const assignments = group(
    await tx.taskAssignment.findMany({
      where: { taskId, endedAt: null },
      orderBy: [{ at: 'asc' }, { id: 'asc' }],
    }),
  )
  const items = group(await tx.taskItem.findMany({ where: { taskId }, orderBy: { position: 'asc' } }))
  const dependencies = group(
    await tx.taskDependency.findMany({ where: { taskId }, orderBy: { at: 'asc' } }),
  )
  const records = group(
    await tx.taskRecord.findMany({
      where: { taskId },
      include: { activity: { select: { sessionId: true } } },
      orderBy: { at: 'asc' },
    }),
  )
  const events = group(
    await tx.taskEvent.findMany({
      where: { taskId },
      select: { taskId: true, at: true, actorId: true, action: true, text: true },
      orderBy: { at: 'asc' },
    }),
  )
  const rows: Task[] = list.map((t) => ({
    ...option(t),
    notes: admin ? option(t).notes : '',
    id: t.id,
    kind: t.kind,
    categoryId: t.categoryId,
    shiftId: t.shiftId,
    capacity: t.capacity,
    creatorId: t.creatorId,
    createdAt: +t.createdAt,
    version: t.version,
    state: t.state,
    completedAt: millis(t.completedAt),
    archivedAt: millis(t.archivedAt),
    earliest: millis(t.earliest),
    due: millis(t.due),
    flagged: t.review,
    waitingAt: millis(t.waitingAt),
    waited: t.waited,
    templateId: t.templateId,
    ordinal: t.ordinal,
    people: (assignments.get(t.id) ?? []).map((a) => a.userId),
    items: (items.get(t.id) ?? []).map((i) => ({ ...i, at: millis(i.at) })),
    edges: (dependencies.get(t.id) ?? []).map((d) => ({ ...d, decidedAt: millis(d.decidedAt) })),
    priors: (dependencies.get(t.id) ?? []).filter((d) => d.state === 'Required').map((d) => d.priorId),
    records: (records.get(t.id) ?? [])
      .filter((r) => admin || !['Concern', 'No alternative'].includes(r.kind) || r.actorId === me.id)
      .map((r) => ({
        ...r,
        details: r.details as Record<string, string>,
        sessionId: r.activity?.sessionId ?? null,
        at: +r.at,
        resolvedAt: millis(r.resolvedAt),
      })),
    history: (events.get(t.id) ?? [])
      .filter(
        (e) => admin || (!e.action.startsWith('Concern') && !e.action.startsWith('No alternative')),
      )
      .map((e) => ({ ...e, at: +e.at })),
  }))
  const templates = admin
    ? (
        await tx.taskTemplate.findMany({ where: { businessId, kind: { in: ['Series', 'Library'] } } })
      ).map(blueprint)
    : []
  const alerts = (await tx.taskSetting.findUnique({ where: { userId: me.id } }))?.alerts ?? true
  return {
    rows,
    templates,
    alerts,
    names: Object.fromEntries(
      people
        .filter(
          (p) =>
            admin ||
            p.status === 'ACTIVE' ||
            rows.some(
              (t) =>
                t.people.includes(p.id) ||
                t.records.some((r) => r.actorId === p.id || r.recipientId === p.id) ||
                t.history.some((e) => e.actorId === p.id),
            ),
        )
        .map((p) => [p.id, p.name]),
    ),
  }
}
export async function history(
  c: Context,
  taskId: string | null,
  action: string,
  text = '',
  snapshot: object = {},
  templateId?: string,
) {
  const actorId = c.me.id
  await c.tx.taskEvent.create({
    data: {
      taskId,
      templateId,
      actorId,
      at: c.now,
      action,
      text,
      snapshot: JSON.parse(JSON.stringify(snapshot)),
    },
  })
  await audit(
    c.tx,
    c.businessId,
    actorId,
    'TASK_' + action.toUpperCase().replaceAll(' ', '_'),
    'Task',
    taskId ?? templateId!,
  )
}
export async function alert(
  c: Context,
  taskId: string,
  ids: string[],
  message: string,
  optional = false,
) {
  let recipients = [...new Set(ids)].filter((id) => active(c, id))
  if (optional) {
    const off = await c.tx.taskSetting.findMany({ where: { alerts: false } })
    recipients = recipients.filter((id) => !off.some((v) => v.userId === id))
  }
  for (const userId of recipients) {
    const event = 'task/' + taskId
    const data = { at: c.now, message: 'Tasks · ' + message, read: false }
    await c.tx.timeNotice.upsert({
      where: { userId_event: { userId, event } },
      create: { userId, event, ...data },
      update: data,
    })
  }
}
export const holders = async (tx: Tx, taskId: string) =>
  (
    await tx.taskAssignment.findMany({
      where: { taskId, endedAt: null },
      orderBy: [{ at: 'asc' }, { id: 'asc' }],
    })
  ).map((a) => a.userId)
export async function assign(c: Context, t: Row, users: string[], source: string, requested?: number) {
  const taskId = t.id
  check(
    users.length <= t.capacity && users.length === new Set(users).size,
    'Check task capacity and duplicate assignments.',
  )
  for (const userId of users) {
    permit(active(c, userId))
    if (option(t).exclusive) {
      const others = await c.tx.taskAssignment.findMany({
        where: {
          userId,
          endedAt: null,
          taskId: { not: taskId },
          task: { state: { notIn: ['Draft', 'Completed', 'Cancelled'] } },
        },
        include: { task: true },
      })
      check(
        t.earliest &&
          t.due &&
          !others.some(
            (a) =>
              option(a.task).exclusive &&
              a.task.earliest &&
              a.task.due &&
              +a.task.earliest < +t.due! &&
              +t.earliest! < +a.task.due,
          ),
        'Exclusive responsibilities need separate time windows.',
      )
    }
  }
  const slots = await assignmentSlots(c, t, users, source, requested)
  if (option(t).access) {
    for (const a of await c.tx.taskAssignment.findMany({
      where: { taskId, endedAt: null, slot: null },
    })) {
      const slot = slots.get(a.userId)
      if (slot) await c.tx.taskAssignment.update({ where: { id: a.id }, data: { slot } })
    }
  }
  const old = await holders(c.tx, taskId)
  const reorder =
    source === 'Reassigned' &&
    old
      .filter((id) => users.includes(id))
      .concat(users.filter((id) => !old.includes(id)))
      .some((id, i) => users[i] !== id)
  await c.tx.taskAssignment.updateMany({
    where: { taskId, endedAt: null, userId: { notIn: reorder ? [] : users } },
    data: { endedAt: c.now },
  })
  const added = users.filter((id) => !old.includes(id))
  const incoming = reorder ? users : added
  if (incoming.length)
    await c.tx.taskAssignment.createMany({
      data: incoming.map((userId, i) => ({
        taskId,
        userId,
        source,
        slot: slots.get(userId),
        at: new Date(+c.now + i),
      })),
    })
  if (t.state !== 'Draft') {
    await alert(c, t.id, added, 'New responsibility assigned')
    await alert(
      c,
      t.id,
      old.filter((id) => !users.includes(id)),
      'Assignment changed',
    )
  }
}
export async function graph(c: Context, extra?: { taskId: string; priorId: string }) {
  const all = await c.tx.task.findMany({
    where: { businessId: c.businessId },
    include: { taskTaskDependency: { where: { state: 'Required' } } },
  })
  const nodes = all.map((t) => ({
    id: t.id,
    state: t.state,
    flagged: t.review,
    priors: t.taskTaskDependency.map((e) => e.priorId),
  }))
  if (extra) {
    const node = nodes.find((n) => n.id === extra.taskId)!
    check(
      nodes.some((n) => n.id === extra.priorId && n.state !== 'Draft') &&
        !node.priors.includes(extra.priorId),
      'Choose a published prerequisite only once.',
    )
    node.priors.push(extra.priorId)
  }
  let waiting: Map<string, boolean>
  try {
    waiting = waitMap(nodes)
  } catch {
    throw new Problem(409, 'This prerequisite would create a circular dependency.')
  }
  if (extra) return
  for (const t of all) {
    const missing = waiting.get(t.id) && !['Draft', 'Cancelled'].includes(t.state)
    const flag = missing && t.state === 'Completed' && !t.review
    if (!!missing === !!t.waitingAt && !flag) continue
    const action = flag
      ? 'Review completed downstream work'
      : missing
        ? 'Waiting on dependency'
        : 'Prerequisites satisfied'
    await c.tx.task.update({
      where: { id: t.id },
      data: {
        version: { increment: 1 },
        review: flag ? true : undefined,
        waitingAt: missing ? c.now : null,
        waited: t.waited + (t.waitingAt ? Math.max(0, +c.now - +t.waitingAt) : 0),
      },
    })
    await history(c, t.id, action)
    await alert(c, t.id, [...(await holders(c.tx, t.id)), ...staff(c)], action)
  }
}
export async function edge(c: Context, taskId: string, priorId: string) {
  await graph(c, { taskId, priorId })
  await c.tx.taskDependency.create({ data: { taskId, priorId, actorId: c.me.id, at: c.now } })
  await history(c, taskId, 'Prerequisite added', '', { priorId })
}
export async function reminders(tx: Tx, businessId: string, people: Worker[], now: Date) {
  const rows = await tx.task.findMany({
    where: {
      businessId,
      state: { notIn: ['Completed', 'Cancelled', 'Draft'] },
      due: { lte: new Date(+now + 3600000) },
    },
    include: { taskTaskAssignment: { where: { endedAt: null } } },
  })
  for (const t of rows) {
    const late = +t.due! <= +now
    const ids = t.taskTaskAssignment.map((a) => a.userId)
    if (!ids.length || late) ids.push(...people.filter((p) => p.role !== 'PARTNER').map((p) => p.id))
    const event = 'task/' + t.id + '/' + (late ? 'late' : 'due') + '/' + Number(t.due)
    await tx.timeNotice.createMany({
      data: [...new Set(ids)]
        .filter((id) => people.some((p) => p.id === id && p.status === 'ACTIVE'))
        .map((userId) => ({
          userId,
          event,
          message: late
            ? 'Task overdue · Check outstanding responsibilities'
            : 'Task due within an hour',
        })),
      skipDuplicates: true,
    })
  }
}
