import { z } from 'zod'
import {
  changes,
  content,
  kinds,
  documentKind,
  manual,
  safeLink,
  type Content,
} from '../../../../packages/shared/learning.js'
import { waitMap } from '../../../../packages/shared/tasks.js'
import { audit } from '../security.js'
import { check } from '../schedule/store.js'
import { type Library, admin, allow, checkRequirements, deadline, live, notice } from './library.js'

export const publishInput = z.strictObject({
  op: z.literal('save'),
  kind: z.enum(kinds),
  id: z.uuid().optional(),
  version: z.int().nonnegative(),
  data: content,
  stage: z.enum(['Published', 'Draft', 'Pending review']),
  reason: z.string().trim().max(1000),
  change: z.enum(changes),
  restore: z.uuid().optional(),
})
function checkGraph(l: Library, id: string, d: Content) {
  // Include scheduled publications so a delayed effective date cannot close a cycle.
  const nodes = l.items.map((i) => ({
    id: i.id,
    state: 'Open',
    flagged: false,
    priors: [
      ...new Set(
        i.history
          .filter((v) => v.stage === 'Published' && (v.id === i.current?.id || v.effective > +l.c.now))
          .flatMap((v) => v.data.prerequisites),
      ),
    ],
  }))
  let node = nodes.find((n) => n.id === id)
  if (!node) {
    node = { id, state: 'Open', flagged: false, priors: [] }
    nodes.push(node)
  }
  if (!d.effective || +deadline(l, d.effective)! <= +l.c.now) node.priors = []
  node.priors.push(...d.prerequisites)
  try {
    waitMap(nodes)
  } catch {
    check(false, 'These prerequisites would create a learning cycle.')
  }
}
export async function publish(l: Library, x: z.infer<typeof publishInput>) {
  const { c } = l,
    { businessId, tx, now, me } = c
  allow(admin(c))
  const old = l.items.find((i) => i.id === x.id)
  check(
    x.id ? old && !old.archived && old.kind === x.kind && old.version === x.version : !x.version,
    'Reopen the latest revision before saving.',
  )
  const last = old?.history[0]
  const restore = old?.history.find((v) => v.id === x.restore)
  if (x.restore) check(restore && x.reason, 'Explain the restoration.')
  const d = structuredClone(restore?.data ?? x.data)
  check(
    l.categories.some((v) => v.name === d.category && !v.retired) || last?.data.category === d.category,
    'Choose a current category.',
  )
  check(!d.restricted || documentKind(x.kind), 'Course and qualification definitions are team-visible.')
  if (old && x.stage === 'Published') check(x.reason, 'Explain this revision.')
  if (!documentKind(x.kind)) check(!d.ack)
  if (x.change === 'Acknowledgment required' && documentKind(x.kind)) d.ack = true
  for (const b of d.blocks)
    if (b.type === 'Link') check(safeLink(b.href), 'Use an HTTPS address or a supported internal link.')
  check(
    new Set(d.prerequisites).size === d.prerequisites.length && !d.prerequisites.includes(x.id ?? ''),
    'Choose distinct prerequisites and exclude this item.',
  )
  check(
    d.related.every((id) => live(l, id) && (!live(l, id)!.data.restricted || d.restricted)),
    'Check related items and visibility.',
  )
  if (d.work.length) {
    const allowed = new Set<string>()
    for (const t of await tx.task.findMany({ where: { businessId, state: { not: 'Draft' } } }))
      allowed.add(t.id)
    for (const t of await tx.shift.findMany({
      where: { creator: { businessId }, publishedAt: { not: null } },
    }))
      allowed.add(t.id)
    for (const t of await tx.taskTemplate.findMany({ where: { businessId } })) allowed.add(t.id)
    for (const t of await tx.shiftTemplate.findMany({ where: { creator: { businessId } } }))
      allowed.add(t.id)
    for (const t of await tx.workCategory.findMany()) allowed.add(t.id)
    check(
      d.work.every((id) => allowed.has(id)),
      'Select a valid work link.',
    )
  }
  if (x.kind === 'Course' && x.stage === 'Published') check(d.modules.length, 'Add at least one module.')
  if (x.kind !== 'Course') check(!d.modules.length)
  for (const m of d.modules) {
    for (const q of m.questions) {
      if (manual(q)) {
        q.correct = []
        q.options = []
        continue
      }
      if (q.type === 'True or false') q.options = ['True', 'False']
      const before = last?.data.modules
        .flatMap((v) => v.questions)
        .find(
          (p) =>
            p.prompt === q.prompt &&
            p.type === q.type &&
            JSON.stringify(p.options) === JSON.stringify(q.options),
        )
      if (!q.correct.length && before) q.correct = before.correct
      if (!q.explanation && before) q.explanation = before.explanation
      if (x.stage === 'Published')
        check(
          q.options.length >= 2 &&
            new Set(q.options).size === q.options.length &&
            q.correct.length &&
            new Set(q.correct).size === q.correct.length &&
            q.correct.every((i) => i < q.options.length) &&
            (q.correct.length === 1 || q.type === 'Multiple choice'),
          'Check each answer key and use distinct options.',
        )
    }
  }
  if (x.stage === 'Published') {
    checkRequirements(l, d)
    if (
      x.kind === 'Course' &&
      d.modules.some((m) => m.exercise || m.questions.some((q) => q.type === 'Practical demonstration'))
    )
      check(d.reviewerSkill, 'Practical work needs a reviewer qualification.')
    if (x.kind === 'Qualification' && old && old.current && old.current.data.credential !== d.credential)
      check(false, 'Use a new definition for a different credential type.')
  }
  const item = old
    ? await tx.learningItem.update({ where: { id: old.id }, data: { version: { increment: 1 } } })
    : await tx.learningItem.create({ data: { businessId, kind: x.kind } })
  if (x.stage === 'Published') checkGraph(l, item.id, d)
  const effective = deadline(l, d.effective) ?? now
  const v = await tx.learningRevision.create({
    data: {
      itemId: item.id,
      authorId: me.id,
      number: (last?.number ?? 0) + 1,
      at: now,
      stage: x.stage,
      change: x.change,
      reason: x.reason,
      data: d,
      effective,
    },
  })
  await audit(
    tx,
    businessId,
    me.id,
    x.restore ? 'LEARNING_RESTORED' : x.stage === 'Published' ? 'LEARNING_PUBLISHED' : 'LEARNING_DRAFT',
    'Learning',
    v.id,
    { number: v.number },
  )
  if (x.stage === 'Published') {
    await notice(
      c,
      c.people.filter((p) => !d.restricted || p.role !== 'PARTNER').map((p) => p.id),
      item.id,
      d.ack
        ? 'New reading acknowledgment required'
        : x.kind === 'Course'
          ? 'Course available'
          : x.kind + ' · ' + x.change,
    )
  }
}
