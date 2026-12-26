import type { Tx } from '../security.js'
import { roster } from '../fixtures.js'
import { team, policy, type Context } from '../time/core.js'
import { emptySpec } from '../../../../packages/shared/tasks.js'
import { inventory } from '../../../../packages/shared/resources.js'
import { create } from '../tasks/creation.js'
import { type seedLedger } from '../ledger/fixtures.js'
import { record } from './actions.js'
import { reconcile, state } from './store.js'

// Disposable Summit Studio only. Deliberately keep the refund unresolved.
export async function seedResources(tx: Tx, now: Date, post: Awaited<ReturnType<typeof seedLedger>>) {
  const { businessId } = await tx.businessSettings.findFirstOrThrow()
  const people = await team(tx, businessId)
  const c: Context = {
    tx,
    people,
    me: people.find((p) => p.role === 'OWNER')!,
    businessId,
    now,
    hours: await policy(tx, businessId),
  }
  const user = (n: number) => roster[n].id
  const account = 'Operating',
    purpose = 'Summit Studio equipment',
    evidence = 'Fictional supplier record'
  const funding = { account, purpose, evidence }
  const lot = await post('Asset purchase', 'Three studio computers', { ...funding, amount: '3000' })
  const press = await post('Asset purchase', 'Proof press', { ...funding, amount: '1200' })
  const repair = await post('Expense', 'Drive belt service', {
    ...funding,
    category: 'Maintenance',
    amount: '65',
  })
  let loaded = await state(c),
    sequence = 0
  const workCategory = loaded.b.workCategories[0].id
  const workshop = await create(c, { ...emptySpec(workCategory), title: 'Prepare a run of 50 prints' })
  loaded = await state(c)
  async function add(
    kind: string,
    fields: Record<string, string> = {},
    resourceId?: string,
    sourceId?: string,
    n = 0,
    why = 'Studio setup',
  ) {
    const me = people.find((p) => p.id === user(n))!
    const b = { ...loaded.b, me: me.id, role: me.role }
    const entry = await record(
      { ...c, me },
      {
        kind,
        fields,
        resourceId,
        sourceId,
        purpose: why,
        id: '87100000-0000-4000-8000-' + String(++sequence).padStart(12, '0'),
      },
      { b, l: loaded.l },
    )
    loaded.b.rows.push(entry)
    return entry.id
  }
  const place = await add('Location', { name: 'Print workshop' })
  const office = await add('Location', { name: 'Remote office', privateLocation: 'Private demo alias' })
  const shelf = await add('Location', { name: 'Supply shelf', parent: place })
  const category = await add('Category', { name: 'Studio resources' })
  const supplies = await add('Category', { name: 'Supplies', parent: category })
  const asset = (name: string, code: string, cost = '1000', ownership = 'Business owned', p = place) =>
    add('Equipment', {
      name,
      code,
      place: p,
      category,
      ownership,
      condition: 'Good',
      cost,
      acquisition: ownership === 'Business owned' ? 'Purchase' : 'Personal',
      serial: 'DEMO-' + code,
    })
  const approve = async (name: string, quantity: string, x?: string) => {
    const a = await add(
      'Purchase request',
      { name, quantity, unit: 'Each', place },
      x,
      undefined,
      3,
      'Prepare studio orders',
    )
    await add('Submit request', {}, x, a, 3)
    await add('Review request', { verdict: 'Approved' }, x, a, 1, 'Confirmed need')
    await add('Order', {}, x, a, 1, 'Supplier accepted order')
    return a
  }
  const duty = 'Custody',
    condition = 'Good',
    due = String(+now + 86400000 * 60)
  const assign = async (x: string, n: number, confirm: string) => {
    const offer = await add(
      'Offer assignment',
      { person: user(n), due, duty },
      x,
      undefined,
      1,
      'Remote production work',
    )
    await add('Accept custody', { confirm, condition }, x, offer, n, 'Verified identity and condition')
  }
  const order = await approve('Studio computer', '1')
  for (let n = 1; n <= 3; n++) {
    const confirm = 'PC-0' + n,
      x = await asset('Studio computer ' + n, confirm)
    if (n === 1)
      await add('Receive delivery', { place, item: x, quantity: '1', finance: lot.id }, x, order)
    await add('Allocate', { finance: lot.id, amount: '1000', purposeOfCost: 'Acquisition' }, x)
    if (n === 1) {
      await assign(x, 3, confirm)
      await add('Return', { confirm, place, condition }, x, undefined, 3, 'Remote project finished')
    }
    if (n === 2) {
      await add('Relocate', { place: office }, x)
      await assign(x, 4, confirm)
    }
    if (n === 3) {
      // Reconstruct custody while the now-former member still had access.
      const former = people.find((p) => p.id === user(8))!,
        p = loaded.b.people.find((p) => p.id === former.id)!
      former.status = 'ACTIVE'
      p.active = true
      await assign(x, 8, confirm)
      former.status = 'FORMER'
      p.active = false
      await reconcile(c, former.id)
    }
  }
  const stock = (name: string, code: string, threshold = '5', kind = 'Material') =>
    add(kind, {
      name,
      code,
      category: supplies,
      place,
      acquisition: 'Existing',
      precision: '0',
      unit: 'Each',
      threshold,
    })
  const paper = await stock('Cotton paper', 'MAT-01')
  await add('Opening inventory', { place, quantity: '30' }, paper)
  const req = await add('Requirement', { use: 'Consumable', quantity: '50', task: workshop.id }, paper)
  const blocked = await add('Block task', { task: workshop.id }, paper, req, 1, 'Waiting for 20 sheets')
  await add('Additional stock', { place, quantity: '20' }, paper, undefined, 1, 'Delivery received')
  loaded = await state(c)
  await add('Resolve blockage', {}, paper, blocked, 1, 'All 50 sheets available')
  const belt = await stock('Drive belt', 'PART-1')
  await add('Opening inventory', { place: shelf, quantity: '2' }, belt)
  const tool = await asset('Proof press', 'PR-01', '1200')
  await add('Allocate', { finance: press.id, amount: '1200', purposeOfCost: 'Acquisition' }, tool)
  const issue = await add(
    'Report issue',
    { concern: 'Damaged equipment' },
    tool,
    undefined,
    3,
    'Drive belt split',
  )
  const service = {
    service: 'Repair',
    person: user(1),
    start: String(+now - 3600000),
    end: String(+now + 86400000),
    workCategory,
  }
  const job = await add('Schedule service', { ...service, parts: 'Drive belt' }, tool)
  loaded = await state(c)
  await add('Start service', {}, tool, job)
  loaded = await state(c)
  await add(
    'Task usage',
    { place: shelf, quantity: '1', task: inventory(loaded.b).byId.get(job)!.data.task, serviceId: job },
    belt,
    undefined,
    1,
    'Installed replacement belt',
  )
  await add(
    'Allocate',
    { finance: repair.id, amount: '65', purposeOfCost: 'Maintenance', serviceId: job },
    tool,
  )
  await add('Finish service', { condition }, tool, job, 1, 'Belt fitted and working')
  await add('Resolve issue', {}, tool, issue, 1, 'Guard checked')
  await add('Return to service', { condition }, tool, undefined, 1, 'Inspection passed')
  await post('Supplier refund', 'Price adjustment on press', { amount: '200' }, press)
  const cutter = await asset('Shared cutter', 'CT-1', '150')
  const service2 = await add('Schedule service', { ...service, service: 'Inspection' }, cutter)
  loaded = await state(c)
  await add('Start service', {}, cutter, service2)
  const drill = await asset('Cordless drill', 'DR-1', '90')
  await add('Inspect', { condition: 'Damaged' }, drill, undefined, 1, 'Casing cracked')
  await add('Report issue', { concern: 'Safety concern' }, drill, undefined, 4, 'Replace cracked casing')
  await asset('Personal camera', 'CAM-4', '850', 'Personally provided', office)
  const old = await asset('Old workbench', 'WB-2', '80')
  await add('Retire', {}, old, undefined, 0, 'No longer serviceable')
  const boxes = await stock('Flat mailers', 'PK-1', '20')
  const delivery = await approve('Flat mailers', '60', boxes)
  await add('Receive delivery', { place, item: boxes, quantity: '10' }, boxes, delivery)
  const tags = await stock('Shipping labels', 'PK-2')
  await add('Requirement', { quantity: '50', task: workshop.id, use: 'Required' }, tags)
  const prints = await stock('Summit print', 'ART-1', '10', 'Product')
  await add('Opening inventory', { place, quantity: '100' }, prints)
  const batch = await add('Begin count', { place, category: supplies })
  loaded = await state(c)
  const line = loaded.b.rows.find((e) => e.sourceId === batch && e.resourceId === prints)!.id
  await add(
    'Count reading',
    { quantity: '94', cutoff: inventory(loaded.b).cutoff(inventory(loaded.b).byId.get(prints)!, place) },
    prints,
    line,
    1,
    'Six fewer than recorded',
  )
  await add('Submit count', {}, prints, line, 1, 'Review discrepancy')
  const hold = await add(
    'Request reservation',
    { place, quantity: '30', start: service.start, end: service.end },
    prints,
    undefined,
    3,
    'Pending exhibition',
  )
  await add('Approve reservation', {}, prints, hold, 1)
  await add('Restrict stock', { place, quantity: '10' }, prints, undefined, 1, 'Inspect ink finish')
}
