import { randomUUID } from 'node:crypto'
import {
  type Row,
  type Inventory,
  activeWork,
  inventory,
} from '../../../../packages/shared/resources.js'
import { indexBook } from '../../../../packages/shared/ledger.js'
import { readBook } from '../ledger/routes.js'
import { type Context, notify } from '../time/core.js'
import { type Tx, audit, Problem } from '../security.js'
import { library, visible } from '../training/library.js'

export function check(
  ok: unknown,
  message = 'Record changed or unavailable. Refresh and check the details.',
): asserts ok {
  if (!ok) throw new Problem(409, message)
}
export async function state(c: Context) {
  const { tx, businessId, me } = c
  const l = await library(c)
  const book = await readBook(tx, businessId, l.zone)
  const ix = indexBook(book.rows)
  const rows: Row[] = (
    await tx.resourceEvent.findMany({ where: { businessId }, orderBy: { sequence: 'asc' } })
  ).map(({ businessId, ...e }) => ({
    ...e,
    at: +e.at,
    units: String(e.units),
    cents: String(e.cents),
    data: e.data as Row['data'],
  }))
  const shifts = await tx.shift.findMany({
    where: { creator: { businessId }, state: { not: 'Draft' } },
    select: {
      id: true,
      title: true,
      start: true,
      end: true,
      state: true,
      seriesId: true,
      assignments: {
        where: { state: 'Claimed' },
        select: { id: true, member: { select: { userId: true } } },
      },
    },
  })
  const tasks = await tx.task.findMany({
    where: { businessId, state: { not: 'Draft' } },
    select: {
      id: true,
      title: true,
      state: true,
      version: true,
      templateId: true,
      shiftId: true,
      taskTaskRecord: { where: { kind: 'Block', state: 'Open' }, select: { id: true } },
    },
  })
  const b: Inventory = {
    rows,
    now: +c.now,
    today: book.today,
    me: me.id,
    role: me.role,
    people: c.people.map((p) => ({ id: p.id, name: p.name, active: p.status === 'ACTIVE' })),
    proposals: book.proposals.map((p) => ({ id: p.id, name: p.title })),
    finance: book.rows.flatMap((e) => {
      const eligible =
        e.kind !== 'Reverse' &&
        ['Expenses', 'Equipment', 'Emergency spending', 'Growth spending'].includes(e.debit ?? '')
      const sale = e.kind !== 'Reverse' && e.credit === 'Revenue'
      const plan = e.kind === 'Plan' && ['Approved', 'Partially settled'].includes(ix.status(e).state)
      if (!(eligible || sale || plan)) return []
      return [
        {
          id: e.id,
          name: '#' + e.sequence + ' · ' + e.day + ' · ' + e.description,
          kind: e.kind,
          debit: e.debit ?? '',
          credit: e.credit ?? '',
          eligible,
          sale,
          plan, // Repaying debt or a partner changes the liability, never the purchase price.
          net: ix.reversed(e)
            ? '0'
            : String(
                eligible
                  ? BigInt(e.cents) -
                      ix
                        .children(e)
                        .filter((t) => t.kind === 'Supplier refund' && !ix.reversed(t))
                        .reduce((total, t) => total + BigInt(t.cents), 0n)
                  : ix.status(e).remaining,
              ),
        },
      ]
    }),
    training: l.items.flatMap((i) =>
      !i.archived && i.current && visible(l, i.current) && !i.current.data.restricted
        ? [{ id: i.id, name: i.current.data.title, kind: i.kind }]
        : [],
    ),
    workCategories: await tx.workCategory.findMany({
      where: { archived: false },
      select: { id: true, name: true },
    }),
    templates:
      me.role === 'PARTNER'
        ? []
        : (await tx.taskTemplate.findMany({ where: { businessId } })).map((t) => ({
            id: t.id,
            name: (t.data as { spec?: { title: string } }).spec?.title || t.kind,
          })),
    shifts: shifts.map((s) => ({
      id: s.id,
      name: s.title,
      series: s.seriesId,
      start: +s.start,
      end: +s.end,
      state: s.state,
      claims: Object.fromEntries(s.assignments.map((a) => [a.member.userId, a.id])),
    })),
    tasks: tasks.map((t) => ({
      id: t.id,
      name: t.title,
      state: t.state,
      version: t.version,
      template: t.templateId,
      shift: t.shiftId,
      blocks: t.taskTaskRecord.map((r) => r.id),
    })),
  }
  return { b, l }
}
export function publicState(b: Inventory) {
  const v = inventory(b)
  const drafts = new Set(
    v
      .of('Purchase request')
      .filter((x) => x.actorId !== b.me && v.requestState(x) === 'Draft')
      .map((x) => x.id),
  )
  return {
    ...b,
    rows: b.rows
      .filter(
        (e) =>
          !drafts.has(e.id) &&
          !(e.kind === 'Requirement' && e.data.shift && !b.shifts.some((s) => s.id === e.data.shift)),
      )
      .map((e) => {
        const data = { ...e.data }
        if (b.role === 'PARTNER') {
          for (const k of ['serial', 'privateLocation', 'notes', 'vendor', 'provider', 'funding'])
            delete data[k]
        }
        return { ...e, data }
      }),
  }
}
export const managers = (c: Context) =>
  c.people.filter((p) => p.status === 'ACTIVE' && p.role !== 'PARTNER').map((p) => p.id)
