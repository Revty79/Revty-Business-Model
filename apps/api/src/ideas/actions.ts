import { randomUUID } from 'node:crypto'
import { z } from 'zod'
import {
  content,
  decisions,
  decided,
  pending,
  review,
  type Details,
} from '../../../../packages/shared/ideas.js'
import type { Context } from '../time/core.js'
import { active, library, revision } from '../training/library.js'
import { canonical } from '../messages/access.js'
import { allow, check, entryData, record, options, configure } from './store.js'
import { ballotInput, prepare, settle, finish, vote } from './ballots.js'
import { implementation, implement } from './plans.js'
const id = z.uuid(),
  version = z.int().nonnegative(),
  target = { id, version },
  reason = z.string().trim().min(1).max(3000),
  note = z.string().trim().max(3000).default(''),
  title = z.string().trim().min(1).max(160)
export const ideaInput = z.discriminatedUnion('op', [
  z.strictObject({
    op: z.literal('Option'),
    id: id.optional(),
    version,
    kind: z.enum(['Category', 'Template']),
    name: title,
    prompt: note,
    archived: z.boolean(),
  }),
  z.strictObject({ op: z.literal('Preference'), enabled: z.boolean() }),
  z.strictObject({
    op: z.literal('Vote'),
    ballot: id,
    revision: id,
    version,
    choice: z.int().nonnegative(),
  }),
  z.strictObject({
    op: z.literal('Save'),
    id: id.optional(),
    version,
    kind: z.enum(['Suggestion', 'Proposal']),
    publish: z.boolean(),
    data: content,
    text: note,
  }),
  z.strictObject({ op: z.literal('Invite'), ...target, user: id }),
  z.strictObject({ op: z.literal('Respond'), ...target, accept: z.boolean() }),
  z.strictObject({ op: z.literal('Review'), ...target, state: z.enum(review), text: reason }),
  z.strictObject({
    op: z.literal('Recommend'),
    ...target,
    recommendation: z.enum(['Accept', 'Reject', 'Further research']),
    text: reason,
  }),
  z.strictObject({
    op: z.enum([
      'Withdraw',
      'Convert',
      'Request vote',
      'Clarify',
      'Archive',
      'Correction',
      'Report',
      'Private note',
    ]),
    ...target,
    text: reason,
  }),
  z.strictObject({
    op: z.literal('Resolve'),
    ...target,
    report: id,
    text: reason,
    disposition: z.enum(['No action', 'Request correction', 'Escalated']),
  }),
  z.strictObject({ op: z.literal('Link'), ...target, related: id, text: reason }),
  z.strictObject({ op: z.literal('Ballot'), ...target, details: ballotInput }),
  z.strictObject({ op: z.enum(['Cancel ballot', 'Close ballot']), ...target, ballot: id, text: reason }),
  z.strictObject({
    op: z.literal('Decision'),
    ...target,
    decision: z.enum(decisions),
    text: reason,
    conditions: note,
    review: z.iso.date().or(z.literal('')).default(''),
  }),
  z.strictObject({ op: z.literal('Implementation'), ...target, command: implementation }),
])
type Input = z.infer<typeof ideaInput>
async function validate(
  c: Context,
  x: Extract<Input, { op: 'Save' }>,
  previous?: Details,
): Promise<Details> {
  const { tx, businessId } = c,
    d = x.data
  if (x.publish) check(d.title && d.summary, 'Enter a title and description before submitting.')
  const all = await options(c)
  function find(kind: 'Category' | 'Template', key: 'category' | 'template') {
    const opt = all.find((a) => a.kind === kind && a.id === d[key])
    check(
      !d[key] || (opt && (!opt.archived || previous?.[key] === opt.id)),
      'Choose an available ' + key + '.',
    )
    return opt
  }
  const category = find('Category', 'category'),
    template = find('Template', 'template')
  check(x.kind === 'Proposal' || !d.template)
  if (d.tasks.length)
    allow(
      (await tx.task.count({ where: { businessId, id: { in: d.tasks }, state: { not: 'Draft' } } })) ===
        d.tasks.length,
    )
  if (d.categories.length)
    allow((await tx.workCategory.count({ where: { id: { in: d.categories } } })) === d.categories.length)
  if (d.shifts.length)
    allow(
      (c.me.role !== 'PARTNER' || d.shifts.every((id) => previous?.shifts.includes(id))) &&
        (await tx.shiftTemplate.count({ where: { id: { in: d.shifts }, creator: { businessId } } })) ===
          d.shifts.length,
    )
  if (d.materials.length) {
    const l = await library(c)
    for (const id of d.materials) allow(!revision(l, id).data.restricted)
  }
  return {
    ...d,
    categoryName: category?.name ?? '',
    templateName: template?.name ?? '',
    prompt: template?.prompt ?? '',
  }
}
async function submit(c: Context, kind: string, data: Details, publish: boolean, source?: string) {
  const { tx, businessId, me, now } = c,
    id = randomUUID()
  const room = publish ? await canonical(c, 'Idea', 'idea/' + id, 'Discussion · ' + data.title) : null
  const i = await tx.idea.create({
    data: {
      id,
      businessId,
      kind,
      authorId: me.id,
      state: publish ? 'Submitted' : 'Draft',
      submittedAt: publish ? now : null,
      roomId: room?.id,
      createdAt: now,
      revisions: {
        create: {
          number: 1,
          data,
          reason: source ? 'From suggestion' : publish ? 'Submitted' : 'Private draft',
          authorId: me.id,
          published: publish,
          at: now,
        },
      },
    },
  })
  if (publish)
    await record(tx, i, 1, me.id, 'Submitted', '', source ? { related: source } : {}, i.state, 'team')
  return i
}
export async function idea(c: Context, x: Input) {
  const { tx, me, businessId, now } = c,
    admin = me.role !== 'PARTNER',
    actor = me.id
  allow(me.status === 'ACTIVE')
  if (x.op === 'Preference') {
    await tx.ideaPreference.upsert({
      where: { userId: actor },
      create: { userId: actor, enabled: x.enabled },
      update: { enabled: x.enabled },
    })
    return
  }
  if (x.op === 'Option') return configure(c, x)
  await settle(tx, businessId)
  if (x.op === 'Vote') return vote(c, x)
  if (x.op === 'Save' && !x.id) {
    check(!x.version)
    return submit(c, x.kind, await validate(c, x), x.publish)
  }
  allow(x.id)
  const i = await tx.idea.findFirst({
    where: { id: x.id, businessId },
    include: {
      revisions: { orderBy: { number: 'desc' }, take: 1, include: { ballots: true } },
      events: { orderBy: { sequence: 'desc' } },
      tasks: true,
    },
  })
  allow(i && (i.submittedAt || i.authorId === actor))
  check(x.version === i.version)
  const current = i.revisions[0],
    number = current.number,
    proposal = i.kind === 'Proposal',
    author = i.authorId === actor
  const ballot = current.ballots.find((b) => ['Scheduled', 'Open'].includes(b.state))
  const open = pending.includes(i.state) && !ballot
  const invitation = (id: string) =>
    i.events.find(
      (e) => ['Invited', 'Joined', 'Declined invitation'].includes(e.kind) && entryData(e).user === id,
    )?.kind
  const collaborator = author || invitation(actor) === 'Joined'
  if (x.op === 'Save') {
    allow(collaborator && i.kind === x.kind && (!i.submittedAt || x.publish))
    check(!i.submittedAt || open, 'The submission is frozen. Close or cancel active voting first.')
    if (i.submittedAt) check(x.text, 'Explain what changed.')
    const data = await validate(c, x, current.data as Details)
    const r = await tx.ideaRevision.create({
      data: {
        ideaId: i.id,
        authorId: actor,
        number: number + 1,
        published: x.publish,
        data,
        at: now,
        reason: x.text || (x.publish ? 'Submitted' : 'Private draft'),
      },
    })
    if (!x.publish) return tx.idea.update({ where: { id: i.id }, data: { version: { increment: 1 } } })
    const room = await canonical(c, 'Idea', 'idea/' + i.id, 'Discussion · ' + data.title)
    if (!i.submittedAt)
      await tx.idea.update({
        where: { id: i.id },
        data: { submittedAt: now, roomId: room.id, state: 'Submitted' },
      })
    else
      await tx.chatRoom.update({ where: { id: room.id }, data: { title: 'Discussion · ' + data.title } })
    return record(
      tx,
      i,
      r.number,
      actor,
      i.submittedAt ? 'Revised' : 'Submitted',
      x.text,
      {},
      'Submitted',
      i.submittedAt ? [i.authorId] : 'team',
    )
  }
  allow(i.submittedAt)
  const log = (
    kind: string,
    text: string,
    data: Record<string, string | string[]> = {},
    state = i.state,
    recipients: string[] | 'management' | 'team' | false = [i.authorId],
    scope = 'Team',
  ) => record(tx, i, number, actor, kind, text, data, state, recipients, scope)
  const managers = c.people.filter((p) => p.role !== 'PARTNER').map((p) => p.id)
  switch (x.op) {
    case 'Report':
      return log('Report', x.text, {}, i.state, 'management', 'Management')
    case 'Private note':
      allow(admin)
      return log('Private note', x.text, {}, i.state, false, 'Management')
    case 'Resolve': {
      allow(admin)
      check(
        i.events.some((e) => e.kind === 'Report' && e.id === x.report) &&
          !i.events.some((e) => entryData(e).report === x.report),
        'Report unavailable or resolved.',
      )
      await log(
        'Resolution',
        x.text,
        { report: x.report, disposition: x.disposition },
        i.state,
        false,
        'Management',
      )
      return log('Moderation', x.disposition)
    }
    case 'Correction':
      allow(admin)
      return log('Correction', x.text)
    case 'Archive':
      allow(admin)
      check(
        ['Closed', 'Declined', 'Converted to proposal', 'Withdrawn', 'Implemented'].includes(i.state),
      )
      return log('Archived', x.text, {}, 'Archived')
    case 'Implementation':
      return implement(c, i, number, x.command)
    case 'Close ballot':
    case 'Cancel ballot':
      allow(admin)
      check(ballot && ballot.id === x.ballot)
      return finish(tx, i, number, ballot, actor, x.text, x.op === 'Cancel ballot')
  }
  check(open, 'This stage is closed or frozen for voting.')
  switch (x.op) {
    case 'Invite':
      allow(proposal && author && x.user !== actor && active(c, x.user))
      check(
        !['Invited', 'Joined'].includes(invitation(x.user) ?? ''),
        'Already invited or contributing.',
      )
      return log('Invited', '', { user: x.user }, i.state, [x.user])
    case 'Respond':
      allow(invitation(actor) === 'Invited')
      return log(x.accept ? 'Joined' : 'Declined invitation', '', { user: actor })
    case 'Withdraw':
      allow(author)
      return log('Withdrawn', x.text, {}, 'Withdrawn')
    case 'Clarify':
      allow(collaborator)
      return log('Clarification', x.text, {}, 'Under review', managers)
    case 'Request vote':
      allow(proposal)
      return log('Vote requested', x.text, {}, i.state, managers)
    case 'Link': {
      allow(admin)
      const other = await tx.idea.findFirst({
        where: { id: x.related, businessId, submittedAt: { not: null } },
      })
      allow(other && other.id !== i.id)
      check(!i.events.some((e) => entryData(e).related === other.id), 'Already linked.')
      return log('Related idea', x.text, { related: other.id })
    }
    case 'Convert': {
      allow(!proposal && author)
      const created = await submit(c, 'Proposal', current.data as Details, true, i.id)
      return log('Converted', x.text, { related: created.id }, 'Converted to proposal')
    }
    case 'Review':
      allow(admin)
      check(proposal || !['Ready for advisory vote', 'Awaiting owner decision'].includes(x.state))
      return log(
        'Review',
        x.text,
        {},
        !proposal && x.state === 'Needs clarification' ? 'Additional information requested' : x.state,
      )
    case 'Recommend':
      allow(admin)
      return log('Recommendation', x.text, { recommendation: x.recommendation }, i.state, [
        i.authorId,
        ...managers,
      ])
    case 'Ballot':
      allow(admin && proposal)
      return prepare(c, i, number, current.id, x.details)
    case 'Decision':
      allow(me.role === 'OWNER')
      return log(
        'Decision',
        x.text,
        {
          decision: x.decision,
          conditions: x.conditions,
          review: x.review,
          ballots: current.ballots.filter((b) => b.state === 'Closed').map((b) => b.id),
          recommendations: i.events
            .filter((e) => e.number === number && e.kind === 'Recommendation')
            .map((e) => e.id),
        },
        decided(x.decision, i.kind),
        'team',
      )
  }
}
