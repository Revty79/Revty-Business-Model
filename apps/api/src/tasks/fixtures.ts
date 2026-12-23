import type { Tx } from '../security.js'
import { timeZone } from '../time/core.js'
import { hour } from '../../../../packages/shared/time.js'
import { emptySpec, type Spec } from '../../../../packages/shared/tasks.js'

// Called only for a newly seeded, verified disposable Summit Studio.
export async function seedTasks(tx: Tx, reference: Date) {
  await timeZone(tx)
  const members = await tx.membership.findMany({ orderBy: { id: 'asc' } })
  const categories = await tx.workCategory.findMany({ orderBy: { id: 'asc' } })
  const shifts = await tx.shift.findMany({
    orderBy: [{ start: 'asc' }, { id: 'asc' }],
    include: { assignments: true },
  })
  const businessId = members[0].businessId,
    u = (i: number) => members[i].userId
  const at = (hours: number) => new Date(+reference - hour * hours)
  let n = 0
  const id = () => '77000000-0000-4000-8000-' + String(++n).padStart(12, '0')
  const base = emptySpec(categories[0].id)
  const steps = [
    { text: 'Check the print sample', required: true },
    { text: 'Prepare labels', required: true },
    { text: 'Leave a spare envelope', required: false },
  ]
  async function event(taskId: string, action: string, worker: number, when: Date) {
    const key = id()
    await tx.taskEvent.create({
      data: { id: key, taskId, action, actorId: u(worker), at: when, snapshot: { action } },
    })
    await tx.auditEvent.create({
      data: {
        id: key,
        businessId,
        action: 'TASK_' + action.toUpperCase().replaceAll(' ', '_'),
        actorId: u(worker),
        targetType: 'Task',
        targetId: taskId,
        occurredAt: when,
        changes: {},
      },
    })
  }
  async function make(
    title: string,
    who: number[],
    hours: number,
    state = 'Open',
    extra: Partial<Spec> = {},
    priors: string[] = [],
    waiting = false,
    templateId?: string,
    ordinal?: number,
  ) {
    const taskId = id(),
      people = who.map(u),
      createdAt = at(hours),
      done = state === 'Completed',
      completedAt = done ? at(hours - 0.5) : null
    const d: Spec = {
      ...base,
      title,
      kind: who.length === 1 ? 'Individual' : 'Shared',
      capacity: Math.max(1, who.length),
      people,
      due: +at(-24),
      ...extra,
      priors,
    }
    await tx.task.create({
      data: {
        id: taskId,
        businessId,
        creatorId: u(0),
        title,
        kind: d.kind,
        details: d,
        priority: d.priority,
        required: d.required,
        capacity: d.capacity,
        categoryId: d.categoryId,
        shiftId: d.shiftId,
        state,
        templateId,
        ordinal,
        createdAt,
        completedAt,
        waitingAt: waiting ? createdAt : null,
        earliest: d.earliest ? new Date(d.earliest) : null,
        due: d.due ? new Date(d.due) : null,
      },
    })
    await event(taskId, 'Published', 0, createdAt)
    for (const [j, userId] of people.entries())
      await tx.taskAssignment.create({
        data: { id: id(), taskId, userId, source: 'Assigned', at: new Date(+createdAt + j) },
      })
    for (const priorId of priors)
      await tx.taskDependency.create({
        data: { id: id(), taskId, priorId, actorId: u(0), at: createdAt },
      })
    for (const [position, v] of d.items.entries()) {
      const finished = done || (state === 'Partially completed' && !position)
      await tx.taskItem.create({
        data: {
          id: id(),
          taskId,
          position,
          ...v,
          workerId: finished ? people[0] : null,
          at: finished ? at(hours - 0.2) : null,
        },
      })
    }
    if (done || state === 'Partially completed') {
      for (const actorId of people)
        await tx.taskRecord.create({
          data: {
            id: id(),
            taskId,
            actorId,
            kind: 'Contribution',
            category: done ? 'Completed' : 'Partial progress',
            state: 'Recorded',
            text: done ? 'Checked the studio record.' : 'Sample checked. Labels still needed.',
            at: at(hours - 0.3),
          },
        })
      await event(taskId, done ? 'Completed' : 'Contribution recorded', who[0], at(hours - 0.5))
    }
    return taskId
  }
  const stepsForOrder = [
    'Receive customer order',
    'Verify requirements',
    'Confirm materials',
    'Prepare equipment',
    'Produce customer order',
    'Inspect completed order',
    'Package order',
    'Arrange delivery',
    'Confirm completion',
  ]
  const priorNumbers = [[], [0], [0], [0], [1, 2, 3], [4], [5], [6], [7]]
  const priorShifts = shifts.filter(
    (s) => s.title === 'Client proofing' && s.assignments.length && s.end < reference,
  )
  for (const complete of [true, false]) {
    const ids: string[] = []
    for (const [i, label] of stepsForOrder.entries()) {
      const past = priorShifts[Math.floor((i * priorShifts.length) / 9)]
      const person =
        complete && past
          ? members.findIndex((m) => m.id === past.assignments[0].memberId)
          : [1, 3, 0, 2, 0, 1, 4, 5, 3][i]
      const done = complete || i < 2 || i === 3
      const age = complete && past ? Math.max(0.7, (+reference - +past.start) / hour - i * 0.01) : 72 - i
      const taskId = await make(
        (complete ? 'Cedar' : 'Aspen') + ' · ' + label,
        [person],
        age,
        done ? 'Completed' : 'Open',
        {
          categoryId: categories[i % 4].id,
          shiftId: complete ? (past?.id ?? null) : null,
          items: i === 6 ? steps : [],
          priority: i === 2 ? 'Urgent' : 'Normal',
          due: +at(complete ? age - 0.6 : i === 2 ? 2 : -24),
          description: 'Community arts order · numbered prints',
          minutes: 25,
        },
        priorNumbers[i].map((j) => ids[j]),
        !complete && i >= 4,
      )
      ids.push(taskId)
      if (!complete && i === 2) {
        await tx.taskRecord.create({
          data: {
            id: id(),
            taskId,
            kind: 'Block',
            category: 'Missing materials',
            actorId: u(0),
            state: 'Open',
            at: at(12),
            text: 'The recycled stock has not arrived.',
            details: { help: 'Check with our supplier.' },
          },
        })
        await tx.taskRecord.create({
          data: {
            id: id(),
            taskId,
            kind: 'Help',
            actorId: u(0),
            state: 'Open',
            at: at(12),
            text: 'Can someone locate spare stock?',
          },
        })
      }
    }
  }
  const extra = await make('Organize sample display during stock delay', [0], 8, 'Completed', {
    required: false,
  })
  await tx.task.update({ where: { id: extra }, data: { kind: 'Accomplishment' } })
  await make('Prepare gallery packets', [0, 3, 4], 5, 'Partially completed', {
    items: steps,
    priority: 'High',
    location: 'Print room',
    minutes: 45,
  })
  await make('Restock the welcome desk', [], 6, 'Open', {
    kind: 'Available',
    capacity: 2,
    minutes: 15,
    required: false,
  })
  await make('Organize new sample archive', [], 12, 'Open', { kind: 'Ongoing' })
  const pending = await make('Verify the gallery signs', [3], 15, 'Awaiting verification', {
    review: 'Independent',
  })
  await tx.taskRecord.create({
    data: {
      id: id(),
      taskId: pending,
      kind: 'Verification',
      actorId: u(3),
      state: 'Open',
      text: 'Sign sizes checked.',
      at: at(4),
    },
  })
  const old = await make('Check last month’s visitor map', [1], 24 * 37, 'Reopened', { due: +at(3) })
  await event(old, 'Completed', 1, at(24 * 36))
  await event(old, 'Reopened', 0, at(22))
  await tx.taskRecord.create({
    data: {
      id: id(),
      taskId: old,
      kind: 'Exception',
      state: 'Recorded',
      actorId: u(0),
      text: 'One additional print permitted for proofing.',
      at: at(18),
    },
  })
  const prior = await make('Winter workshop stock review', [8, 3], 24 * 84, 'Completed', {
    due: +at(24 * 83),
  })
  await tx.taskRecord.create({
    data: {
      id: id(),
      taskId: prior,
      actorId: u(3),
      kind: 'Block',
      category: 'Missing materials',
      state: 'Resolved',
      text: 'Missing cover stock',
      resolution: 'Spare stock located.',
      at: at(24 * 84 - 0.1),
      resolverId: u(1),
      resolvedAt: at(24 * 84 - 0.2),
    },
  })
  const current = shifts.find((s) => s.title === 'Walk-in welcome desk')!
  const shift = await make('Visitor welcome kit', [2, 4], 3, 'Open', {
    kind: 'Shift',
    capacity: 500,
    shiftId: current.id,
    due: +current.end,
    items: steps,
  })
  await make('Check entry badges', [4], 2, 'Open', { shiftId: current.id, due: +current.end })
  await tx.taskRecord.create({
    data: {
      id: id(),
      taskId: shift,
      actorId: u(4),
      recipientId: u(2),
      kind: 'Handover',
      category: 'Partner',
      state: 'Open',
      text: 'The front desk needs cover.',
      details: { handing: u(4), remaining: 'Prepare the visitor kits.' },
      at: at(0.1),
    },
  })
  const note = await tx.chatMessage.findFirstOrThrow({
    where: { room: { shiftId: current.id }, kind: 'Handover' },
  })
  await tx.taskMessage.create({ data: { id: id(), taskId: shift, messageId: note.id } })
  const templateId = id(),
    anchor = +at(24 * 70)
  const weekly = {
    ...base,
    title: 'Weekly print quality check',
    kind: 'Individual' as const,
    people: [u(0)],
    earliest: anchor,
    due: anchor + hour * 12,
  }
  await tx.taskTemplate.create({
    data: {
      id: templateId,
      businessId,
      creatorId: u(0),
      createdAt: new Date(anchor),
      zone: 'America/Denver',
      kind: 'Series',
      cursor: 11,
      data: {
        spec: weekly,
        series: {
          rule: { frequency: 'Weekly', interval: 1, count: null, until: null, days: [] },
          parents: [],
        },
      },
    },
  })
  for (let i = 0; i <= 10; i++) {
    const h = (70 - i * 7) * 24
    await make(
      weekly.title,
      [0],
      h,
      i === 10 ? 'Open' : 'Completed',
      { ...weekly, earliest: +at(h), due: +at(h - 12) },
      [],
      false,
      templateId,
      i,
    )
  }
  await tx.taskTemplate.create({
    data: {
      id: id(),
      businessId,
      creatorId: u(1),
      kind: 'Library',
      zone: 'America/Denver',
      createdAt: at(72),
      data: { spec: { ...base, title: 'Print shipment', items: steps }, series: null },
    },
  })
  await tx.timeNotice.create({
    data: {
      id: id(),
      userId: u(0),
      event: 'task/' + pending,
      message: 'Tasks · Verification requested',
      at: at(4),
    },
  })
}