export function blank(
  kind: string,
  actorId: string,
  at: number,
  purpose: string,
  resourceId?: string | null,
  sourceId?: string | null,
): Row {
  return {
    kind,
    id: randomUUID(),
    actorId,
    at,
    sequence: 0,
    resourceId: resourceId ?? null,
    sourceId: sourceId ?? null,
    financeId: null,
    origin: null,
    destination: null,
    purpose,
    data: {},
    cents: '0',
    units: '0',
  }
}
export async function save(tx: Tx, businessId: string, r: Row) {
  const { sequence, ...fields } = r
  const e = await tx.resourceEvent.create({
    data: { ...fields, businessId, at: new Date(r.at), units: BigInt(r.units), cents: BigInt(r.cents) },
  })
  r.sequence = e.sequence
  await audit(
    tx,
    businessId,
    r.actorId,
    'RESOURCE_' + r.kind.toUpperCase().replaceAll(' ', '_'),
    'ResourceEvent',
    r.id,
    { sequence: r.sequence, resource: r.resourceId, source: r.sourceId },
  )
}
export function validWork(b: Inventory, d: Row['data']) {
  const s = b.shifts.find((s) => s.id === d.shift)
  return (
    (!d.shift ||
      (!!s &&
        s.state === 'Published' &&
        (!d.slot || s.claims[d.person] === d.slot) &&
        (!d.window || d.window === s.start + '/' + s.end))) &&
    (!d.task || b.tasks.some((t) => t.id === d.task && activeWork(t.state))) &&
    (!d.serviceId ||
      !b.rows.some(
        (e) => e.sourceId === d.serviceId && ['Finish service', 'Cancel service'].includes(e.kind),
      ))
  )
}
export async function reconcile(c: Context, departed?: string) {
  const { tx, businessId } = c
  if (
    !(await tx.resourceEvent.findFirst({
      where: {
        businessId,
        kind: {
          in: ['Request reservation', 'Accept custody', 'Use reservation', 'Checkout', 'Requirement'],
        },
      },
    }))
  )
    return
  const { b } = await state(c)
  const v = inventory(b)
  for (const e of v.of('Request reservation')) {
    if (
      !v.pending(e) ||
      (validWork(b, e.data) && b.people.some((p) => p.id === e.data.person && p.active))
    )
      continue
    const end = blank(
      'Release reservation',
      c.me.id,
      b.now,
      'Linked work, assignment or membership changed. Review before rebooking.',
      e.resourceId,
      e.id,
    )
    await save(tx, businessId, end)
    await notify(
      tx,
      [...managers(c), e.data.person],
      'inventory:' + end.id,
      'Inventory reservation released following a change to work or eligibility.',
    )
  }
  if (departed)
    for (const x of v.of('Equipment')) {
      const h = v.holder(x)
      if (h?.data.person === departed) {
        const e = blank(
          'Request return',
          c.me.id,
          b.now,
          'Membership ended with custody still outstanding.',
          x.id,
          h.id,
        )
        await save(tx, businessId, e)
        await notify(
          tx,
          managers(c),
          'inventory:' + e.id,
          'Inventory · outstanding equipment return for ' + x.data.code + '. Coordinate recovery.',
        )
      }
    }
  for (const s of b.shifts.filter((s) => s.state === 'Published' && s.end > b.now)) {
    for (const e of v.requirements.filter((e) => e.data.use !== 'Optional' && v.appliesShift(e, s))) {
      if (v.needs(e, undefined, s.id).missing)
        await notify(
          tx,
          managers(c),
          'resource:' + s.id + ':' + e.id + ':' + s.start,
          'Inventory · scheduled shortage for ' + s.name + '. Review resource requirements.',
        )
    }
  }
}
export async function fundingChanged(
  tx: Tx,
  businessId: string,
  actor: string,
  id: string,
  parent: string,
  kind: string,
) {
  if (!['Supplier refund', 'Reverse', 'Customer refund'].includes(kind)) return
  const original = await tx.financeEvent.findUniqueOrThrow({ where: { id: parent } })
  const funding = ['Supplier refund', 'Customer refund'].includes(original.kind)
    ? original.sourceId!
    : parent
  const links = await tx.resourceEvent.findMany({
    where: { businessId, financeId: funding, kind: { notIn: ['Unlink', 'Review funding'] } },
  })
  for (const link of links) {
    if (await tx.resourceEvent.findFirst({ where: { sourceId: link.id, kind: 'Unlink' } })) continue
    const r = blank(
      'Review funding',
      actor,
      Date.now(),
      kind + ' on linked posting. Verify physical receipt and net funding.',
      link.resourceId,
      link.id,
    )
    r.financeId = funding
    r.data.change = id
    await save(tx, businessId, r)
    const staff = await tx.membership.findMany({
      where: { businessId, role: { not: 'PARTNER' }, user: { status: 'ACTIVE' } },
    })
    await notify(
      tx,
      staff.map((s) => s.userId),
      'inventory:' + r.id,
      'Inventory · linked posting changed. Review purchase allocations.',
    )
  }
}

// Copy the declared needs only. A new occurrence never acquires a hold or custodian.
export async function copyRequirements(c: Context, from: string, series: string | null, to: string) {
  const rows = await c.tx.resourceEvent.findMany({
    where: {
      businessId: c.businessId,
      kind: 'Requirement',
      steps: { none: { kind: 'End requirement' } },
    },
  })
  for (const row of rows) {
    const d = row.data as Row['data']
    if (d.shift !== from && (!series || d.series !== series)) continue
    const next = blank(
      'Requirement',
      c.me.id,
      +c.now,
      'Copied with scheduled responsibility',
      row.resourceId,
      row.id,
    )
    next.units = String(row.units)
    next.data = { ...d, shift: to }
    delete next.data.series
    await save(c.tx, c.businessId, next)
  }
}
