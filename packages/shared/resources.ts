import { z } from 'zod'
export const scale = 1000000n
export const positiveQty = (n: bigint) => (n > 0n ? n : 0n)
export function parseUnits(s: string) {
  if (!/^\d{1,12}(\.\d{1,6})?$/.test(s)) throw Error('Enter a quantity with at most six decimal places.')
  const [a, b = ''] = s.split('.')
  return BigInt(a) * scale + BigInt(b.padEnd(6, '0'))
}
export function convert(s: string, precision: number, factor = scale) {
  const raw = parseUnits(s) * factor
  if (raw > 999999999999999999n * scale || raw % (scale * 10n ** BigInt(6 - precision)))
    throw Error('Quantity exceeds item precision or range.')
  return raw / scale
}
export function qty(n: bigint | string): string {
  const v = BigInt(n)
  if (v < 0n) return '-' + qty(-v)
  return (
    (v / scale).toString() +
    ('.' + String(v % scale).padStart(6, '0')).replace(/0+$/, '').replace(/\.$/, '')
  )
}
export const unitNames = [
  'Each',
  'Box',
  'Package',
  'Case',
  'Foot',
  'Yard',
  'Meter',
  'Pound',
  'Ounce',
  'Kilogram',
  'Gallon',
  'Liter',
]
export const resources = ['Equipment', 'Material', 'Product']
export const definitions = ['Category', 'Location', 'Unit']
export const unsafe = ['Damaged', 'Requires inspection', 'Unserviceable']
export const concerns = [
  'Damaged equipment',
  'Missing equipment',
  'Missing components',
  'Incorrect quantities',
  'Inventory discrepancy',
  'Expired material',
  'Unavailable resource',
  'Maintenance concern',
  'Safety concern',
  'Incorrect assignment',
]
export const duties = [
  'Custody',
  'Transportation',
  'Maintenance',
  'Independent operation',
  'Supervised training',
]
export const options: Record<string, string[]> = {
  condition: ['New', 'Excellent', 'Good', 'Fair', ...unsafe],
  ownership: ['Business owned', 'Leased', 'Rented', 'Personally provided', 'Borrowed', 'Other'],
  acquisition: [
    'Awaiting reconciliation',
    'Existing',
    'Purchase',
    'Contribution',
    'Loan or lease',
    'Personal',
  ],
  duty: duties,
  concern: concerns,
  disposition: ['Disposal', 'Resale', 'Donation', 'Supplier return', 'Permanent loss', 'Archive'],
  service: [
    'Preventive maintenance',
    'Inspection',
    'Cleaning',
    'Repair',
    'Replacement parts',
    'Warranty service',
    'Condition evaluation',
  ],
  basis: ['Calendar', 'Elapsed days', 'Usage', 'Mileage', 'Operating hours', 'Service cycles'],
  use: ['Required', 'Interchangeable', 'Consumable', 'Replacement part', 'Optional'],
  verdict: ['Needs clarification', 'Approved', 'Declined', 'Deferred'],
  purposeOfCost: ['Acquisition', 'Maintenance', 'Delivery'],
  precision: ['0', '1', '2', '3', '4', '5', '6'],
  restriction: ['Awaiting repair', 'Quarantined', 'Missing', 'Requires inspection'],
}
const description = 'name code category place acquisition description? vendor? acquired? cost? notes?'
const stock = description + ' unit precision sku? barcode? threshold? target? batch? expiry?'
const work = 'task? shift? training? serviceId?'
const move = 'place quantity via? finance? ' + work
export const inbound = ['Opening inventory', 'Additional stock', 'Purchase receipt', 'Customer return']
export const outbound = [
  'Consumption',
  'Task usage',
  'Customer fulfillment',
  'Supplier return',
  'Damaged inventory',
  'Waste',
  'Spoilage',
  'Missing stock',
]
export const movements = [...inbound, ...outbound, 'Transfer']
export const schema: Record<string, string> = {
  Category: 'name parent?',
  Location: 'name parent? privateLocation?',
  Unit: 'name',
  Rename: 'name',
  Archive: '',
  Equipment:
    description +
    ' ownership condition manufacturer? model? serial? funding? warranty? replacement? carrying? maintenance?',
  Material: stock,
  Product: stock,
  'Edit record':
    'name? category? description? vendor? notes? manufacturer? model? serial? warranty? replacement? carrying? maintenance? threshold? target? expiry? funding? cost? acquired? sku? barcode?',
  'Convert unit': 'via factor',
  Relocate: 'place',
  Inspect: 'condition',
  'Restrict asset': 'restriction',
  'Return to service': 'condition',
  Checkout: 'confirm condition due duty supervisor? ' + work,
  Return: 'confirm condition place',
  'Offer assignment': 'person due duty supervisor? ' + work,
  'Offer transfer': 'person due duty supervisor?',
  'Accept custody': 'confirm condition',
  'Withdraw offer': '',
  'In use': '',
  'Request return': '',
  'Confirm loss': 'confirm',
  'Request reservation': 'start end person? place? quantity? via? duty? supervisor? ' + work,
  'Approve reservation': '',
  'Release reservation': '',
  'Use reservation': 'confirm condition due',
  'Consume reserved': 'quantity via?',
  ...Object.fromEntries(movements.map((k) => [k, move + (k === 'Transfer' ? ' to' : '')])),
  'Restrict stock': 'place quantity via?',
  'Release stock': 'place quantity via?',
  'Reverse movement': '',
  Allocate: 'finance amount purposeOfCost serviceId? receipt?',
  Unlink: '',
  'Reconcile funding': '',
  'Purchase request':
    'name quantity unit estimate? needed? vendor? task? shift? proposal? place? explanation?',
  'Submit request': '',
  'Review request': 'verdict',
  Order: 'commitment?',
  'Cancel request': '',
  'Receive delivery': 'item place quantity finance?',
  'Report issue': 'concern assistance? ' + work,
  Respond: '',
  'Resolve issue': '',
  'Schedule service':
    'service start end person provider? estimate? parts? basis? interval? task? workCategory?',
  'Start service': '',
  'Finish service': 'condition next?',
  'Cancel service': '',
  'Record usage': 'basis reading',
  'Link training': 'training duty?',
  'Remove link': '',
  Requirement: 'use quantity place? task? shift? training? template? series? serviceId?',
  'End requirement': '',
  'Block task': 'task',
  'Resolve blockage': '',
  'Begin count': 'place category?',
  'Count reading': 'quantity cutoff',
  'Submit count': '',
  'Request recount': '',
  'Approve count': '',
  Retire: '',
  Dispose: 'disposition finance?',
}
export function fieldsFor(k: string) {
  return schema[k]
    .split(' ')
    .filter(Boolean)
    .map((s) => ({ key: s.replace('?', ''), required: !s.endsWith('?') }))
}
export const resourceCommand = z.strictObject({
  id: z.uuid(),
  kind: z.string().refine((k) => Object.hasOwn(schema, k)),
  resourceId: z.uuid().optional(),
  sourceId: z.uuid().optional(),
  purpose: z.string().trim().min(1).max(500),
  fields: z.record(z.string().regex(/^[A-Za-z]+$/), z.string().trim().min(1).max(500)),
})
export type Input = z.infer<typeof resourceCommand>
export type Row = {
  id: string
  sequence: number
  actorId: string
  kind: string
  at: number
  purpose: string
  resourceId: string | null
  sourceId: string | null
  financeId: string | null
  origin: string | null
  destination: string | null
  units: string
  cents: string
  data: Record<string, string>
}
export type Ref = { id: string; name: string }
export type Funding = Ref & {
  kind: string
  net: string
  debit: string
  credit: string
  eligible: boolean
  sale: boolean
  plan: boolean
}
export type Inventory = {
  rows: Row[]
  now: number
  today: string
  me: string
  role: string
  people: (Ref & { active: boolean })[]
  finance: Funding[]
  proposals: Ref[]
  training: (Ref & { kind: string })[]
  workCategories: Ref[]
  templates: Ref[]
  tasks: (Ref & {
    template: string | null
    shift: string | null
    state: string
    version: number
    blocks: string[]
  })[]
  shifts: (Ref & {
    series: string | null
    start: number
    end: number
    state: string
    claims: Record<string, string>
  })[]
}
export function permits(k: string, role: string) {
  if (
    [
      'Request reservation',
      'Release reservation',
      'Checkout',
      'Return',
      'Accept custody',
      'Offer transfer',
      'Withdraw offer',
      'In use',
      'Use reservation',
      'Consume reserved',
      'Consumption',
      'Task usage',
      'Purchase request',
      'Submit request',
      'Cancel request',
      'Report issue',
      'Record usage',
      'Block task',
    ].includes(k)
  )
    return true
  if (
    [
      'Category',
      'Location',
      'Unit',
      'Rename',
      'Archive',
      'Retire',
      'Dispose',
      'Allocate',
      'Unlink',
      'Reconcile funding',
      'Confirm loss',
    ].includes(k)
  )
    return role === 'OWNER'
  return role !== 'PARTNER'
}
export const sumUnits = (r: Row[]) => r.reduce((s, e) => s + BigInt(e.units), 0n)
export const overlap = (a: number, b: number, c: number, d: number) => a < d && c < b
export const custodyKinds = ['Checkout', 'Accept custody', 'Use reservation']
export const activeWork = (s: string) =>
  !['Cancelled', 'Canceled', 'Completed', 'Complete', 'Closed', 'Draft', 'Archived'].includes(s)
