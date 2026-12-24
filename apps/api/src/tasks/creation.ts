import { gate } from '../training/eligibility.js'
import { library } from '../training/library.js'
import { validateAccess, readyCrew } from '../training/eligibility.js'
import { Problem } from '../security.js'
import type { Context } from '../time/core.js'
import type { Task, TaskTemplate, Shift } from '../../generated/client.js'
import { dayOf } from '../../../../packages/shared/time.js'
import { instances, type Spec, type Series, emptySpec } from '../../../../packages/shared/tasks.js'
import { check, date, staff, zoneOf } from '../schedule/store.js'
import { history, assign, edge, permit, alert, blueprint, graph, active, option } from './store.js'

export async function crew(c: Context, shiftId: string) {
  const s = await c.tx.shift.findFirst({
    where: { id: shiftId, creator: { businessId: c.businessId } },
    include: { assignments: { where: { state: 'Claimed' } } },
  })
  permit(s)
  const users = c.people
    .filter((p) => p.status === 'ACTIVE' && s.assignments.some((a) => a.memberId === p.memberId))
    .map((p) => p.id)
  return { s, users }
}
export function fields(d: Spec) {
  return {
    title: d.title,
    priority: d.priority,
    categoryId: d.categoryId,
    kind: d.kind,
    required: d.required,
    details: d,
    earliest: date(d.earliest),
    due: date(d.due),
    capacity: d.capacity,
    shiftId: d.shiftId,
  }
}
async function validate(c: Context, d: Spec, previous?: Pick<Task, 'categoryId'>) {
  const category = await c.tx.workCategory.findUnique({ where: { id: d.categoryId } })
  check(
    category && (!category.archived || previous?.categoryId === category.id),
    'Choose an active category.',
  )
  check(!d.earliest || !d.due || d.due >= d.earliest, 'Check availability and deadline.')
  check(
    !d.suggested || ((!d.earliest || d.suggested >= d.earliest) && (!d.due || d.suggested <= d.due)),
    'Suggestion must fall inside the task window.',
  )
  check(
    !d.exclusive || (d.earliest && d.due && d.earliest < d.due),
    'Exclusive work needs a start and a later deadline.',
  )
  check(
    new Set(d.people).size === d.people.length && d.people.every((id) => active(c, id)),
    'Choose distinct active partners.',
  )
  check(d.kind !== 'Individual' || d.people.length === 1, 'Choose exactly one responsible partner.')
  check(d.kind !== 'Shift' || d.shiftId, 'Choose the shift occurrence.')
  if (d.shiftId) {
    const { s, users } = await crew(c, d.shiftId)
    check(s.state !== 'Cancelled', 'Choose a live shift.')
    if (d.kind === 'Shift') {
      d.people = users
      d.capacity = 500
    } else
      check(
        d.people.every((id) => users.includes(id)),
        'Assignments must match the shift roster.',
      )
  }
  if (d.kind === 'Individual') d.capacity = 1
  else if (d.kind !== 'Available') d.capacity = Math.max(d.capacity, d.people.length)
  await validateAccess(c, d)
  check(d.people.length <= d.capacity, 'Too many assigned partners.')
}
async function addSteps(c: Context, taskId: string, items: Spec['items'], offset = 0) {
  if (items.length)
    await c.tx.taskItem.createMany({
      data: items.map((v, i) => ({ ...v, taskId, position: i + offset })),
    })
}
export async function create(
  c: Context,
  input: Spec,
  publish = true,
  templateId?: string,
  ordinal?: number,
  quiet = false,
) {
  const d = { ...input }
  const source = templateId
    ? await c.tx.taskTemplate.findUniqueOrThrow({ where: { id: templateId } })
    : null
  await validate(
    c,
    d,
    source && ['Each', 'Plan'].includes(source.kind) ? { categoryId: d.categoryId } : undefined,
  )
  if (d.shiftId && publish)
    check((await crew(c, d.shiftId)).s.state === 'Published', 'Publish the shift first.')
  const t = await c.tx.task.create({
    data: {
      ...fields(d),
      businessId: c.businessId,
      creatorId: source?.creatorId ?? c.me.id,
      state: publish ? 'Open' : 'Draft',
      createdAt: c.now,
      templateId,
      ordinal,
    },
  })
  await history(c, t.id, 'Created', '', d)
  await assign(
    c,
    t,
    d.kind === 'Shift' ? await readyCrew(c, t, d.people) : d.people,
    d.kind === 'Shift' ? 'Shift' : 'Assigned',
  )
  await addSteps(c, t.id, d.items)
  for (const priorId of d.priors) await edge(c, t.id, priorId)
  if (publish) {
    await history(
      c,
      t.id,
      'Published',
      d.people.length
        ? 'Assigned to ' + d.people.map((id) => c.people.find((p) => p.id === id)!.name).join(', ')
        : '',
    )
    if (!quiet && d.kind === 'Available')
      await alert(
        c,
        t.id,
        c.people.map((p) => p.id),
        'New voluntary task',
        true,
      )
  }
  return t
}
export async function amend(c: Context, t: Task, d: Spec) {
  check(
    ['Open', 'Draft', 'In progress', 'Partially completed', 'Reopened'].includes(t.state),
    'Only unfinished work can be changed.',
  )
  check(
    d.shiftId === t.shiftId && d.kind === t.kind,
    'Use reassignment or handover to move responsibilities.',
  )
  await validate(c, d, t)
  check(
    t.state === 'Draft' || option(t).procedure === d.procedure,
    'Retain the original procedure version.',
  )
  const original = await c.tx.taskItem.findMany({
    where: { taskId: t.id },
    orderBy: { position: 'asc' },
  })
  if (t.state === 'Draft') {
    check(d.items.length >= original.length, 'Keep existing steps. Cancel a draft to replace it.')
    for (const [i, v] of original.entries())
      await c.tx.taskItem.update({ where: { id: v.id }, data: d.items[i] })
  } else
    check(
      original.every((v, i) => v.text === d.items[i]?.text && v.required === d.items[i]?.required),
      'Published checklist items must be preserved.',
    )
  await addSteps(c, t.id, d.items.slice(original.length), original.length)
  const next = await c.tx.task.update({
    where: { id: t.id },
    data: { ...fields(d), version: { increment: 1 } },
  })
  await assign(c, next, d.people, 'Reassigned')
  const names = d.people.map((id) => c.people.find((p) => p.id === id)!.name).join(', ') || 'Unassigned'
  const changes = [
    t.priority !== d.priority ? 'Priority ' + t.priority + ' → ' + d.priority : '',
    Number(t.due) !== Number(d.due)
      ? 'Deadline ' +
        (t.due?.toISOString() ?? 'none') +
        ' → ' +
        (d.due ? new Date(d.due).toISOString() : 'none')
      : '',
    original.length !== d.items.length ? 'Checklist' : '',
    option(t).instructions !== d.instructions ? 'Instructions updated' : '',
    'Assigned · ' + names,
  ]
    .filter(Boolean)
    .join(' · ')
  await history(c, t.id, 'Edited', changes, { previous: option(t), next: d })
  if (t.state !== 'Draft') await alert(c, t.id, d.people, 'Check updated task details or assignments')
}
export async function template(
  c: Context,
  kind: string,
  d: Spec,
  series: Series | null = null,
  seriesId?: string,
) {
  const t = await c.tx.taskTemplate.create({
    data: {
      kind,
      creatorId: c.me.id,
      businessId: c.businessId,
      zone: await zoneOf(c),
      data: { spec: d, series },
      shiftId: d.shiftId,
      seriesId,
      createdAt: c.now,
    },
  })
  await history(c, null, 'Template created', '', { d, series }, t.id)
  return t
}
export async function batch(c: Context, t: TaskTemplate) {
  const b = blueprint(t),
    d = b.spec
  check(
    b.series && d.earliest && !d.shiftId && d.kind !== 'Each',
    'Choose a start and a standalone responsibility for calendar recurrence.',
  )
  check(!d.priors.length, 'Select recurring prerequisite series instead of one-off tasks.')
  let dates
  try {
    dates = instances(d, b.series.rule, t.zone, t.cursor)
  } catch {
    throw new Problem(409, 'Check the recurrence dates and include the starting weekday.')
  }
  check(dates.cursor > t.cursor, 'No dates remain.')
  const parents = await c.tx.task.findMany({
    where: { businessId: c.businessId, templateId: { in: b.series.parents }, state: { not: 'Draft' } },
  })
  const previous = await c.tx.task.findFirst({
    where: { templateId: t.id },
    orderBy: { earliest: 'desc' },
  })
  if (previous?.earliest && dates.rows.length)
    check(
      dayOf(dates.rows[0].spec.earliest!, t.zone) > dayOf(+previous.earliest, t.zone),
      'The new rule overlaps existing dates. Start a new series after the last occurrence.',
    )
  let first = ''
  for (const { ordinal, spec: s } of dates.rows) {
    const priors = b.series.parents.map((id) => {
      const candidates = parents.filter(
        (p) =>
          p.templateId === id && p.earliest && dayOf(+p.earliest, t.zone) === dayOf(s.earliest!, t.zone),
      )
      check(
        candidates.length === 1,
        'Generate one matching prerequisite on every selected business date first.',
      )
      return candidates[0].id
    })
    const row = await create(c, { ...s, priors }, true, t.id, ordinal, true)
    first ||= row.id
  }
  await c.tx.taskTemplate.update({
    where: { id: t.id },
    data: { cursor: dates.cursor, version: { increment: 1 } },
  })
  await history(
    c,
    null,
    'Occurrences generated',
    '',
    { cursor: dates.cursor, skipped: dates.skipped },
    t.id,
  )
  if (first && d.kind === 'Available')
    await alert(
      c,
      first,
      c.people.map((p) => p.id),
      'Recurring work available',
      true,
    )
}
export async function each(c: Context, d: Spec) {
  if (!d.shiftId) {
    check(d.people.length, 'Select one or more partners.')
    for (const user of d.people) await create(c, { ...d, kind: 'Individual', people: [user] })
    return
  }
  check((await crew(c, d.shiftId)).s.state !== 'Cancelled', 'Select an active occurrence.')
  await validate(c, d)
  check(!d.exclusive, 'Set exclusive windows on individual assignments.')
  await template(c, 'Each', d)
  await reconcile(c)
}
export async function reconcile(c: Context, departed?: string) {
  const { tx, businessId } = c
  const plans = await tx.taskTemplate.findMany({
    where: { businessId, kind: 'Plan', cursor: 0, shift: { state: 'Published' } },
  })
  for (const plan of plans) {
    const d = blueprint(plan).spec
    const { s } = await crew(c, d.shiftId!)
    await create(c, { ...d, due: +s.end }, true, plan.id, 0)
    await tx.taskTemplate.update({ where: { id: plan.id }, data: { cursor: 1 } })
  }
  const templates = await tx.taskTemplate.findMany({ where: { businessId, kind: 'Each' } })
  for (const source of templates) {
    const d = blueprint(source).spec
    const { s, users } = await crew(c, d.shiftId!)
    if (s.state !== 'Published') continue
    const existing = await tx.task.findMany({
      where: { templateId: source.id },
      include: { taskTaskAssignment: true },
    })
    const l = d.access ? await library(c) : null
    for (const user of users) {
      if (
        l &&
        d.access &&
        !gate(
          l,
          { id: s.id, access: d.access, seats: [], start: d.earliest ?? +s.start, end: d.due ?? +s.end },
          user,
          1,
        ).allowed
      )
        continue
      const prior = existing.find((t) =>
        t.taskTaskAssignment.some((a) => a.source === 'Assigned' && a.userId === user),
      )
      if (prior) {
        if (
          prior.shiftId === s.id &&
          prior.kind === 'Individual' &&
          !['Completed', 'Cancelled'].includes(prior.state) &&
          prior.taskTaskAssignment.every((a) => a.endedAt)
        ) {
          await assign(c, prior, [user], 'Shift')
          await tx.task.update({ where: { id: prior.id }, data: { version: { increment: 1 } } })
          await history(c, prior.id, 'Shift assignment restored', '', { user })
        }
        continue
      }
      await create(
        c,
        { ...d, kind: 'Individual', people: [user], due: d.due ?? +s.end },
        true,
        source.id,
      )
    }
  }
  const tasks = await tx.task.findMany({
    where: {
      businessId,
      archivedAt: null,
      state: { notIn: ['Completed', 'Cancelled'] },
      OR: [
        { shiftId: { not: null } },
        ...(departed ? [{ taskTaskAssignment: { some: { userId: departed, endedAt: null } } }] : []),
      ],
    },
    include: { taskTaskAssignment: { where: { endedAt: null } } },
  })
  let dirty = false
  for (const t of tasks) {
    const old = t.taskTaskAssignment.map((a) => a.userId)
    const roster = t.shiftId ? await crew(c, t.shiftId) : null
    const cancelled = roster?.s.state === 'Cancelled'
    const users = cancelled
      ? []
      : t.kind === 'Shift' && roster
        ? await readyCrew(c, t, roster.users)
        : old.filter((id) => active(c, id) && (!roster || roster.users.includes(id)))
    const publish =
      t.state === 'Draft' &&
      roster?.s.state === 'Published' &&
      t.templateId &&
      templates.some((v) => v.id === t.templateId)
    if (!cancelled && !publish && users.length === old.length && users.every((id) => old.includes(id)))
      continue
    dirty = true
    await assign(c, t, users, 'Shift')
    const lost = old.filter((id) => !users.includes(id))
    const needsReassignment = cancelled || (lost.length && t.kind !== 'Shift')
    await tx.task.update({
      where: { id: t.id },
      data: {
        version: { increment: 1 },
        ...(cancelled && t.state === 'Draft'
          ? { archivedAt: c.now }
          : { state: cancelled ? 'Cancelled' : publish ? 'Open' : undefined }),
      },
    })
    if (cancelled || lost.length)
      await tx.taskRecord.updateMany({
        where: {
          taskId: t.id,
          kind: { in: cancelled ? ['Handover', 'Help', 'Verification', 'Block'] : ['Handover'] },
          state: { in: ['Open', 'Clarification'] },
        },
        data: {
          state: 'Closed',
          resolution: 'Shift or roster changed',
          resolvedAt: c.now,
          resolverId: c.me.id,
        },
      })
    const event = cancelled
      ? 'Cancelled with shift'
      : needsReassignment
        ? 'Reassignment needed'
        : 'Shift roster updated'
    await history(c, t.id, event, '', { old, users, state: t.state })
    if (t.state !== 'Draft' || publish) await alert(c, t.id, [...old, ...users, ...staff(c)], event)
  }
  if (dirty || templates.length) await graph(c)
}
// Only move occurrence-derived deadlines on unstarted work, never a custom due date.
export async function retime(c: Context, s: Pick<Shift, 'id' | 'end'>, end: Date) {
  if (+s.end === +end) return
  const tasks = await c.tx.task.findMany({
    where: {
      businessId: c.businessId,
      shiftId: s.id,
      due: s.end,
      state: 'Open',
      templateId: { not: null },
      taskTaskRecord: { none: {} },
    },
  })
  for (const t of tasks) {
    const plan = await c.tx.taskTemplate.findUniqueOrThrow({ where: { id: t.templateId! } })
    if (!['Each', 'Plan'].includes(plan.kind) || blueprint(plan).spec.due) continue
    await c.tx.task.update({
      where: { id: t.id },
      data: { due: end, details: { ...option(t), due: +end }, version: { increment: 1 } },
    })
    await history(
      c,
      t.id,
      'Deadline changed with shift',
      s.end.toISOString() + ' → ' + end.toISOString(),
    )
  }
}
export type Duty = { title: string; required: boolean; every: boolean; library?: string }
export async function attach(c: Context, s: Shift, categoryId: string, duties: Duty[]) {
  for (const duty of duties) {
    const row = duty.library
      ? await c.tx.taskTemplate.findFirst({
          where: { id: duty.library, businessId: c.businessId, kind: 'Library' },
        })
      : null
    if (duty.library) permit(row)
    const base = row ? blueprint(row).spec : emptySpec(categoryId)
    check(
      await c.tx.workCategory.count({ where: { id: base.categoryId, archived: false } }),
      'Choose a template with a current category.',
    )
    const spec: Spec = {
      ...base,
      categoryId: base.categoryId,
      shiftId: s.id,
      people: [],
      priors: [],
      kind: duty.every ? 'Each' : 'Shift',
      title: duty.title,
      required: duty.required,
      earliest: null,
      due: null,
      suggested: null,
      exclusive: false,
    }
    await template(c, duty.every ? 'Each' : 'Plan', spec)
  }
}
