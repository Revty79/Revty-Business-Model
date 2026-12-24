import { peerInput, peers } from './peers.js'
import { z } from 'zod'
import {
  external,
  documentKind,
  pending,
  type Revision,
  type Fact,
} from '../../../../packages/shared/learning.js'
import type { Context } from '../time/core.js'
import { audit } from '../security.js'
import { check, person } from '../schedule/store.js'
import {
  library,
  allow,
  admin,
  notice,
  live,
  add,
  records,
  revision,
  canReview,
  standing,
  needs,
  active,
  deadline,
  management,
  renewUntil,
  today,
  completed,
  type Library,
} from './library.js'
import { publish, publishInput } from './publication.js'
import { submit, reviewAttempt, enrollment } from './assessment.js'
import { evaluateWork } from './review.js'
const id = z.uuid(),
  v = { revision: id },
  note = z.string().trim().max(3000),
  reason = note.min(1),
  date = z.union([z.iso.date(), z.literal('')])
export const learningInput = z.discriminatedUnion('op', [
  publishInput,
  peerInput,
  z.strictObject({
    op: z.literal('category'),
    name: z.string().trim().min(1).max(80),
    id: id.optional(),
    retired: z.boolean(),
  }),
  z.strictObject({ op: z.enum(['archive', 'pin']), id, version: z.int(), enabled: z.boolean() }),
  z.strictObject({
    op: z.enum(['view', 'bookmark', 'ack', 'enroll', 'help', 'activity']),
    ...v,
    text: note.optional(),
  }),
  z.strictObject({
    op: z.literal('assign'),
    ...v,
    user: id,
    kind: z.enum(['Required', 'Recommended', 'Retraining']),
    date,
    text: reason,
  }),
  z.strictObject({
    op: z.literal('submit'),
    ...v,
    index: z.int().nonnegative(),
    answers: z.array(z.union([note, z.array(z.int()).max(20)])).max(40),
    text: note,
  }),
  z.strictObject({
    op: z.literal('request'),
    ...v,
    issuer: note,
    reference: note,
    text: reason,
    date,
    until: date,
    external: z.boolean(),
  }),
  z.strictObject({
    op: z.literal('decide'),
    record: id,
    accepted: z.boolean(),
    feedback: reason,
    privateNote: note,
    results: z.array(z.boolean()).max(100),
  }),
  z.strictObject({
    op: z.literal('status'),
    ...v,
    user: id,
    state: z.enum(['Suspended', 'Revoked', 'Renewal required']),
    text: reason,
  }),
  z.strictObject({ op: z.literal('reviewer'), ...v, user: id, enabled: z.boolean() }),
  z.strictObject({
    op: z.literal('suggest'),
    ...v,
    text: reason,
    explanation: reason,
    replacement: note,
  }),
  z.strictObject({
    op: z.literal('outcome'),
    record: id,
    state: z.enum(['Draft created', 'Declined', 'Clarification', 'Already resolved', 'Reply']),
    text: reason,
  }),
  z.strictObject({
    op: z.literal('evaluate'),
    work: id,
    user: id,
    slot: z.int().positive(),
    text: reason,
    passed: z.boolean(),
    checks: z.array(z.boolean()).max(30),
    practice: note,
  }),
])
type Input = z.infer<typeof learningInput>

