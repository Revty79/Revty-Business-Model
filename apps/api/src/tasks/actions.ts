import { taskAuthority, validateAccess } from '../training/eligibility.js'
import { z } from 'zod'
import type { Task as Row } from '../../generated/client.js'
import { waitMap, emptySpec, obstacles, spec, series } from '../../../../packages/shared/tasks.js'
import type { Context } from '../time/core.js'
import { staff, check } from '../schedule/store.js'
import {
  history,
  assign,
  edge,
  permit,
  alert,
  holders,
  blueprint,
  graph,
  active,
  option,
  manager,
} from './store.js'
import { create, each, template, batch, amend, crew, reconcile } from './creation.js'
import { handover, respond, postDiscussion } from './handover.js'
const id = z.uuid(),
  ref = { id, version: z.int().positive() },
  note = z.string().trim().max(1000),
  text = note.min(1)
export const taskInput = z.discriminatedUnion('op', [
  z.strictObject({
    op: z.literal('create'),
    data: spec,
    publish: z.boolean(),
    save: z.boolean().optional(),
    series: series.optional(),
  }),
  z.strictObject({
    op: z.literal('edit'),
    ...ref,
    data: spec,
    scope: z.enum(['One', 'Following', 'Future']),
  }),
  z.strictObject({ op: z.literal('generate'), ...ref }),
  z.strictObject({ op: z.literal('template'), ...ref, data: spec, series: series.nullable() }),
  z.strictObject({ op: z.literal('alerts'), enabled: z.boolean() }),
  z.strictObject({
    op: z.literal('extra'),
    title: z.string().trim().min(1).max(120),
    categoryId: id,
    text: note,
  }),
  z.strictObject({
    op: z.enum(['claim', 'start', 'publish', 'archive']),
    ...ref,
    slot: z.int().min(1).max(500).optional(),
  }),
  z.strictObject({
    op: z.enum([
      'complete',
      'partial',
      'help',
      'unavailable',
      'contribute',
      'cancel',
      'reopen',
      'exception',
      'concern',
      'clear',
      'discuss',
    ]),
    ...ref,
    text: note,
  }),
  z.strictObject({ op: z.literal('step'), ...ref, item: id, text: note }),
  z.strictObject({ op: z.literal('notify'), ...ref, target: z.enum(['Management', 'Dependents']) }),
  z.strictObject({ op: z.literal('attribute'), ...ref, user: id, text }),
  z.strictObject({
    op: z.literal('block'),
    ...ref,
    category: z.enum(obstacles),
    text,
    help: note,
    related: id.optional(),
  }),
  z.strictObject({
    op: z.literal('handover'),
    ...ref,
    to: z.enum(['Partner', 'Team', 'Shift', 'Available', 'Management']),
    recipient: id.optional(),
    shift: id.optional(),
    text,
    remaining: text,
    share: z.boolean(),
  }),
  z.strictObject({
    op: z.literal('dependency'),
    ...ref,
    prior: id,
    decision: z.enum(['Require', 'Waived', 'Removed']),
    text: note,
  }),
  z.strictObject({
    op: z.literal('answer'),
    ...ref,
    record: id,
    decision: z.enum([
      'Accepted',
      'Declined',
      'Clarification',
      'Return',
      'Resolved',
      'Confirmed',
      'Disputed',
      'Volunteer',
      'Reply',
      'Withdrawn',
    ]),
    text: note,
  }),
])
export type Command = z.infer<typeof taskInput>
async function work(c: Context, t: Row, category: string, text: string) {
  const { me, tx } = c
  const session = await tx.workSession.findFirst({
    where: { memberId: me.memberId, state: 'Open', end: null },
  })
  let activityId: string | undefined
  if (session) {
    const cat = await tx.workCategory.findUniqueOrThrow({ where: { id: t.categoryId } })
    const row = await tx.workActivity.create({
      data: {
        sessionId: session.id,
        categoryId: cat.id,
        label: cat.name,
        text: (t.title + ' · ' + category + (text ? ' — ' + text : '')).slice(0, 220),
        notes: text,
        done: true,
        createdAt: c.now,
      },
    })
    activityId = row.id
  }
  await tx.taskRecord.create({
    data: {
      taskId: t.id,
      actorId: me.id,
      activityId,
      kind: 'Contribution',
      text,
      category,
      state: 'Recorded',
      at: c.now,
    },
  })
}
export async function perform(c: Context, x: Command) {
  const { tx, me, businessId, now } = c,
    admin = manager(c),
    actorId = me.id
  if (x.op === 'alerts') {
    await tx.taskSetting.upsert({
      where: { userId: actorId },
      create: { userId: actorId, alerts: x.enabled },
      update: { alerts: x.enabled },
    })
    return
  }
  if (x.op === 'extra') {
    const t = await create(c, {
      ...emptySpec(x.categoryId),
      title: x.title,
      kind: 'Individual',
      people: [actorId],
      required: false,
    })
    await tx.task.update({
      where: { id: t.id },
      data: { kind: 'Accomplishment', completedAt: now, state: 'Completed' },
    })
    await work(c, t, 'Additional accomplishment', x.text)
    await history(c, t.id, 'Additional accomplishment', x.text)
    return
  }
  if (x.op === 'create') {
    permit(admin)
    if (x.save) await template(c, 'Library', x.data)
    if (x.series) {
      check(x.publish, 'Publish to start a series.')
      await batch(c, await template(c, 'Series', x.data, x.series))
    } else if (x.data.kind === 'Each') {
      check(x.publish, 'Publish per-person assignments.')
      await each(c, x.data)
    } else await create(c, x.data, x.publish)
    return graph(c)
  }
  if (x.op === 'template' || x.op === 'generate') {
    permit(admin)
    const row = await tx.taskTemplate.findFirst({ where: { businessId, id: x.id } })
    check(row && row.version === x.version, 'Template changed. Refresh before continuing.')
    if (x.op === 'generate') {
      check(row.kind === 'Series')
      await batch(c, row)
    } else {
      check(
        row.kind === 'Library' ||
          (row.kind === 'Series' &&
            x.series &&
            x.data.earliest &&
            !x.data.shiftId &&
            x.data.kind !== 'Each'),
        'Only calendar series and library templates can be updated.',
      )
      await validateAccess(c, x.data)
      if (row.kind === 'Series') {
        const before = blueprint(row)
        check(before.spec.earliest === x.data.earliest, 'Keep the starting date for existing series.')
        const seriesRows = await tx.taskTemplate.findMany({ where: { kind: 'Series', businessId } })
        check(
          x.series!.parents.every((p) => seriesRows.some((r) => r.id === p)),
          'Check the selected prerequisite series.',
        )
        try {
          waitMap(
            seriesRows.map((r) => ({
              id: r.id,
              state: 'Open',
              flagged: false,
              priors: r.id === row.id ? x.series!.parents : blueprint(r).series!.parents,
            })),
          )
        } catch {
          check(false, 'A recurring series cannot create a dependency cycle.')
        }
      }
      await tx.taskTemplate.update({
        where: { id: x.id },
        data: { data: { spec: x.data, series: x.series }, version: { increment: 1 } },
      })
      await history(c, null, 'Template edited', '', x, x.id)
    }
    return graph(c)
  }
  const t = await tx.task.findFirst({ where: { id: x.id, businessId } })
  permit(t && (admin || t.state !== 'Draft'))
  check(!(t.state === 'Draft' && t.archivedAt), 'This draft was retired.')
  check(t.version === x.version, 'Responsibility changed. Refresh before continuing.')
  const taskId = t.id,
    live = !['Draft', 'Completed', 'Cancelled'].includes(t.state),
    people = await holders(tx, t.id),
    mine = people.includes(actorId)
  const facts = await tx.taskRecord.findMany({ where: { taskId } })
  const pending = (kind: string) =>
    facts.find((r) => r.kind === kind && ['Open', 'Clarification'].includes(r.state))
  const ready = () =>
    check(
      live &&
        !t.waitingAt &&
        !pending('Block') &&
        !pending('Handover') &&
        (!t.earliest || t.earliest <= now),
      'Check the start, prerequisites, open obstacles and handover first.',
    )
  const notice = async (message: string, ids = [...people, ...staff(c)]) => alert(c, t.id, ids, message)
  const save = async (
    action: string,
    text = '',
    changes: Partial<Pick<Row, 'state' | 'archivedAt' | 'completedAt' | 'review'>> = {},
  ) => {
    await tx.task.update({ where: { id: t.id }, data: { ...changes, version: { increment: 1 } } })
    await history(c, taskId, action, text, x)
  }
  const insert = (kind: string, text: string, extra: object = {}) =>
    tx.taskRecord.create({ data: { taskId, kind, actorId, text, state: 'Open', at: now, ...extra } })
  const specNow = option(t)
  if (x.op === 'edit') {
    permit(admin)
    check(!pending('Handover'), 'Resolve or withdraw the handover before editing.')
    if (x.scope === 'One') await amend(c, t, x.data)
    else {
      const source = t.templateId && (await tx.taskTemplate.findUnique({ where: { id: t.templateId } }))
      check(source && source.kind === 'Series', 'Choose a recurring occurrence.')
      const b = blueprint(source)
      const list = await tx.task.findMany({
        where: {
          templateId: source.id,
          state: 'Open',
          earliest: { gt: now },
          ordinal: { gte: x.scope === 'Following' ? t.ordinal! : 0 },
          taskTaskRecord: { none: {} },
          taskTaskItem: { none: { at: { not: null } } },
        },
      })
      check(list.length, 'No untouched future instances.')
      for (const v of list) {
        const old = option(v)
        const offset = (n: number | null, prev: number | null, original: number | null) =>
          n && prev && original
            ? n - prev + original
            : n && x.data.earliest
              ? n - x.data.earliest + (old.earliest ?? 0)
              : n
        await amend(c, v, {
          ...x.data,
          earliest: old.earliest,
          due: offset(x.data.due, specNow.due, old.due),
          suggested: offset(x.data.suggested, specNow.suggested, old.suggested),
          priors: old.priors,
        })
      }
      await history(
        c,
        null,
        'Future instances edited',
        '',
        { count: list.length, version: b.version },
        source.id,
      )
    }
    return
  }
  if (x.op === 'answer') {
    const r = facts.find((a) => a.id === x.record)
    check(r && ['Open', 'Clarification'].includes(r.state), 'That request is closed.')
    const decision = x.decision
    let outcome: string = decision
    const changes: Partial<Pick<Row, 'state' | 'completedAt'>> = {}
    if (r.kind === 'Handover') {
      outcome = await respond(c, t, r, people, x)
    } else if (r.kind === 'Verification') {
      permit(admin && (specNow.review !== 'Independent' || r.actorId !== actorId))
      check(
        t.state === 'Awaiting verification' &&
          ['Accepted', 'Clarification', 'Return'].includes(decision),
      )
      if (decision === 'Accepted') {
        await taskAuthority(c, t, actorId, true, r.actorId)
        ready()
        changes.state = 'Completed'
        changes.completedAt = now
      } else {
        check(x.text, 'Explain what is needed.')
        changes.state = 'Partially completed'
        if (decision === 'Clarification') outcome = 'Requested clarification'
      }
    } else if (r.kind === 'Attribution') {
      permit(r.recipientId === actorId && ['Confirmed', 'Disputed'].includes(decision))
      if (decision === 'Disputed') {
        check(x.text, 'Explain the attribution issue.')
        await insert('Concern', x.text, { details: { attribution: r.id } })
      }
    } else if (r.kind === 'Help') {
      permit(
        live &&
          ((decision === 'Volunteer' && actorId !== r.actorId) ||
            (decision === 'Resolved' && (mine || admin))),
      )
      if (decision === 'Volunteer') {
        check(x.text, 'Describe your offer.')
        outcome = 'Volunteered'
      }
    } else {
      permit(
        decision === 'Resolved' && (admin || (r.kind === 'Block' && (mine || actorId === r.actorId))),
      )
      check(x.text, 'Explain the resolution.')
    }
    const again = outcome === 'Open' || outcome === 'Clarification'
    await tx.taskRecord.update({
      where: { id: r.id },
      data: { state: outcome, resolverId: actorId, resolution: x.text, resolvedAt: again ? null : now },
    })
    await save(
      r.kind + ' ' + outcome,
      ['Concern', 'No alternative', 'Attribution'].includes(r.kind) ? '' : x.text,
      changes,
    )
    await notice(r.kind + ' · ' + outcome, [
      r.actorId,
      ...staff(c),
      ...(['Concern', 'No alternative'].includes(r.kind) ? [] : people),
      ...(r.recipientId ? [r.recipientId] : []),
    ])
    if (changes.state === 'Completed') await downstream(c, t.id)
    return graph(c)
  }
  if (x.op === 'notify') {
    permit((admin || mine) && t.state !== 'Draft')
    if (x.target === 'Management') await notice('Management attention requested', staff(c))
    else await downstream(c, t.id, 'Please check a prerequisite')
    return save('Notified ' + x.target)
  }
  if (x.op === 'concern') {
    check(t.state !== 'Draft')
    check(x.text, 'Describe the concern.')
    await insert('Concern', x.text)
    await save('Concern raised')
    return notice('Task concern submitted', staff(c))
  }
  if (x.op === 'discuss') {
    check(x.text && t.state !== 'Draft', 'Enter a message on a published task.')
    await postDiscussion(c, t, x.text, false)
    return
  }
  if (x.op === 'archive') {
    permit(admin)
    check(!live && t.state !== 'Draft' && !t.archivedAt)
    return save('Archived', '', { archivedAt: now })
  }
  if (x.op === 'publish') {
    permit(admin)
    check(t.state === 'Draft')
    check(
      !(await tx.taskDependency.count({
        where: { taskId: t.id, state: 'Required', prior: { state: 'Draft' } },
      })),
      'Publish prerequisite drafts first.',
    )
    check(
      !t.shiftId || (await crew(c, t.shiftId)).users.length > 0 || t.kind !== 'Individual',
      'Reassign this task first.',
    )
    if (t.shiftId) check((await crew(c, t.shiftId)).s.state === 'Published', 'Publish the shift first.')
    check(t.kind !== 'Individual' || people.length === 1, 'Reassign this task first.')
    await assign(c, t, people, 'Published')
    await save('Published', '', { state: 'Open' })
    if (t.kind === 'Available')
      await alert(
        c,
        t.id,
        c.people.map((p) => p.id),
        'Available work published',
        true,
      )
    else await notice('Task published')
    return graph(c)
  }
  if (x.op === 'reopen' || x.op === 'clear') {
    permit(admin)
    check(t.kind !== 'Accomplishment' && t.state === 'Completed' && x.text, 'Explain the decision.')
    if (x.op === 'clear') check(t.review && !t.waitingAt, 'Check all prerequisites first.')
    if (t.shiftId && x.op === 'reopen')
      check((await crew(c, t.shiftId)).s.state === 'Published', 'Shift no longer published.')
    await save(
      x.op === 'clear' ? 'Review cleared' : 'Reopened',
      x.text,
      x.op === 'clear'
        ? { review: false }
        : { state: 'Reopened', archivedAt: null, completedAt: null, review: false },
    )
    if (x.op === 'reopen') {
      const remaining = people.filter((id) => active(c, id))
      await assign(c, t, remaining, 'Reopened')
      await reconcile(c)
      await downstream(c, t.id, 'Prerequisite reopened')
    }
    await notice(x.op === 'clear' ? 'Review cleared' : 'Responsibility reopened')
    return graph(c)
  }
  if (x.op === 'dependency') {
    permit(admin)
    check(live || t.state === 'Draft' || t.review)
    if (x.decision === 'Require') await edge(c, taskId, x.prior)
    else {
      check(x.text, 'A reason is required to waive or remove a prerequisite.')
      const updated = await tx.taskDependency.updateMany({
        where: { taskId, priorId: x.prior, state: 'Required' },
        data: { state: x.decision, deciderId: actorId, decidedAt: now, explanation: x.text },
      })
      check(updated.count)
    }
    await save('Dependency ' + x.decision, x.text)
    if (t.state !== 'Draft') await notice('Dependency ' + x.decision)
    return graph(c)
  }
  if (x.op === 'cancel') {
    permit(admin)
    check((live || t.state === 'Draft') && x.text, 'Explain the cancellation.')
    if (t.state === 'Draft') return save('Draft retired', x.text, { archivedAt: now })
    await tx.taskRecord.updateMany({
      where: {
        taskId,
        kind: { in: ['Handover', 'Verification', 'Help', 'Block'] },
        state: { in: ['Open', 'Clarification'] },
      },
      data: { state: 'Closed', resolverId: actorId, resolution: 'Cancelled', resolvedAt: now },
    })
    await tx.task.update({
      where: { id: t.id },
      data: { state: 'Cancelled', version: { increment: 1 } },
    })
    await history(c, t.id, 'Cancelled', x.text, { ...x, state: t.state, old: people })
    await notice('Task cancelled')
    await downstream(c, t.id, 'Cancelled prerequisite · Management decision needed')
    return graph(c)
  }
  if (x.op === 'exception') {
    permit(admin)
    check(x.text, 'Explain this exception.')
    await insert('Exception', x.text, { state: 'Recorded' })
    return save('Exception recorded', x.text)
  }
  check(live && t.state !== 'Awaiting verification', 'Check the current state or verification request.')
  if (x.op === 'claim') {
    check(t.kind === 'Available' && !mine && people.length < t.capacity, 'No eligible opening.')
    if (t.shiftId) permit((await crew(c, t.shiftId)).users.includes(actorId))
    ready()
    await assign(c, t, [...people, actorId], 'Claim', x.slot)
    await save('Claimed')
    return notice('Task claimed')
  }
  if (['start', 'contribute', 'partial', 'complete', 'step'].includes(x.op))
    await taskAuthority(c, t, actorId)
  const volunteer = facts.some(
    (r) => r.kind === 'Help' && r.state === 'Volunteered' && r.resolverId === actorId,
  )
  if (x.op === 'contribute' || x.op === 'partial') {
    permit(
      mine ||
        volunteer ||
        (t.kind === 'Shared' && (!t.shiftId || (await crew(c, t.shiftId)).users.includes(actorId))),
    )
    check(x.text, 'Describe your contribution.')
    if (x.op === 'partial') ready()
    await work(c, t, x.op === 'partial' ? 'Partial progress' : 'Contribution', x.text)
    return save(
      'Contribution recorded',
      x.text,
      x.op === 'partial' ? { state: 'Partially completed' } : {},
    )
  }
  permit(mine || (admin && ['help', 'block', 'handover'].includes(x.op)))
  if (x.op === 'block' || x.op === 'help' || x.op === 'unavailable') {
    check(x.text, 'Include an explanation.')
    if (x.op === 'block') {
      if (x.related)
        check(
          await tx.taskDependency.count({ where: { taskId, priorId: x.related, state: 'Required' } }),
        )
      await insert('Block', x.text, {
        category: x.category,
        relatedId: x.related,
        details: { help: x.help },
      })
      if (x.help) await insert('Help', x.help)
    } else await insert(x.op === 'help' ? 'Help' : 'No alternative', x.text)
    const action =
      x.op === 'block'
        ? 'Obstacle reported'
        : x.op === 'help'
          ? 'Assistance requested'
          : 'No alternative work'
    await save(action)
    await notice(action)
    if (x.op === 'help' || (x.op === 'block' && x.help))
      await alert(
        c,
        t.id,
        c.people.map((p) => p.id),
        'Assistance requested',
        true,
      )
    return
  }
  if (x.op === 'handover') {
    check(!pending('Handover'), 'A handover is pending.')
    await handover(c, t, x, people)
    return save('Handover offered', x.remaining)
  }
  ready()
  if (x.op === 'attribute') {
    permit(active(c, x.user) && x.user !== actorId)
    await insert('Attribution', x.text, { recipientId: x.user })
    await save('Helper identified')
    return notice('Please confirm a contribution', [x.user])
  }
  if (x.op === 'start') {
    check(t.state !== 'In progress')
    return save('Work started', '', { state: 'In progress' })
  }
  if (x.op === 'step') {
    const item = await tx.taskItem.findFirst({ where: { taskId, id: x.item, at: null } })
    check(item, 'This item is already complete.')
    await tx.taskItem.update({
      where: { id: item.id },
      data: { at: now, note: x.text, workerId: actorId },
    })
    await work(c, t, 'Checklist', item.text + (x.text ? ' · ' + x.text : ''))
    return save('Checklist completed', item.text, { state: 'Partially completed' })
  }
  if (x.op === 'complete') {
    check(
      !(await tx.taskItem.count({ where: { taskId, required: true, at: null } })),
      'Finish required checklist items first.',
    )
    const verify = specNow.review !== 'Automatic'
    await work(c, t, verify ? 'Submitted' : 'Completed', x.text)
    if (verify)
      await insert('Verification', x.text, {
        details: {
          contributors: [
            ...new Set([
              ...facts.filter((r) => r.kind === 'Contribution').map((r) => r.actorId),
              actorId,
            ]),
          ].join(','),
        },
      })
    await tx.taskRecord.updateMany({
      where: { taskId, kind: 'Help', state: 'Open' },
      data: { state: 'Closed', resolvedAt: now, resolverId: actorId },
    })
    await save(
      verify ? 'Verification requested' : 'Completed',
      x.text,
      verify ? { state: 'Awaiting verification' } : { state: 'Completed', completedAt: now },
    )
    await notice(verify ? 'Verification requested' : 'Completed')
    if (!verify) await downstream(c, t.id)
    return graph(c)
  }
}
async function downstream(c: Context, priorId: string, message = 'Prerequisite completed') {
  for (const d of await c.tx.taskDependency.findMany({
    where: { priorId, state: 'Required', task: { state: { notIn: ['Draft', 'Cancelled'] } } },
  }))
    await alert(c, d.taskId, [...(await holders(c.tx, d.taskId)), ...staff(c)], message)
}
