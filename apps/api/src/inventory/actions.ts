import { Temporal } from '@js-temporal/polyfill'
import {
  type Row,
  type Inventory,
  type Input,
  fieldsFor,
  options,
  resources,
  definitions,
  unitNames,
  inventory,
  parseUnits,
  convert,
  scale,
  unsafe,
  permits,
  inbound,
  movements,
  qty,
  resourceCommand,
} from '../../../../packages/shared/resources.js'
import { amount } from '../../../../packages/shared/ledger.js'
import { unrestricted } from '../../../../packages/shared/learning.js'
import { emptySpec } from '../../../../packages/shared/tasks.js'
import { perform } from '../tasks/actions.js'
import { create } from '../tasks/creation.js'
import { gate } from '../training/eligibility.js'
import { type Context, notify } from '../time/core.js'
import { denied } from '../partners.js'
import { check, blank, save, managers, state, validWork, reconcile } from './store.js'

function validate(b: Inventory, x: Input) {
  const { fields: d, kind: k } = x
  if (!permits(k, b.role)) throw denied()
  check(!b.rows.some((r) => r.id === x.id), 'Already recorded. Refresh before continuing.')
  const fields = fieldsFor(k)
  check(
    Object.keys(d).every((key) => fields.some((f) => f.key === key)),
    'Unexpected inventory field.',
  )
  for (const { key, required } of fields) {
    const a = d[key]
    check(!required || a, 'Enter ' + key + '.')
    if (!a) continue
    if (options[key]) check(options[key].includes(a), 'Invalid ' + key + '.')
    if (['acquired', 'needed', 'expiry', 'warranty', 'next'].includes(key)) {
      try {
        check(Temporal.PlainDate.from(a).toString() === a)
      } catch {
        check(false, 'Enter a calendar date.')
      }
    }
    if (['cost', 'carrying', 'replacement', 'estimate', 'amount'].includes(key)) amount(a)
    if (['start', 'end', 'due'].includes(key))
      check(/^\d{12,13}$/.test(a) && +a < 4102444800000, 'Enter date and time.')
    if (['code', 'name'].includes(key)) check(a.length <= 100, 'Use at most 100 characters.')
  }
  if (d.start) check(+d.start < +d.end && +d.end > b.now, 'Choose a valid window ending in the future.')
  if (d.due) check(+d.due > b.now, 'Return must be in the future.')
  if (d.person || d.supervisor)
    for (const p of [d.person, d.supervisor].filter(Boolean))
      check(
        b.people.some((a) => a.id === p && a.active),
        'Choose an active partner.',
      )
  if (d.training) check(b.training.some((t) => t.id === d.training))
  if (d.template) check(b.templates.some((t) => t.id === d.template))
  if (d.series) check(b.shifts.some((t) => t.series === d.series))
  if (d.proposal) check(b.proposals.some((t) => t.id === d.proposal))
  if (d.commitment) check(b.finance.some((t) => t.id === d.commitment && t.plan))
  if (d.workCategory) check(b.workCategories.some((t) => t.id === d.workCategory))
  if (k !== 'Resolve blockage') check(validWork(b, d), 'Choose active work.')
}
export async function record(c: Context, input: unknown, loaded?: Awaited<ReturnType<typeof state>>) {
  const x = resourceCommand.parse(input)
  const { b, l } = loaded ?? (await state(c))
  const { me, role, now } = b,
    admin = role !== 'PARTNER'
  const { fields: d, kind: k } = x
  validate(b, x)
  const v = inventory(b)
  const r = blank(k, me, now, x.purpose, x.resourceId, x.sourceId)
  r.data = d
  r.id = x.id
  const s = v.byId.get(x.sourceId ?? '')!
  if (x.sourceId) check(s)
  const root = v.byId.get(x.resourceId ?? '')!
  const source = (...kinds: string[]) =>
    check(s && kinds.includes(s.kind) && s.resourceId === r.resourceId, 'Check the original record.')
  const idOK = (kind: string, id: string) => v.of(kind).some((e) => e.id === id && v.active(e))
  const unitOK = (u: string) => unitNames.includes(u) || idOK('Unit', u)
  const asset = root?.kind === 'Equipment'
  const reg = resources.includes(k)
  const info = root ? v.info(root) : {}
  const h = root ? v.holder(root) : undefined
  const holders = () =>
    check(h && (admin || h.data.person === me), 'Only the custodian or management can do this.')
  const needAsset = () => check(asset, 'Choose individual equipment.')
  const needStock = () => check(root && !asset, 'Choose a quantity item.')
  const qtyOf = (q: string, p = info.precision, via = d.via) => {
    const alias =
      via && via !== info.unit
        ? v.history(root).find((e) => e.kind === 'Convert unit' && e.data.via === via)
        : null
    if (via && via !== info.unit) check(alias, 'No explicit conversion for this unit.')
    try {
      return convert(q, Number(p), alias ? parseUnits(alias.data.factor) : scale)
    } catch (e) {
      return check(false, (e as Error).message) as never
    }
  }
  const units = (n: bigint) => {
    check(n > 0n, 'Enter a positive quantity.')
    r.units = String(n)
  }
  const finance = b.finance.find((e) => e.id === d.finance)
  if (d.finance) {
    check(
      finance &&
        (k === 'Dispose' ? finance.sale || finance.eligible : finance.eligible) &&
        BigInt(finance.net) > 0n,
      'Choose an eligible posted transaction.',
    )
    r.financeId = d.finance
  }
  if (d.serviceId)
    check(
      v
        .of('Schedule service')
        .some(
          (e) =>
            e.id === d.serviceId &&
            (k === 'Allocate' || v.services(v.byId.get(e.resourceId!)!).includes(e)),
        ),
    )
  if (d.category) check(idOK('Category', d.category))
  for (const a of [d.place, d.to].filter(Boolean))
    check(idOK('Location', a), 'Choose an active location.')
  if (d.unit) check(unitOK(d.unit))
  if (d.task && d.shift)
    check(
      !b.tasks.some((t) => t.id === d.task && t.shift && t.shift !== d.shift),
      'The task belongs to another shift.',
    )
  if (x.resourceId)
    check(
      root &&
        (resources.includes(root.kind) ||
          (['Rename', 'Archive'].includes(k) && definitions.includes(root.kind))),
    )
  const requests = ['Submit request', 'Review request', 'Order', 'Cancel request', 'Receive delivery']
  const sourceKinds = [
    'Approve reservation',
    'Release reservation',
    'Use reservation',
    'Consume reserved',
    'Accept custody',
    'Withdraw offer',
    'Reverse movement',
    'Unlink',
    'Reconcile funding',
    'Respond',
    'Resolve issue',
    'Start service',
    'Finish service',
    'Cancel service',
    'Remove link',
    'End requirement',
    'Block task',
    'Resolve blockage',
    'Count reading',
    'Submit count',
    'Request recount',
    'Approve count',
    ...requests,
  ]
  check(!!x.sourceId === sourceKinds.includes(k), 'Choose the applicable original record.')
  if (reg || definitions.includes(k) || k === 'Begin count') check(!root)
  else if (k !== 'Purchase request' && !requests.includes(k)) check(root)
  if (root && !v.active(root))
    check(
      [
        'Dispose',
        'Unlink',
        'Reconcile funding',
        'Resolve issue',
        'Respond',
        'Resolve blockage',
        'End requirement',
        'Release reservation',
        'Cancel request',
      ].includes(k),
      'Resource is archived.',
    )
  const work = (f: Row['data'], person: string) => {
    if (f.shift) {
      const shift = b.shifts.find((t) => t.id === f.shift)!
      if (shift.claims[person]) f.slot = shift.claims[person]
      f.window = shift.start + '/' + shift.end
      if (f.start)
        check(+f.start < shift.end && +f.end > shift.start, 'Reservation must overlap its shift.')
    }
  }
  function eligible(f: Row['data'], start: number, end: number) {
    check(
      b.people.some((p) => p.active && p.id === f.person) && validWork(b, f),
      'Recheck partner and work.',
    )
    const links = v
      .history(root)
      .filter((e) => e.kind === 'Link training' && e.data.duty && !v.has(e, 'Remove link'))
    const verify = (user: string, ds: string[]) => {
      const required = links.filter((e) => ds.includes(e.data.duty)).map((e) => e.data.training)
      const result = gate(
        l,
        { id: root.id, start, end, access: { ...unrestricted(), whole: true, required }, seats: [] },
        user,
        1,
      )
      check(result.allowed, 'An active qualification is required for this duty and period.')
    }
    verify(f.person, ['Custody', f.duty])
    if (f.duty === 'Supervised training') {
      check(f.supervisor && f.supervisor !== f.person, 'Identify an independent supervisor.')
      verify(f.supervisor, ['Independent operation'])
    }
  }
  const checkWindow = (start: number, end: number, except?: string, transfer = false) => {
    check(
      !v.unavailable(root) && (!h || transfer) && !v.conflict(root, start, end, except),
      'Equipment is unavailable in this window.',
    )
  }
  const checkFree = (place: string, n: bigint) => {
    check(v.stockAt(root, place).available >= n, 'Insufficient available stock.')
  }
  const announcements = new Set<string>()
  const staff = () => managers(c).forEach((id) => announcements.add(id))
  function restrict() {
    if (asset) {
      d.serious = 'yes'
      staff()
      if (h) announcements.add(h.data.person)
    }
  }
  if (definitions.includes(k) || k === 'Rename') {
    const type = k === 'Rename' ? root.kind : k
    check(definitions.includes(type))
    if (d.parent) check(idOK(type, d.parent))
    check(
      !v.of(type).some((e) => e !== root && v.info(e).name.toLowerCase() === d.name.toLowerCase()) &&
        !(type === 'Unit' && unitNames.some((n) => n.toLowerCase() === d.name.toLowerCase())),
      'Name in use.',
    )
  } else if (k === 'Archive') {
    check(definitions.includes(root.kind))
    check(!b.rows.some((e) => e.data.parent === root.id && v.active(e)))
    check(
      !v.roots.some(
        (e) =>
          v.active(e) &&
          (v.info(e).category === root.id ||
            v.info(e).unit === root.id ||
            v.history(e).some((q) => q.data.via === root.id) ||
            v.place(e) === root.id ||
            v.stockAt(e, root.id).hand),
      ),
      'Move stock and update active resource references first.',
    )
    check(
      !v
        .of('Purchase request')
        .some(
          (e) =>
            !['Received', 'Cancelled', 'Declined'].includes(v.requestState(e)) &&
            [e.data.unit, e.data.place].includes(root.id),
        ),
    )
  } else if (reg || k === 'Edit record') {
    check(Object.keys(d).length)
    if (reg)
      check(
        !v.roots.some((e) => e.data.code.toLowerCase() === d.code.toLowerCase()),
        'Internal number already registered.',
      )
    const isAsset = k === 'Equipment' || asset
    check(
      !(
        isAsset
          ? ['sku', 'barcode', 'threshold', 'target', 'expiry']
          : [
              'manufacturer',
              'model',
              'serial',
              'warranty',
              'replacement',
              'carrying',
              'maintenance',
              'funding',
            ]
      ).some((key) => d[key]),
    )
    if (!isAsset)
      for (const q of [d.threshold, d.target].filter(Boolean)) qtyOf(q, d.precision ?? info.precision)
  } else if (k === 'Convert unit') {
    needStock()
    check(
      unitOK(d.via) &&
        d.via !== info.unit &&
        !v.history(root).some((e) => e.data.via === d.via && e.kind === k),
      'Use a new compatible unit.',
    )
    check(qtyOf(d.factor, '6', info.unit) > 0n)
  } else if (movements.includes(k) || ['Restrict stock', 'Release stock'].includes(k)) {
    needStock()
    if (k === 'Task usage') check(d.task, 'Select a task.')
    const n = qtyOf(d.quantity)
    units(n)
    const a = v.stockAt(root, d.place)
    if (k === 'Release stock') check(a.restricted >= n, 'Cannot release more than restricted.')
    else if (inbound.includes(k)) {
      if (k === 'Opening inventory')
        check(
          !v.history(root).some((e) => [e.origin, e.destination].includes(d.place)),
          'Opening inventory must be first at this location.',
        )
      r.destination = d.place
    } else {
      if (
        admin &&
        [
          'Spoilage',
          'Waste',
          'Supplier return',
          'Missing stock',
          'Damaged inventory',
          'Restrict stock',
        ].includes(k)
      )
        check(a.hand - a.reserved - a.restricted >= n, 'Release any holds before removal.')
      else checkFree(d.place, n)
      if (k !== 'Restrict stock') r.origin = d.place
      if (k === 'Transfer') {
        check(d.to !== d.place, 'Select another location.')
        r.destination = d.to
      }
    }
  } else if (k === 'Reverse movement') {
    source(...movements, 'Consume reserved', 'Approve count', 'Receive delivery')
    check(!v.has(s, k) && (s.origin || s.destination))
    r.units = s.units
    r.origin = s.destination
    r.destination = s.origin
    r.financeId = s.financeId
    if (r.origin) checkFree(r.origin, BigInt(r.units))
  } else if (k === 'Request reservation' || k === 'Approve reservation') {
    if (s) {
      source('Request reservation')
      check(v.pending(s) && !v.approved(s))
    }
    const f = s?.data ?? d
    f.person ??= me
    check(admin || f.person === me)
    if (!s) work(f, f.person)
    check(validWork(b, f))
    if (asset) {
      check(!f.via && (!f.quantity || f.quantity === '1') && (!f.place || f.place === v.place(root)))
      f.duty ??= 'Custody'
      eligible(f, +f.start, +f.end)
      checkWindow(+f.start, +f.end, s?.id)
      if (!s) units(scale)
    } else {
      check(f.place && f.quantity, 'Choose a location and quantity.')
      if (!s) units(qtyOf(f.quantity))
      checkFree(f.place, BigInt(s?.units ?? r.units))
    }
    if (!s) staff()
    else announcements.add(f.person)
  } else if (k === 'Release reservation' || k === 'Use reservation' || k === 'Consume reserved') {
    source('Request reservation')
    const f = s.data
    check(v.pending(s) && (me === f.person || (admin && k === 'Release reservation')))
    if (k === 'Release reservation') announcements.add(f.person)
    else {
      check(
        v.approved(s) && +f.start <= now && validWork(b, f),
        'Check approval, work and reservation window.',
      )
      if (k === 'Consume reserved') {
        needStock()
        units(qtyOf(d.quantity))
        check(
          !v.stockAt(root, f.place).expired && BigInt(r.units) <= v.remaining(s),
          'Check expiry and remaining reservation.',
        )
        r.origin = f.place
        Object.assign(
          d,
          { person: me },
          f.task ? { task: f.task } : {},
          f.shift ? { shift: f.shift } : {},
        )
      } else {
        needAsset()
        check(+d.due <= +f.end, 'Return by the reservation end.')
        Object.assign(d, f)
        eligible(d, now, +d.due)
        checkWindow(now, +d.due, s.id)
      }
    }
  } else if (
    ['Checkout', 'Offer assignment', 'Offer transfer', 'Accept custody', 'Withdraw offer'].includes(k)
  ) {
    needAsset()
    if (s) {
      source('Offer assignment', 'Offer transfer')
      check(!v.has(s, 'Accept custody', 'Withdraw offer'))
      if (k === 'Withdraw offer') check(admin || me === s.data.person || me === s.actorId)
      else {
        check(
          s.data.person === me && +s.data.due > now && s.data.previous === (h?.id ?? ''),
          'This custody offer is stale.',
        )
        Object.assign(d, s.data)
      }
    } else {
      if (k === 'Offer transfer') {
        holders()
        check(h?.data.person !== d.person)
        d.duty = h!.data.duty
      }
      if (k === 'Checkout') d.person = me
      work(d, d.person)
      d.previous = k === 'Offer transfer' ? h!.id : ''
    }
    if (k !== 'Withdraw offer') {
      eligible(d, now, +d.due)
      checkWindow(
        now,
        +d.due,
        undefined,
        k === 'Offer transfer' || (k === 'Accept custody' && s.kind === 'Offer transfer'),
      )
      announcements.add(d.person)
      if (h) announcements.add(h.data.person)
    }
  } else if (['Return', 'In use', 'Request return', 'Confirm loss'].includes(k)) {
    needAsset()
    holders()
    r.sourceId = h!.id
    d.person = h!.data.person
    if (k === 'In use') {
      check(!v.unavailable(root) && me === d.person)
      eligible(h!.data, now, now + 1)
    }
    if (k === 'Confirm loss') {
      d.restriction = 'Missing'
      restrict()
    }
    announcements.add(d.person)
  } else if (['Relocate', 'Inspect', 'Restrict asset', 'Return to service'].includes(k)) {
    needAsset()
    if (k === 'Relocate') check(!h, 'Record return or transfer first.')
    if (k === 'Restrict asset' || unsafe.includes(d.condition)) restrict()
    if (k === 'Return to service')
      check(
        !unsafe.includes(d.condition) &&
          !v.issues(root).some((e) => e.data.serious) &&
          !v.services(root).some((e) => v.has(e, 'Start service')),
        'Resolve serious issues and finish repairs before release.',
      )
  } else if (k === 'Report issue') {
    if (
      ['Damaged equipment', 'Missing equipment', 'Missing components', 'Safety concern'].includes(
        d.concern,
      )
    ) {
      restrict()
      if (d.concern === 'Missing equipment') d.restriction = 'Missing'
    }
    staff()
  } else if (['Resolve issue', 'Respond'].includes(k)) {
    source('Report issue')
    check(!v.has(s, 'Resolve issue'))
    announcements.add(s.actorId)
  } else if (k === 'Schedule service') {
    needAsset()
    check(
      !h && !v.conflict(root, +d.start, +d.end),
      'Resolve custody or conflicting reservations first.',
    )
    if (d.interval) check(d.basis && qtyOf(d.interval, '6') > 0n)
    if (d.basis && d.basis !== 'Calendar') check(d.interval, 'Enter the service interval.')
    eligible({ ...d, duty: 'Maintenance' }, +d.start, +d.end)
    if (d.workCategory) {
      check(!d.task, 'Select an existing task or create one.')
      const task = await create(c, {
        ...emptySpec(d.workCategory),
        title: (d.service + ' · ' + info.name).slice(0, 100),
        description: x.purpose,
      })
      d.task = task.id
    }
    announcements.add(d.person)
  } else if (['Start service', 'Finish service', 'Cancel service'].includes(k)) {
    source('Schedule service')
    check(v.services(root).includes(s))
    if (k === 'Start service') {
      check(
        !v.has(s, k) &&
          !h &&
          now < +s.data.end &&
          !v.conflict(root, now, +s.data.end, s.id) &&
          !v.services(root).some((e) => v.has(e, 'Start service')),
      )
      eligible({ ...s.data, duty: 'Maintenance' }, now, +s.data.end)
      restrict()
    }
    if (k === 'Finish service') {
      check(v.has(s, 'Start service'))
      restrict()
    }
    if (k === 'Cancel service') check(!v.has(s, 'Start service'))
    announcements.add(s.data.person)
  } else if (k === 'Record usage') {
    needAsset()
    check(admin || h?.data.person === me)
    check(!['Calendar', 'Elapsed days'].includes(d.basis))
    const previous = v.history(root).findLast((e) => e.kind === k && e.data.basis === d.basis)
    check(
      qtyOf(d.reading, '6') >= parseUnits(previous?.data.reading ?? '0'),
      'Use a cumulative meter reading.',
    )
  } else if (k === 'Link training') {
    needAsset()
    if (d.duty)
      check(
        b.training.some((t) => t.id === d.training && t.kind === 'Qualification'),
        'Choose a qualification for duty restrictions.',
      )
    check(
      !v
        .history(root)
        .some(
          (e) =>
            e.kind === k &&
            e.data.training === d.training &&
            e.data.duty === d.duty &&
            !v.has(e, 'Remove link'),
        ),
    )
  } else if (k === 'Remove link') {
    source('Link training')
    check(!v.has(s, k))
  } else if (k === 'Allocate') {
    const value = amount(d.amount)
    check(
      value > 0n && v.allocated(d.finance) + value <= BigInt(finance!.net),
      'Allocation exceeds eligible net funding.',
    )
    if (d.purposeOfCost === 'Maintenance')
      check(
        d.serviceId && v.byId.get(d.serviceId)?.resourceId === root.id,
        'Select the applicable service.',
      )
    if (d.receipt)
      check(
        v
          .history(root)
          .some(
            (e) => e.id === d.receipt && e.destination && (!e.financeId || e.financeId === d.finance),
          ),
      )
    r.cents = String(value)
    d.classification = finance!.debit
    d.netAtLink = finance!.net
  } else if (k === 'Unlink') {
    source('Allocate')
    check(!v.has(s, k))
    r.financeId = s.financeId
    r.cents = String(-BigInt(s.cents))
  } else if (k === 'Reconcile funding') {
    source('Review funding')
    check(!v.has(s, k))
    const f = b.finance.find((e) => e.id === s.financeId)!
    check(v.allocated(f.id) <= BigInt(f.net), 'Unlink excess funding and reallocate first.')
    d.netAtReview = f.net
    d.allocated = String(v.allocated(f.id))
  } else if (k === 'Purchase request') {
    if (root) {
      check(
        asset ? d.unit === 'Each' : d.unit === info.unit && d.place,
        'Use the base unit and delivery location.',
      )
    }
    units(qtyOf(d.quantity, root ? (asset ? '0' : info.precision) : d.unit === 'Each' ? '0' : '6'))
  } else if (requests.includes(k)) {
    check(s?.kind === 'Purchase request')
    if (k !== 'Receive delivery') source('Purchase request')
    const status = v.requestState(s)
    if (k === 'Submit request') {
      check(me === s.actorId && ['Draft', 'Needs clarification'].includes(status))
      staff()
    }
    if (k === 'Review request') {
      check(['Submitted', 'Deferred'].includes(status))
      announcements.add(s.actorId)
    }
    if (k === 'Order') check(status === 'Approved')
    if (k === 'Cancel request')
      check(
        (admin || (me === s.actorId && !['Ordered', 'Partially received'].includes(status))) &&
          !['Cancelled', 'Received', 'Declined'].includes(status) &&
          (status !== 'Draft' || me === s.actorId),
      )
    if (k === 'Receive delivery') {
      check(['Ordered', 'Partially received'].includes(status) && root && d.item === root.id)
      check(!s.resourceId || s.resourceId === root.id)
      check(!s.data.place || s.data.place === d.place)
      check((asset ? 'Each' : info.unit) === s.data.unit, 'Delivery unit mismatch.')
      units(qtyOf(d.quantity, asset ? '0' : info.precision))
      check(BigInt(r.units) <= v.remaining(s), 'Delivery exceeds pending quantity.')
      if (asset)
        check(
          !v.history(root).some((e) => e.kind === k) &&
            BigInt(r.units) === scale &&
            v.place(root) === d.place,
        )
      else r.destination = d.place
      announcements.add(s.actorId)
    }
  } else if (k === 'Requirement') {
    check(
      [d.task, d.shift, d.series, d.template, d.training, d.serviceId].filter(Boolean).length === 1,
      'Choose exactly one responsibility.',
    )
    check(asset || d.use !== 'Interchangeable')
    units(qtyOf(d.quantity, asset ? '0' : info.precision))
    if (asset && d.use !== 'Interchangeable')
      check(BigInt(r.units) === scale, 'Use interchangeable equipment for multiple assets.')
    check(
      !v.requirements.some(
        (e) =>
          e.resourceId === root.id &&
          ['task', 'shift', 'series', 'template', 'serviceId', 'training'].some(
            (a) => d[a] && e.data[a] === d[a],
          ),
      ),
      'Requirement already exists.',
    )
    staff()
  } else if (k === 'End requirement') {
    source('Requirement')
    check(!v.has(s, k))
  } else if (k === 'Block task') {
    source('Requirement')
    const t = b.tasks.find((t) => t.id === d.task)
    check(t && v.requirements.includes(s) && v.applies(s, t) && s.data.use !== 'Optional')
    const { missing, free } = v.needs(s, t.id, t.shift ?? undefined)
    check(missing > 0n, 'Requirement currently available.')
    check(
      !v.of(k).some((e) => e.resourceId === root.id && t.blocks.includes(e.data.block)),
      'This blockage is already open.',
    )
    d.shortage = qty(missing)
    d.available = qty(free)
    const text = info.name + ' · short ' + d.shortage + ' · ' + x.purpose + ' [resource ' + s.id + ']'
    await perform(c, {
      op: 'block',
      id: t.id,
      version: t.version,
      category: asset ? 'Equipment unavailable' : 'Missing materials',
      text,
      help: '',
    })
    d.block = (
      await c.tx.taskRecord.findFirstOrThrow({
        where: { taskId: t.id, kind: 'Block', text, state: 'Open' },
      })
    ).id
    staff()
  } else if (k === 'Resolve blockage') {
    source('Block task')
    const t = b.tasks.find((t) => t.id === s.data.task)
    check(t && t.blocks.includes(s.data.block))
    await perform(c, {
      op: 'answer',
      id: t.id,
      version: t.version,
      record: s.data.block,
      decision: 'Resolved',
      text: x.purpose,
    })
  } else if (k === 'Begin count') {
    const items = v.roots.filter(
      (e) =>
        v.active(e) &&
        (!d.category || v.info(e).category === d.category) &&
        (e.kind !== 'Equipment' || v.place(e) === d.place),
    )
    check(items.length, 'No matching items.')
    await save(c.tx, c.businessId, r)
    for (const a of items) {
      const line = blank('Count line', me, now, r.purpose, a.id, r.id)
      line.data = {
        place: d.place,
        opening: a.kind === 'Equipment' ? '1' : qty(v.stockAt(a, d.place).hand),
        cutoff: String(r.sequence),
      }
      await save(c.tx, c.businessId, line)
    }
    return r
  } else if (['Count reading', 'Submit count', 'Request recount', 'Approve count'].includes(k)) {
    source('Count line')
    check(!v.has(s, 'Approve count'))
    const last = v.last(s),
      p = s.data.place
    const stamp = v.cutoff(root, p)
    const balance = asset ? (v.place(root) === p ? scale : 0n) : v.stockAt(root, p).hand
    if (k === 'Count reading') {
      check(last?.kind !== 'Submit count')
      check(d.cutoff === stamp, 'A movement changed the balance. Refresh and recount.')
      const physical = qtyOf(d.quantity, asset ? '0' : info.precision)
      if (asset) check(physical <= scale)
      Object.assign(d, {
        place: p,
        cutoff: stamp,
        recorded: qty(balance),
        variance: qty(physical - balance),
        counter: me,
      })
    } else if (k === 'Request recount') {
      check(last)
      announcements.add(last.data.counter || last.actorId)
    } else {
      check(last?.kind === (k === 'Submit count' ? 'Count reading' : 'Submit count'))
      check(stamp === last.data.cutoff, 'Movement after reading. Request a recount.')
      Object.assign(d, last.data)
      if (k === 'Submit count') {
        check(me === d.counter)
        staff()
      } else {
        check(me !== d.counter, 'Another manager or owner must review the count.')
        const delta = qtyOf(d.quantity, asset ? '0' : info.precision) - balance
        if (asset && delta) {
          d.restriction = delta < 0 ? 'Missing' : 'Requires inspection'
          restrict()
        } else if (delta) {
          units(delta < 0 ? -delta : delta)
          if (delta < 0) {
            check(
              v.stockAt(root, p).hand + delta >=
                v.stockAt(root, p).restricted + v.stockAt(root, p).reserved,
              'Resolve reservations and restrictions first.',
            )
            r.origin = p
          } else r.destination = p
        }
      }
    }
  } else if (k === 'Retire' || k === 'Dispose') {
    check(
      (k === 'Retire'
        ? v.active(root)
        : !v.active(root) && !v.history(root).some((e) => e.kind === 'Dispose')) &&
        !h &&
        !v.reservations(root).length &&
        !v.services(root).length &&
        !v.stockAt(root).hand,
      'Resolve custody, services, reservations and stock before retirement.',
    )
    check(
      !v
        .of('Purchase request')
        .some(
          (e) =>
            e.resourceId === root.id &&
            v.remaining(e) &&
            !['Cancelled', 'Declined'].includes(v.requestState(e)),
        ),
      'Close purchase requests first.',
    )
  } else check(false, 'Unsupported action.')
  if (d.confirm) {
    check(d.confirm === info.code, 'Enter the exact internal number.')
    if (!['Return', 'Confirm loss'].includes(k))
      check(!unsafe.includes(d.condition), 'Report the concern before issue.')
    if (unsafe.includes(d.condition)) restrict()
  }
  if (
    r.origin &&
    v.stockAt(root, r.origin).available - BigInt(r.units) <= parseUnits(info.threshold ?? '0')
  )
    staff()
  if (asset && d.serious) for (const a of v.reservations(root)) announcements.add(a.data.person)
  if (
    asset &&
    ['Finish service', 'Record usage'].includes(k) &&
    inventory({ ...b, rows: [...b.rows, r] }).dueService(root).length
  )
    staff()
  await save(c.tx, c.businessId, r)
  if (announcements.size)
    await notify(
      c.tx,
      [...announcements],
      'inventory:' + r.id,
      'Inventory · ' + k + ' · ' + (info.code ?? d.name ?? 'Review requested'),
    )
  if (['Finish service', 'Cancel service', 'Retire'].includes(k)) await reconcile(c)
  return r
}
