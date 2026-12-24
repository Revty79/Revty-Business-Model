import { z } from 'zod'
import { approved, implemented, outcomes } from '../../../../packages/shared/ideas.js'
import { emptySpec } from '../../../../packages/shared/tasks.js'
import { unrestricted } from '../../../../packages/shared/learning.js'
import { library, active, revision, live } from '../training/library.js'
import { create } from '../tasks/creation.js'
import { graph, history } from '../tasks/store.js'
import type { Context } from '../time/core.js'
import type { Idea, IdeaEvent, IdeaTask } from '../../generated/client.js'
import { allow, check, entryData, record } from './store.js'

const optional = z.string().trim().max(3000).default(''),
  required = z.string().trim().min(1).max(3000),
  ids = z.array(z.uuid()).max(20).default([]),
  date = z.iso.date().or(z.literal('')).default('')
export const planInput = z.strictObject({
  title: required,
  user: z.uuid(),
  start: date,
  target: date,
  review: date,
  steps: required,
  resources: optional,
  duties: optional,
  dependencies: optional,
  knowledge: optional,
  reason: optional,
  skills: ids,
  procedure: z.uuid().or(z.literal('')).default(''),
  category: z.uuid(),
})
const progress = z.strictObject({ completed: optional, remaining: optional, blocked: optional })
const outcome = z.strictObject({
  result: z.enum(outcomes),
  expectations: required,
  costs: optional,
  benefits: optional,
  problems: optional,
  delays: optional,
  lessons: optional,
  stopped: optional,
  followup: required,
})
export const implementation = z.discriminatedUnion('action', [
  z.strictObject({ action: z.literal('Plan'), text: required, details: planInput }),
  z.strictObject({ action: z.enum(['Accept coordination', 'Decline coordination']) }),
  z.strictObject({ action: z.literal('Generate'), confirm: z.literal(true) }),
  z.strictObject({ action: z.literal('Link task'), task: z.uuid(), confirm: z.literal(true) }),
  z.strictObject({ action: z.literal('Progress'), text: required, details: progress }),
  z.strictObject({ action: z.literal('Implemented'), text: required }),
  z.strictObject({ action: z.literal('Outcome'), text: required, details: outcome }),
  z.strictObject({ action: z.literal('Close'), text: required }),
])
const steps = (s: string) =>
  s
    .split('\n')
    .map((s) => s.trim())
    .filter(Boolean)
export async function implement(
  c: Context,
  i: Idea & { events: IdeaEvent[]; tasks: IdeaTask[] },
  number: number,
  x: z.infer<typeof implementation>,
) {
  const { tx, me, businessId } = c,
    actor = me.id
  const plan = i.events.find((e) => e.kind === 'Plan'),
    details = plan ? planInput.parse(plan.data) : null
  const accepted =
    details && i.events.find((e) => e.kind === 'Accept coordination' && entryData(e).plan === plan?.id)
  const mandatory = accepted ? [details.user] : []
  const running = approved.includes(i.state),
    finished = implemented.includes(i.state)
  check(running || finished, 'An owner approval is required.')
  const log = (
    kind: string,
    text = '',
    data: Record<string, string | string[]> = {},
    state = i.state,
    extra: string[] = [],
  ) =>
    record(
      tx,
      i,
      number,
      actor,
      kind,
      text,
      data,
      state,
      [i.authorId, ...extra],
      'Team',
      c.now,
      mandatory,
    )
  if (x.action === 'Accept coordination' || x.action === 'Decline coordination') {
    allow(
      running && plan && details?.user === actor && !i.events.some((e) => entryData(e).plan === plan.id),
    )
    return log(x.action, '', { plan: plan.id, user: actor })
  }
  allow(me.role !== 'PARTNER' || (x.action === 'Progress' && accepted && actor === details?.user))
  if (x.action === 'Outcome') {
    check(
      finished || (running && plan && ['Unsuccessful', 'Discontinued'].includes(x.details.result)),
      'Record completion first or document an unsuccessful attempt.',
    )
    check(x.details.result !== 'Discontinued' || x.details.stopped, 'Explain why work stopped.')
    return log('Outcome', x.text, x.details, 'Outcome review')
  }
  if (x.action === 'Close') {
    check(i.state === 'Outcome review')
    return log('Closed', x.text, {}, 'Closed')
  }
  check(running)
  if (x.action === 'Plan') {
    const d = x.details,
      list = steps(d.steps)
    check(
      active(c, d.user) && list.length && list.length <= 20 && list.every((s) => s.length <= 120),
      'Choose an active coordinator and 1–20 steps, each up to 120 characters.',
    )
    check(!d.start || !d.target || d.start <= d.target, 'Check the plan dates.')
    check(!d.skills.length || d.reason, 'Explain the operational need for each restriction.')
    check(
      await tx.workCategory.findFirst({ where: { id: d.category, archived: false } }),
      'Choose an active work category.',
    )
    const l = await library(c)
    if (d.procedure) {
      const v = revision(l, d.procedure)
      allow(!v.data.restricted && v.kind === 'Procedure')
    }
    allow(d.skills.every((id) => live(l, id)?.kind === 'Qualification'))
    return log('Plan', x.text, d, 'Implementation in progress', [d.user])
  }
  check(plan && details, 'Prepare a plan first.')
  if (x.action === 'Progress') return log('Progress', x.text, x.details)
  if (x.action === 'Implemented') {
    check(
      !(await tx.ideaTask.count({
        where: { ideaId: i.id, task: { state: { notIn: ['Completed', 'Cancelled'] } } },
      })),
      'Resolve outstanding tasks before recording completion.',
    )
    return log('Implemented', x.text, {}, 'Implemented')
  }
  if (x.action === 'Link task') {
    allow(await tx.task.findFirst({ where: { businessId, id: x.task, state: { not: 'Draft' } } }))
    check(!i.tasks.some((t) => t.taskId === x.task), 'Already linked.')
    await tx.ideaTask.create({ data: { ideaId: i.id, number, taskId: x.task } })
    return log('Linked task', '', { task: x.task })
  }
  check(
    x.action === 'Generate' && accepted && active(c, details.user),
    'The proposed coordinator must accept this plan first.',
  )
  check(!i.tasks.some((t) => t.generation), 'Drafts were already created for this implementation.')
  let priorId: string | undefined
  for (const [position, title] of steps(details.steps).entries()) {
    const task = await create(
      c,
      {
        ...emptySpec(details.category),
        title,
        required: false,
        description: details.title.slice(0, 1000),
        requirements: [details.resources, details.knowledge].filter(Boolean).join('\n').slice(0, 1000),
        ...(details.procedure ? { procedure: details.procedure } : {}),
        access: { ...unrestricted(), required: details.skills, reason: details.reason },
      },
      false,
    )
    await tx.ideaTask.create({
      data: { ideaId: i.id, number, taskId: task.id, generation: 'step/' + position },
    })
    // These two unpublished drafts are in the same transaction. The normal edge
    // action requires a published predecessor. No pre-existing edges are replaced.
    if (priorId) {
      await tx.taskDependency.create({ data: { taskId: task.id, priorId, actorId: actor } })
      await history(c, task.id, 'Prerequisite added', '', { priorId })
    }
    priorId = task.id
  }
  await graph(c)
  return log('Draft tasks created', '', { source: plan.id })
}