async function issue(l: Library, v: Revision, userId: string, by: string, request?: Fact) {
  const now = l.c.now
  const start = request?.effective ? new Date(request.effective) : now
  const until = request?.until ? new Date(request.until) : renewUntil(l, v, start)
  check(!until || (until > start && until > now), 'Supply a current verification period.')
  const versions = v.data.prerequisites
    .map(
      (id) =>
        records(l, userId, id).find((r) =>
          ['Completion', 'Acknowledgment', 'Credential'].includes(r.kind),
        )?.id,
    )
    .filter((v): v is string => !!v)
  await add(
    l,
    'Credential',
    'Qualified',
    v,
    { source: by, versions, issuer: request?.data.issuer, reference: request?.data.reference },
    {
      userId,
      effective: start,
      until,
      parentId: request?.id,
      once: 'award/' + userId + '/' + v.id + '/' + by,
    },
  )
  await notice(l.c, [userId], v.itemId, 'Qualification recorded')
}
export async function awards(l: Library, user: string) {
  const list = l.items.filter(
    (i) => i.kind === 'Qualification' && !i.archived && i.current?.data.automatic,
  )
  for (let n = 0; n < list.length; n++) {
    let count = 0
    for (const i of list) {
      const v = i.current!,
        d = v.data
      if (external(d) || d.practical.length || needs(l, user, v).length || standing(l, user, v).valid)
        continue
      const history = records(l, user, i.id),
        old = history.find((r) => r.kind === 'Credential')
      if (old && ['Suspended', 'Revoked'].includes(old.state)) continue
      const last = l.facts.find(
        (r) =>
          d.prerequisites.includes(r.itemId!) &&
          r.userId === user &&
          ['Completion', 'Acknowledgment'].includes(r.kind),
      )
      if (!last || (old && last.at <= old.at)) continue
      if (
        old &&
        d.retrain &&
        !d.prerequisites.every(
          (id) =>
            live(l, id)?.kind !== 'Course' ||
            records(l, user, id).some((r) => r.kind === 'Completion' && r.at > old.at),
        )
      )
        continue
      await issue(l, v, user, last.id)
      count++
    }
    if (!count) break
  }
}
async function decide(l: Library, x: Extract<Input, { op: 'decide' }>) {
  const f = l.facts.find((f) => f.id === x.record)
  allow(f && f.userId !== l.c.me.id && f.revisionId)
  const userId = f.userId
  check(pending(l.facts, f), 'A decision is already recorded.')
  const v = revision(l, f.revisionId, f.kind !== 'Attempt')
  if (f.kind === 'Attempt')
    await reviewAttempt(l, f, v, x.results, x.feedback, x.accepted, x.privateNote)
  else {
    allow(f.kind === 'Request' && active(l.c, userId))
    const verified = f.state === 'External'
    allow(
      verified
        ? admin(l.c) && (!v.data.reviewer || v.data.reviewer === l.c.me.id)
        : canReview(l, l.c.me.id, v),
    )
    if (x.accepted)
      check(
        !l.facts
          .slice(0, l.facts.indexOf(f))
          .some((r) => r.userId === userId && r.itemId === v.itemId && r.kind === 'Credential'),
        'Status changed after this request. Close the request and review current evidence.',
      )
    check(!x.accepted || !needs(l, userId, v).length, 'Prerequisites are outstanding.')
    check(!external(v.data) || verified, 'An external credential is required.')
    const checks = v.data.practical.filter((_, i) => x.results[i])
    if (x.accepted && !verified)
      check(checks.length === v.data.practical.length, 'Review each demonstration step.')
    await add(
      l,
      'Evaluation',
      x.accepted ? 'Verified' : 'Practice needed',
      v,
      { checks, feedback: x.feedback, privateNote: x.privateNote, source: f.state },
      { parentId: f.id, userId },
    )
    if (x.accepted) await issue(l, v, userId, f.id, f)
    await notice(l.c, [userId], v.itemId, 'Verification decision available')
  }
  await awards(l, userId)
}
export async function learn(c: Context, x: Input) {
  const { me, tx, businessId } = c,
    user = me.id
  const l = await library(c)
  if (x.op === 'peer') return peers(l, x)
  if (x.op === 'save') return publish(l, x)
  if (x.op === 'category') {
    allow(admin(c))
    check(
      !l.categories.some((k) => k.id !== x.id && k.name.toLowerCase() === x.name.toLowerCase()),
      'Category already exists.',
    )
    if (x.id) {
      check(
        l.categories.some((k) => k.id === x.id && k.name === x.name),
        'Retire an existing custom category or add a new name.',
      )
      await tx.learningCategory.update({ where: { id: x.id }, data: { retired: x.retired } })
    } else await tx.learningCategory.create({ data: { businessId, name: x.name } })
    await audit(tx, businessId, user, 'LEARNING_CATEGORY', 'Business', businessId)
    return
  }
  if (x.op === 'archive' || x.op === 'pin') {
    allow(admin(c))
    const item = l.items.find((i) => i.id === x.id)
    check(item && item.version === x.version)
    await tx.learningItem.update({
      where: { id: x.id },
      data: { version: { increment: 1 }, [x.op === 'archive' ? 'archived' : 'pinned']: x.enabled },
    })
    await audit(tx, businessId, user, 'LEARNING_' + x.op.toUpperCase(), 'Learning', x.id, {
      enabled: x.enabled,
    })
    return
  }
  if (x.op === 'decide') return decide(l, x)
  if (x.op === 'evaluate') return evaluateWork(l, x)
  if (x.op === 'outcome') {
    const f = l.facts.find((r) => r.id === x.record && r.kind === 'Suggestion')
    allow(f && f.revisionId && (admin(c) || f.userId === user))
    const prior = l.facts.find((r) => r.parentId === f.id)
    check(!prior || ['Clarification', 'Reply'].includes(prior.state), 'This suggestion is closed.')
    if (x.state === 'Reply') allow(f.userId === user && prior?.state === 'Clarification')
    else allow(admin(c))
    const source = revision(l, f.revisionId, false)
    if (x.state === 'Draft created') {
      const item = l.items.find((i) => i.id === source.itemId)!
      const base = item.history[0]
      await publish(l, {
        op: 'save',
        kind: item.kind,
        id: item.id,
        version: item.version,
        stage: 'Draft',
        change: 'Updated procedure',
        reason: x.text,
        data: {
          ...base.data,
          blocks: [
            ...base.data.blocks,
            { type: 'Paragraph', text: f.data.replacement || f.data.text!, href: '' },
          ],
        },
      })
    }
    await add(l, 'Outcome', x.state, source, { text: x.text }, { parentId: f.id, userId: f.userId })
    return notice(
      c,
      x.state === 'Reply' ? management(l) : [f.userId],
      f.id,
      'Instructional suggestion updated',
    )
  }
  if (!('revision' in x)) return
  const v = revision(
      l,
      x.revision,
      !['ack', 'view', 'submit', 'bookmark', 'suggest', 'activity', 'help'].includes(x.op),
    ),
    d = v.data
  const history = records(l, user, v.itemId)
  if (x.op === 'view' || x.op === 'bookmark') {
    const on = x.op === 'view' || history.find((r) => r.kind === 'Bookmark')?.state !== 'On'
    await add(l, x.op === 'view' ? 'Viewed' : 'Bookmark', on ? 'On' : 'Off', v)
    return
  }
  if (x.op === 'suggest') {
    check(documentKind(v.kind))
    const r = await add(l, 'Suggestion', 'Submitted', v, {
      text: x.text,
      replacement: x.replacement,
      explanation: x.explanation,
    })
    return notice(c, management(l), r.id, 'Instructional suggestion received')
  }
  if (x.op === 'ack') {
    check(documentKind(v.kind), 'Choose a procedure or article.')
    const prior = history.find((f) => f.kind === 'Acknowledgment' && f.revisionId === v.id)
    check(!prior || (prior.until && prior.until <= +c.now), 'Already acknowledged.')
    await add(
      l,
      'Acknowledgment',
      'Reviewed',
      v,
      { date: d.deadline, source: d.ack ? 'Required' : 'Reading' },
      {
        effective: c.now,
        until: renewUntil(l, v, c.now),
        once: 'read/' + user + '/' + v.id + '/' + (prior?.id ?? 'first'),
      },
    )
    return awards(l, user)
  }
  if (x.op === 'help') {
    await add(l, 'Help', 'Requested', v, { text: x.text })
    return notice(c, management(l), v.itemId + '/' + user, 'Training assistance requested')
  }
  if (x.op === 'activity') {
    const clock = await tx.workSession.findFirst({
      where: { memberId: me.memberId, state: 'Open', end: null },
    })
    check(clock, 'Start or continue your current clock first.')
    const category = await tx.workCategory.findFirst({ where: { name: 'Training', archived: false } })
    check(category, 'Choose an active Training category in Time.')
    const title = d.restricted || live(l, v.itemId)?.data.restricted ? 'Restricted instruction' : d.title
    const activity = await tx.workActivity.create({
      data: {
        sessionId: clock.id,
        categoryId: category.id,
        label: category.name,
        text: ('Training · ' + title + ' · v' + v.number + (x.text ? ' · ' + x.text : '')).slice(0, 220),
        done: true,
        createdAt: c.now,
      },
    })
    await add(l, 'Activity', 'Recorded', v, { source: activity.id }, { workId: clock.id })
    return
  }
  if (x.op === 'assign') {
    allow(admin(c) && v.kind === 'Course')
    person(c, x.user)
    check(!x.date || x.date >= today(l), 'Choose a deadline today or later.')
    await add(l, 'Assignment', x.kind, v, { date: x.date, text: x.text }, { userId: x.user })
    return notice(
      c,
      [x.user],
      v.itemId,
      x.kind === 'Recommended' ? 'Course reference shared' : 'Operational training assigned',
    )
  }
  if (x.op === 'enroll') {
    check(v.kind === 'Course' && !needs(l, user, v).length, 'Review the remaining prerequisites.')
    const old = enrollment(l, v, user)
    check(
      !old ||
        (history.some((f) => f.parentId === old.id && f.kind === 'Completion') &&
          !completed(l, user, v)) ||
        history.some((f) => f.kind === 'Assignment' && f.state === 'Retraining' && f.at > old.at) ||
        l.items.some(
          (i) =>
            i.current?.data.retrain &&
            i.current.data.prerequisites.includes(v.itemId) &&
            records(l, user, i.id).some((r) => r.kind === 'Credential' && r.at > old.at),
        ),
      'Resume existing training.',
    )
    await add(
      l,
      'Enrollment',
      'Enrolled',
      v,
      {},
      { once: 'enroll/' + user + '/' + v.id + '/' + (old?.id ?? 'first') },
    )
    return
  }
  if (x.op === 'submit') {
    check(v.kind === 'Course')
    await submit(l, v, x.index, x.answers, x.text)
    return awards(l, user)
  }
  if (x.op === 'reviewer') {
    allow(me.role === 'OWNER' && ['Course', 'Qualification'].includes(v.kind))
    person(c, x.user)
    const skill = live(l, d.reviewerSkill ?? v.itemId)
    if (x.enabled)
      check(
        skill?.kind === 'Qualification' && standing(l, x.user, skill).valid,
        'Only a currently qualified reviewer can be authorized.',
      )
    await add(l, 'Reviewer', x.enabled ? 'Granted' : 'Removed', v, {}, { userId: x.user })
    return
  }
  if (x.op === 'status') {
    allow(admin(c) && v.kind === 'Qualification')
    check(
      records(l, x.user, v.itemId).some((f) => f.kind === 'Credential'),
      'No previous award.',
    )
    await add(l, 'Credential', x.state, v, { text: x.text }, { userId: x.user })
    return notice(c, [x.user], v.itemId, 'Qualification status changed · ' + x.state)
  }
  if (x.op === 'request') {
    check(
      v.kind === 'Qualification' && !needs(l, user, v).length,
      'Complete applicable requirements first.',
    )
    check(
      !history.some((f) => f.kind === 'Request' && f.revisionId === v.id && pending(l.facts, f)),
      'Verification is already pending.',
    )
    const last = history.find((r) => r.kind === 'Credential')
    if (last && d.retrain)
      check(
        d.prerequisites.every(
          (id) =>
            live(l, id)?.kind !== 'Course' ||
            records(l, user, id).some((r) => r.kind === 'Completion' && r.at > last.at),
        ),
        'Complete the required refresher course.',
      )
    check(
      external(d) === x.external || (x.external && d.practical.length && !d.automatic),
      'Use the defined verification method.',
    )
    if (!x.external)
      check(!x.date && !x.until && !x.issuer && !x.reference, 'Internal awards use business dates.')
    if (x.external)
      check(
        x.issuer && x.reference && x.date,
        'Supply issuer, private credential reference and effective date.',
      )
    const start = deadline(l, x.date) ?? c.now,
      end = deadline(l, x.until, true)
    check(!end || (end > start && end > c.now), 'Check effective and expiration dates.')
    const limit = renewUntil(l, v, start)
    check(!limit || !end || end <= limit, 'Expiry exceeds the defined renewal period.')
    const req = await add(
      l,
      'Request',
      x.external ? 'External' : 'Practical',
      v,
      { text: x.text, issuer: x.issuer, reference: x.reference },
      { effective: start, until: end },
    )
    const reviewers = c.people.filter((p) => p.id !== user && canReview(l, p.id, v)).map((p) => p.id)
    return notice(c, [...management(l), ...reviewers], req.id, 'Verification requested')
  }
}
