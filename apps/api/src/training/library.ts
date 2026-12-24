import type { Context } from '../time/core.js'
import { audit, Problem } from '../security.js'
import { zoneOf, check, staff } from '../schedule/store.js'
import { dayOf, range, zoned } from '../../../../packages/shared/time.js'
import {
  categories,
  external,
  documentKind,
  type Content,
  type Item,
  type Kind,
  type Revision,
  type Fact,
  type Standing,
  type Details,
} from '../../../../packages/shared/learning.js'
export const admin = (c: Context) => c.me.role !== 'PARTNER'
export function allow(ok: unknown): asserts ok {
  if (!ok) throw new Problem(403, 'This training action is unavailable.')
}
export const active = (c: Context, id: string) =>
  c.people.some((p) => p.id === id && p.status === 'ACTIVE')
export async function library(c: Context) {
  const { tx, businessId, now } = c
  const zone = await zoneOf(c)
  const items: Item[] = []
  const revisions = new Map<string, Revision>()
  const versions = await tx.learningItem.findMany({
    where: { businessId },
    include: { revisions: { orderBy: { number: 'desc' } } },
    orderBy: { id: 'asc' },
  })
  for (const { revisions: rows, ...item } of versions) {
    const kind = item.kind as Kind
    const history = rows.map((v) => {
      const r = { ...v, kind, at: +v.at, effective: +v.effective, data: v.data as Content }
      revisions.set(r.id, r)
      return r
    })
    const current = history.find((v) => v.stage === 'Published' && v.effective <= +now) ?? null
    items.push({ ...item, kind, current, history })
  }
  const facts: Fact[] = (
    await tx.learningRecord.findMany({ where: { businessId }, orderBy: { sequence: 'desc' } })
  ).map((r) => ({
    id: r.id,
    userId: r.userId,
    actorId: r.actorId,
    kind: r.kind,
    state: r.state,
    revisionId: r.revisionId,
    itemId: r.revisionId ? revisions.get(r.revisionId)!.itemId : null,
    parentId: r.parentId,
    workId: r.workId,
    at: +r.at,
    effective: r.effective ? +r.effective : null,
    until: r.until ? +r.until : null,
    data: r.data as Details,
  }))
  const custom = await tx.learningCategory.findMany({ where: { businessId }, orderBy: { name: 'asc' } })
  return {
    items,
    revisions,
    facts,
    zone,
    c,
    categories: [
      ...categories.map((name) => ({ name, id: name, retired: false })),
      ...custom.map(({ id, name, retired }) => ({ name, id, retired })),
    ],
  }
}
export type Library = Awaited<ReturnType<typeof library>>
export function visible(l: Library, v: Revision) {
  if (admin(l.c)) return true
  const item = l.items.find((i) => i.id === v.itemId)
  return (
    !!item?.current &&
    !item.archived &&
    !item.current.data.restricted &&
    !v.data.restricted &&
    v.stage === 'Published' &&
    v.effective <= +l.c.now
  )
}
export const live = (l: Library, id: string) =>
  l.items.find((i) => i.id === id && !i.archived)?.current ?? null
export function revision(l: Library, id: string, current = true) {
  const r = l.revisions.get(id)
  allow(r && visible(l, r) && r.stage === 'Published' && (!current || live(l, r.itemId)?.id === id))
  return r
}
type Extra = {
  userId?: string
  parentId?: string
  workId?: string
  once?: string
  effective?: Date
  until?: Date
}
export async function add(
  l: Library,
  kind: string,
  state: string,
  rev: Revision | null,
  data: Details = {},
  extra: Extra = {},
) {
  const { tx, businessId, now, me } = l.c
  const row = await tx.learningRecord.create({
    data: {
      businessId,
      actorId: me.id,
      userId: me.id,
      kind,
      state,
      revisionId: rev?.id,
      at: now,
      ...extra,
      data,
    },
  })
  const f: Fact = {
    id: row.id,
    itemId: rev?.itemId ?? null,
    userId: row.userId,
    actorId: me.id,
    kind,
    state,
    revisionId: row.revisionId,
    parentId: row.parentId,
    workId: row.workId,
    at: +now,
    effective: row.effective ? +row.effective : null,
    until: row.until ? +row.until : null,
    data,
  }
  l.facts.unshift(f)
  if (!['Viewed', 'Bookmark'].includes(kind))
    await audit(tx, businessId, me.id, 'TRAINING_' + kind.toUpperCase(), 'Learning', row.id)
  return f
}
export async function notice(c: Context, users: string[], key: string, text: string) {
  const event = 'training/' + key
  for (const userId of new Set(users.filter((id) => active(c, id)))) {
    const data = { message: 'Training · ' + text, read: false, at: c.now }
    await c.tx.timeNotice.upsert({
      where: { userId_event: { userId, event } },
      create: { userId, event, ...data },
      update: data,
    })
  }
}
export const management = (l: Library) => staff(l.c)
export const deadline = (l: Library, date: string, end = false) =>
  date ? new Date(range(date, date, l.zone)[end ? 'until' : 'from']) : undefined
export function renewUntil(l: Library, v: Revision, start: Date) {
  const days = v.data.renew
  if (days)
    return new Date(
      zoned(+start, l.zone).toPlainDate().add({ days }).toZonedDateTime(l.zone).epochMilliseconds,
    )
}
export const today = (l: Library) => dayOf(+l.c.now, l.zone)
export const records = (l: Library, userId: string, itemId: string) =>
  l.facts.filter((f) => f.userId === userId && f.itemId === itemId)