export function inventory(b: Inventory) {
  const { rows, now } = b
  const byId = new Map(rows.map((e) => [e.id, e]))
  const steps = (x: Row) => rows.filter((e) => e.sourceId === x.id)
  const history = (x: Row) => rows.filter((e) => e.resourceId === x.id)
  const last = (x: Row) => steps(x).at(-1)
  const has = (x: Row, ...k: string[]) => steps(x).some((e) => k.includes(e.kind))
  const of = (k: string) => rows.filter((e) => e.kind === k)
  const roots = rows.filter((e) => resources.includes(e.kind))
  const active = (x: Row) => !history(x).some((e) => ['Retire', 'Archive', 'Dispose'].includes(e.kind))
  const info = (x: Row) =>
    history(x).reduce((s, e) => (['Edit record', 'Rename'].includes(e.kind) ? { ...s, ...e.data } : s), {
      ...x.data,
    })
  const name = (id: string | null) => {
    const x = byId.get(id ?? '')
    return x ? info(x).name || x.kind + ' #' + x.sequence : (id ?? '')
  }
  const condition = (x: Row) =>
    history(x).findLast((e) => e.data.condition)?.data.condition ?? x.data.condition
  const place = (x: Row) =>
    history(x).findLast((e) => ['Relocate', 'Return'].includes(e.kind))?.data.place ?? x.data.place
  const holder = (x: Row) => {
    const h = history(x).findLast((e) => [...custodyKinds, 'Return', 'Confirm loss'].includes(e.kind))
    return h && custodyKinds.includes(h.kind) ? h : undefined
  }
  const remaining = (e: Row) =>
    BigInt(e.units) -
    sumUnits(
      steps(e).filter(
        (r) => ['Consume reserved', 'Receive delivery'].includes(r.kind) && !has(r, 'Reverse movement'),
      ),
    )
  const pending = (e: Row) =>
    !has(e, 'Release reservation', 'Use reservation') && +e.data.end > now && remaining(e) > 0n
  const approved = (e: Row) => pending(e) && has(e, 'Approve reservation')
  const reservations = (x: Row) =>
    history(x).filter((e) => e.kind === 'Request reservation' && approved(e))
  const services = (x: Row) =>
    history(x).filter(
      (e) => e.kind === 'Schedule service' && !has(e, 'Finish service', 'Cancel service'),
    )
  const issues = (x: Row) =>
    history(x).filter((e) => e.kind === 'Report issue' && !has(e, 'Resolve issue'))
  const restrictions = (x: Row) =>
    history(x).findLast(
      (e) =>
        ['Restrict asset', 'Return to service', 'Confirm loss', 'Start service'].includes(e.kind) ||
        unsafe.includes(e.data.condition) ||
        e.data.serious === 'yes',
    )
  const unavailable = (x: Row) => {
    const r = restrictions(x)
    if (!active(x)) return history(x).some((e) => e.kind === 'Dispose') ? 'Disposed' : 'Retired'
    if (services(x).some((e) => has(e, 'Start service'))) return 'Under maintenance'
    if (r && r.kind !== 'Return to service') return r.data.restriction || 'Quarantined'
    if ((!r && unsafe.includes(x.data.condition)) || unsafe.includes(condition(x)))
      return 'Requires inspection'
    return ''
  }
  const conflict = (x: Row, start: number, end: number, except?: string) =>
    [...reservations(x), ...services(x)].some(
      (e) => e.id !== except && overlap(start, end, +e.data.start, +e.data.end),
    )
  const availability = (x: Row) => {
    const h = holder(x)
    if (unavailable(x)) return unavailable(x)
    if (h)
      return +h.data.due < now || has(h, 'Request return')
        ? 'Awaiting return'
        : has(h, 'In use')
          ? 'In use'
          : h.kind === 'Accept custody'
            ? 'Assigned'
            : 'Checked out'
    if (services(x).some((e) => +e.data.start <= now && now < +e.data.end)) return 'Under maintenance'
    return conflict(x, now, now + 1) ? 'Reserved' : 'Available'
  }
  const requestState = (x: Row) => {
    const e = last(x)
    if (!e) return 'Draft'
    return (
      e.data.verdict ||
      (
        {
          'Submit request': 'Submitted',
          Order: 'Ordered',
          'Receive delivery':
            remaining(x) === BigInt(x.units)
              ? 'Ordered'
              : remaining(x)
                ? 'Partially received'
                : 'Received',
          'Cancel request': 'Cancelled',
        } as Record<string, string>
      )[e.kind]
    )
  }
  const stockAt = (x: Row, loc?: string) => {
    const h = history(x)
    const match = (p: string | null) => !!p && (!loc || loc === p)
    const hand =
      sumUnits(h.filter((e) => match(e.destination))) - sumUnits(h.filter((e) => match(e.origin)))
    const reserved = reservations(x)
      .filter((e) => match(e.data.place))
      .reduce((n, e) => n + remaining(e), 0n)
    const restricted =
      sumUnits(h.filter((e) => e.kind === 'Restrict stock' && match(e.data.place))) -
      sumUnits(h.filter((e) => e.kind === 'Release stock' && match(e.data.place)))
    const incoming = of('Purchase request')
      .filter(
        (e) =>
          e.resourceId === x.id &&
          match(e.data.place) &&
          ['Ordered', 'Partially received'].includes(requestState(e)),
      )
      .reduce((n, e) => n + remaining(e), 0n)
    const expired = !!info(x).expiry && info(x).expiry < b.today
    const available = expired ? 0n : hand - restricted - reserved
    return { hand, reserved, restricted, available, incoming, expired }
  }
  const allocated = (id: string) =>
    rows.filter((e) => e.financeId === id).reduce((n, e) => n + BigInt(e.cents), 0n)
  const requirements = of('Requirement').filter((e) => !has(e, 'End requirement'))
  const needs = (e: Row, task?: string, shift?: string) => {
    const x = byId.get(e.resourceId!)!,
      d = e.data
    const s = b.shifts.find((t) => t.id === (shift || d.shift))
    const start = s?.start ?? now,
      end = s?.end ?? now + 1
    const matches = (r: Row) =>
      !!(
        ((task || d.task) && r.data.task === (task || d.task)) ||
        ((shift || d.shift) && r.data.shift === (shift || d.shift)) ||
        (d.serviceId && r.data.serviceId === d.serviceId) ||
        (d.training && r.data.training === d.training)
      )
    const own = (a: Row) =>
      reservations(a).filter(
        (r) =>
          matches(r) &&
          +r.data.start <= start &&
          +r.data.end >= end &&
          (!d.place || r.data.place === d.place),
      )
    const pool =
      d.use === 'Interchangeable'
        ? roots.filter((a) => a.kind === 'Equipment' && info(a).category === info(x).category)
        : [x]
    const free = pool.reduce((n, a) => {
      if (!active(a)) return n
      if (a.kind === 'Equipment') {
        const h = holder(a)
        return (
          n +
          (!unavailable(a) &&
          (!d.place || place(a) === d.place) &&
          (h ? matches(h) : own(a).length || !conflict(a, start, end))
            ? scale
            : 0n)
        )
      }
      const v = stockAt(a, d.place)
      return n + (v.expired ? 0n : v.available + own(a).reduce((m, r) => m + remaining(r), 0n))
    }, 0n)
    const missing = positiveQty(BigInt(e.units) - free)
    return { free, missing, afterDelivery: positiveQty(missing - stockAt(x, d.place).incoming) }
  }
  const applies = (e: Row, t: Inventory['tasks'][number]) =>
    e.data.task === t.id ||
    !!(e.data.serviceId && byId.get(e.data.serviceId)?.data.task === t.id) ||
    e.data.template === t.template ||
    e.data.shift === t.shift ||
    !!(e.data.series && b.shifts.some((s) => s.id === t.shift && s.series === e.data.series))
  const appliesShift = (e: Row, s: Inventory['shifts'][number]) =>
    e.data.shift === s.id ||
    e.data.series === s.series ||
    b.tasks.some((t) => t.shift === s.id && activeWork(t.state) && applies(e, t))
  const cutoff = (x: Row, p: string) =>
    String(
      history(x).findLast((e) =>
        x.kind === 'Equipment'
          ? [
              'Return',
              'Relocate',
              'Checkout',
              'Accept custody',
              'Use reservation',
              'Confirm loss',
            ].includes(e.kind)
          : [e.origin, e.destination].includes(p),
      )?.sequence ?? 0,
    )
  const dueService = (x: Row) => {
    const past = history(x).filter((e) => e.kind === 'Finish service')
    const due: string[] = []
    for (const e of past) {
      const plan = byId.get(e.sourceId!)!.data
      if (
        past.some(
          (next) =>
            next.sequence > e.sequence && byId.get(next.sourceId!)?.data.service === plan.service,
        )
      )
        continue
      if (e.data.next && e.data.next <= b.today) due.push(plan.service)
      else if (
        plan.basis === 'Elapsed days' &&
        BigInt(now - e.at) * scale >= parseUnits(plan.interval) * 86400000n
      )
        due.push(plan.service)
      else if (plan.interval && plan.basis !== 'Calendar' && plan.basis !== 'Elapsed days') {
        const reading = (cut: number) =>
          parseUnits(
            history(x).findLast(
              (t) => t.kind === 'Record usage' && t.data.basis === plan.basis && t.sequence < cut,
            )?.data.reading ?? '0',
          )
        if (reading(Infinity) - reading(e.sequence) >= parseUnits(plan.interval)) due.push(plan.service)
      }
    }
    return due
  }
  const locations = of('Location').filter(active)
  return {
    cutoff,
    dueService,
    byId,
    steps,
    history,
    last,
    has,
    of,
    roots,
    active,
    info,
    name,
    place,
    condition,
    holder,
    remaining,
    pending,
    approved,
    reservations,
    services,
    issues,
    unavailable,
    conflict,
    availability,
    requestState,
    stockAt,
    allocated,
    requirements,
    needs,
    applies,
    appliesShift,
    locations,
  }
}
