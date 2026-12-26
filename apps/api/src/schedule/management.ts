import { restore, selection } from '../training/restore.js'
import { shiftSlot } from '../training/eligibility.js'
import { readSchedule } from './store.js'
import { attach, template, retime, type Duty } from '../tasks/creation.js'
import { emptySpec } from '../../../../packages/shared/tasks.js'
import { z } from 'zod'
import {
  definition,
  recurrence,
  generate,
  move,
  settings,
  validate,
  type Definition,
  type Rule,
} from '../../../../packages/shared/schedule.js'
import { zoned } from '../../../../packages/shared/time.js'
import type { Context } from '../time/core.js'
import {
  audience,
  check,
  inform,
  invalidate,
  person,
  record,
  right,
  shape,
  validatedFields,
  zoneOf,
} from './store.js'

const key = { id: z.uuid(), version: z.int().positive() }
export const management = z.discriminatedUnion('op', [
  z.strictObject({
    op: z.enum(['create', 'template']),
    data: definition,
    publish: z.boolean(),
    rule: recurrence.optional(),
    duties: z
      .array(
        z.strictObject({
          title: z.string().trim().min(1).max(120),
          required: z.boolean(),
          every: z.boolean(),
          library: z.uuid().optional(),
        }),
      )
      .max(8)
      .optional(),
  }),
  z.strictObject({
    op: z.literal('edit'),
    ...key,
    data: definition,
    scope: z.enum(['One', 'Following', 'Series']),
  }),
  z.strictObject({
    op: z.enum(['publish', 'cancel', 'reopen']),
    ...key,
    restoration: selection.optional(),
  }),
  z.strictObject({ op: z.literal('invite'), ...key, user: z.uuid() }),
  z.strictObject({ op: z.literal('generate'), id: z.uuid(), cursor: z.int(), publish: z.boolean() }),
  z.strictObject({
    op: z.literal('copy'),
    items: z.array(z.strictObject(key)).min(1).max(60),
    days: z.int().min(1).max(3660),
    publish: z.boolean(),
  }),
  z.strictObject({ op: z.literal('policy'), data: settings, version: z.int().nonnegative() }),
])
type Input = z.infer<typeof management>
function valid(c: Context, d: Definition) {
  const error = validate(d)
  check(!error, error)
  check(d.start > +c.now, 'Use a future start time.')
  check(!d.deadline || d.deadline > +c.now, 'Use a future claim deadline.')
}
async function announce(c: Context, count: number, title: string, id: string) {
  await inform(
    c,
    await audience(c, 'news'),
    'schedule/new/' + id,
    count > 1 ? count + ' new shifts · Browse Available Shifts' : title + ' · New shift published',
  )
}
export async function create(
  c: Context,
  data: Definition,
  publish: boolean,
  seriesId?: string,
  ordinal?: number,
  priorityId?: string,
) {
  valid(c, data)
  const s = await c.tx.shift.create({
    data: {
      ...(await validatedFields(c, data)),
      creatorId: c.me.memberId,
      seriesId,
      ordinal,
      priorityId,
      state: publish ? 'Published' : 'Draft',
      publishedAt: publish ? c.now : null,
    },
  })
  await record(c, 'SHIFT_CREATED', s.id, s)
  if (publish) await record(c, 'SHIFT_PUBLISHED', s.id, { priorityId })
  return s
}
async function seriesBatch(
  c: Context,
  anchor: Definition,
  rule: Rule,
  publish: boolean,
  zone: string,
  id?: string,
  cursor = 0,
  duties: Duty[] = [],
) {
  const batch = generate(anchor, rule, zone, cursor)
  const future = batch.shifts.filter((o) => o.data.start > +c.now)
  check(future.length, 'No future dates remain in this window. Check the start, end and weekdays.')
  const series = id
    ? await c.tx.shiftSeries.update({ where: { id }, data: { cursor: batch.cursor } })
    : await c.tx.shiftSeries.create({ data: { anchor, zone, rule, cursor: batch.cursor } })
  if (!id && duties.length) {
    const plan = await template(c, 'Shift series', emptySpec(anchor.categories[0]), null, series.id)
    await c.tx.taskTemplate.update({ where: { id: plan.id }, data: { data: { duties } } })
  } else if (id) {
    const plan = await c.tx.taskTemplate.findFirst({ where: { seriesId: id, kind: 'Shift series' } })
    if (plan) duties = (plan.data as { duties: Duty[] }).duties
  }
  for (const o of future) {
    const shift = await create(c, o.data, publish, series.id, o.ordinal)
    await attach(c, shift, o.data.categories[0], duties)
  }
  const event = await record(
    c,
    'SERIES_GENERATED',
    series.id,
    { series, skipped: batch.skipped },
    { count: future.length },
  )
  if (publish) await announce(c, future.length, anchor.title, event)
}
export async function manage(c: Context, x: Input) {
  const { tx, me, now, businessId } = c
  right(me.role !== 'PARTNER')
  const zone = await zoneOf(c)
  switch (x.op) {
    case 'policy': {
      const before = await tx.schedulePolicy.findUnique({ where: { businessId } })
      check((before?.version ?? 0) === x.version)
      await tx.schedulePolicy.upsert({
        where: { businessId },
        create: { businessId, settings: x.data },
        update: { settings: x.data, version: { increment: 1 } },
      })
      await record(c, 'SCHEDULING_POLICY_CHANGED', businessId, { before, after: x.data })
      return
    }
    case 'template': {
      check(!validate(x.data), validate(x.data))
      await validatedFields(c, x.data)
      const t = await tx.shiftTemplate.create({ data: { creatorId: me.memberId, data: x.data } })
      await record(c, 'SHIFT_TEMPLATE_CREATED', t.id, t)
      return
    }
    case 'create': {
      valid(c, x.data)
      if (x.rule) {
        check(
          x.rule.frequency !== 'Selected weekdays' ||
            x.rule.days.includes(zoned(x.data.start, zone).dayOfWeek),
          'Include the starting weekday.',
        )
        return seriesBatch(c, x.data, x.rule, x.publish, zone, undefined, 0, x.duties)
      }
      const s = await create(c, x.data, x.publish)
      await attach(c, s, x.data.categories[0], x.duties ?? [])
      if (x.publish) await announce(c, 1, s.title, s.id)
      return
    }
    case 'generate': {
      const r = await tx.shiftSeries.findFirst({
        where: { id: x.id, cursor: x.cursor, shifts: { some: { creator: { businessId } } } },
      })
      check(r)
      return seriesBatch(c, r.anchor as Definition, r.rule as Rule, x.publish, r.zone, r.id, r.cursor)
    }
    case 'copy': {
      const rows = await tx.shift.findMany({
        where: { OR: x.items, creator: { businessId }, state: { not: 'Cancelled' } },
      })
      check(rows.length === x.items.length)
      let first = ''
      for (const row of rows) {
        const s = await create(c, move(shape(row), x.days, zone), x.publish)
        first ||= s.id
        await (await import('../inventory/store.js')).copyRequirements(c, row.id, row.seriesId, s.id)
        await record(c, 'SHIFT_DUPLICATED', s.id, { source: row.id })
      }
      if (x.publish) await announce(c, rows.length, rows[0].title, first)
      return
    }
  }
  const s = await tx.shift.findFirst({
    where: { id: x.id, version: x.version, creator: { businessId } },
    include: { assignments: { where: { state: 'Claimed' }, include: { member: true } } },
  })
  check(s)
  check(+s.end > +now, 'Historical shifts are locked.')
  const partners = s.assignments.map((a) => a.member.userId)
  if (x.op === 'invite') {
    const p = person(c, x.user)
    check(
      (!s.priorityId || s.priorityId === p.memberId || s.start <= now) &&
        s.state === 'Published' &&
        partners.length < s.capacity &&
        !partners.includes(x.user) &&
        (!s.deadline || s.deadline > now),
      'Choose an open position and an unassigned partner.',
    )
    if (shape(s).access)
      await shiftSlot(
        c,
        (await readSchedule(c, true)).shifts.find((v) => v.id === s.id)!,
        p.id,
      )
    const event = await record(c, 'SHIFT_INVITATION', s.id, { user: p.id })
    return inform(
      c,
      [p.id],
      event,
      s.title +
        ' · Invitation for ' +
        s.start.toLocaleString('en-US', { timeZone: zone }) +
        ' · Claim in Available Shifts if interested.',
    )
  }
  if (x.op === 'cancel') {
    check(s.state !== 'Cancelled')
    await invalidate(
      c,
      s.assignments.map((a) => a.id),
    )
    await tx.shiftAssignment.updateMany({
      where: { shiftId: s.id, state: 'Claimed' },
      data: { state: 'Cancelled', closedAt: now, version: { increment: 1 } },
    })
    await tx.shift.update({
      where: { id: s.id },
      data: { state: 'Cancelled', priorityId: null, version: { increment: 1 } },
    })
    const event = await record(c, 'SHIFT_CANCELLED', s.id, { before: s })
    return inform(
      c,
      [
        ...partners,
        ...(s.priorityId ? c.people.filter((p) => p.memberId === s.priorityId).map((p) => p.id) : []),
      ],
      event,
      s.title + ' · Shift cancelled. Keep any recorded work.',
    )
  }
  if (x.op === 'publish' || x.op === 'reopen') {
    check(s.state === (x.op === 'publish' ? 'Draft' : 'Cancelled'))
    valid(c, shape(s))
    await validatedFields(c, shape(s))
    await tx.shift.update({
      where: { id: s.id },
      data: { state: 'Published', publishedAt: now, version: { increment: 1 } },
    })
    if (x.op === 'reopen') await restore(c, s.id, x.restoration)
    const event = await record(c, 'SHIFT_PUBLISHED', s.id, { before: s.state })
    return announce(c, 1, s.title, event)
  }
  if (x.op !== 'edit') return
  check(s.state !== 'Cancelled' && s.start > now)
  const batch = x.scope !== 'One'
  check(!batch || s.seriesId)
  const rows = batch
    ? await tx.shift.findMany({
        where: {
          seriesId: s.seriesId,
          state: { not: 'Cancelled' },
          start: { gt: now },
          ...(x.scope === 'Following' ? { ordinal: { gte: s.ordinal! } } : {}),
        },
        include: {
          assignments: {
            where: { state: 'Claimed' },
            include: { member: true },
            orderBy: { slot: 'asc' },
          },
        },
      })
    : [s]
  const delta = (t: Date) =>
    zoned(+s.start, zone).toPlainDate().until(zoned(+t, zone).toPlainDate()).days
  const affected = new Set<string>()
  for (const row of rows) {
    if (row.priorityId) affected.add(c.people.find((p) => p.memberId === row.priorityId)!.id)
    const d = move(x.data, delta(row.start), zone)
    valid(c, d)
    check(
      row.assignments.length <= d.capacity,
      'Release occupied positions by agreement before reducing capacity.',
    )
    check(
      !row.assignments.length || (+row.start === d.start && +row.end === d.end),
      'A claimed time cannot be moved. Arrange voluntary releases or cancel and republish.',
    )
    await invalidate(
      c,
      row.assignments.map((a) => a.id),
    )
    for (const [i, a] of row.assignments.sort((a, b) => a.slot - b.slot).entries()) {
      affected.add(a.member.userId)
      if (shape(row).access || d.access) {
        check(a.slot <= d.capacity, 'Release occupied positions before changing capacity.')
        continue
      }
      if (a.slot !== i + 1)
        await tx.shiftAssignment.update({
          where: { id: a.id },
          data: { slot: i + 1, version: { increment: 1 } },
        })
    }
    const after = await tx.shift.update({
      where: { id: row.id },
      data: { ...(await validatedFields(c, d)), version: { increment: 1 } },
    })
    await retime(c, row, after.end)
    await record(
      c,
      'SHIFT_CHANGED',
      row.id,
      { before: row, after },
      { oldCapacity: row.capacity, capacity: d.capacity },
    )
  }
  if (batch) {
    const r = await tx.shiftSeries.findUniqueOrThrow({ where: { id: s.seriesId! } })
    const anchor = move(x.data, delta(new Date((r.anchor as Definition).start)), r.zone)
    const rule = r.rule as Rule
    check(
      rule.frequency !== 'Selected weekdays' ||
        rule.days.includes(zoned(anchor.start, r.zone).dayOfWeek),
      'Keep the series anchor on a selected weekday.',
    )
    const updated = await tx.shiftSeries.update({ where: { id: r.id }, data: { anchor } })
    await record(c, 'SERIES_MODIFIED', r.id, { before: r, after: updated, scope: x.scope })
  }
  await inform(
    c,
    [...affected],
    'schedule/edit/' + s.id + '/' + s.version,
    x.data.title + ' · Check your updated shift details.',
  )
}