export const hasRead = (l: Library, user: string, v: Revision, at = +l.c.now) =>
  !!l.facts.find(
    (f) =>
      f.userId === user &&
      f.revisionId === v.id &&
      f.kind === 'Acknowledgment' &&
      (!f.until || f.until > at),
  )
export function completed(l: Library, user: string, v: Revision, at = +l.c.now) {
  const done = records(l, user, v.itemId).find((f) => f.kind === 'Completion')
  if (!done || (done.until && done.until <= at)) return false
  const original = l.revisions.get(done.revisionId!)!
  return !l.items
    .find((i) => i.id === v.itemId)!
    .history.some(
      (h) =>
        h.stage === 'Published' &&
        h.number > original.number &&
        h.effective <= at &&
        h.change === 'Retraining required',
    )
}
export function needs(
  l: Library,
  user: string,
  v: Revision,
  when = +l.c.now,
  trail: string[] = [],
): string[] {
  if (trail.includes(v.itemId)) return [v.itemId]
  const ids = v.data.prerequisites.filter((id) => {
    const item = l.items.find((i) => i.id === id && !i.archived)
    const p = item?.history.find((r) => r.stage === 'Published' && r.effective <= when)
    if (!p || p.data.restricted) return true
    if (p.kind === 'Qualification') return !standing(l, user, p, when, [...trail, v.itemId]).valid
    if (p.kind === 'Course') return !completed(l, user, p, when)
    return !hasRead(l, user, p, when)
  })
  return ids
}
export function standing(
  l: Library,
  user: string,
  v: Revision,
  at = +l.c.now,
  trail: string[] = [],
): Standing {
  const list = records(l, user, v.itemId)
  const credentials = list.filter((f) => f.kind === 'Credential')
  // A pending future renewal does not displace the still valid prior period.
  const current = credentials.find((f) => !f.effective || f.effective <= at) ?? credentials[0]
  const req = needs(l, user, v, at, trail)
  const applied = list.find((f) => f.kind === 'Request' || f.kind === 'Evaluation')
  const until = current?.until ?? null
  const state = current?.state
  let status = 'Not started'
  if (state === 'Suspended' || state === 'Revoked' || state === 'Renewal required') status = state
  else if (until && until <= at) status = 'Expired'
  else if (current?.effective && current.effective > at) status = 'Not effective'
  else if (state === 'Qualified') {
    const source = l.revisions.get(current!.revisionId!)!
    const outdated = l.items
      .find((i) => i.id === v.itemId)!
      .history.some(
        (h) =>
          h.stage === 'Published' &&
          h.number > source.number &&
          h.effective <= at &&
          ['Retraining required', 'Acknowledgment required'].includes(h.change),
      )
    status =
      req.length || outdated
        ? 'Renewal required'
        : until && until - at <= Math.max(0, ...v.data.reminders) * 86400000
          ? 'Expiring soon'
          : 'Qualified'
  } else if (applied?.kind === 'Request') status = 'Awaiting verification'
  else if (
    list.some((f) => ['Request', 'Evaluation'].includes(f.kind)) ||
    v.data.prerequisites.some((id) =>
      records(l, user, id).some((f) =>
        ['Enrollment', 'Acknowledgment', 'Completion', 'Credential'].includes(f.kind),
      ),
    )
  )
    status = 'In progress'
  return {
    id: v.itemId,
    userId: user,
    status,
    until,
    valid: status === 'Qualified' || status === 'Expiring soon',
    needs: req,
  }
}
export function canReview(l: Library, user: string, v: Revision) {
  if (!active(l.c, user)) return false
  const grant = records(l, user, v.itemId).find((f) => f.kind === 'Reviewer')?.state === 'Granted'
  const manager = l.c.people.some((p) => p.id === user && p.role !== 'PARTNER')
  if ((!grant && !manager) || (v.data.reviewer && v.data.reviewer !== user && !grant)) return false
  const id =
    v.data.reviewerSkill ??
    (v.kind === 'Qualification' && (grant || v.data.practical.length) ? v.itemId : null)
  if (!id) return manager
  const skill = live(l, id)
  return !!skill && standing(l, user, skill).valid
}
export function checkRequirements(l: Library, d: Content) {
  for (const id of d.prerequisites)
    check(
      live(l, id) && !live(l, id)!.data.restricted,
      'Choose a currently published learning prerequisite.',
    )
  for (const m of d.modules)
    for (const id of m.reading) {
      const v = revision(l, id, false)
      check(documentKind(v.kind) && !v.data.restricted, 'Choose published team reading.')
    }
  if (d.reviewerSkill)
    check(live(l, d.reviewerSkill)?.kind === 'Qualification', 'Choose a reviewer qualification.')
  if (d.reviewer) check(active(l.c, d.reviewer), 'Choose an active reviewer.')
  if (d.automatic)
    check(
      !external(d) &&
        !d.practical.length &&
        d.prerequisites.some(
          (id) => live(l, id)?.kind === 'Course' || documentKind(live(l, id)?.kind ?? ''),
        ),
      'Automatic awards require completed training or reading, without external or practical verification.',
    )
}
