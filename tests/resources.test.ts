import { it, expect } from 'vitest'
import {
  type Inventory,
  inventory,
  qty,
  parseUnits,
  scale,
  type Row,
} from '../packages/shared/resources.js'
import { record } from '../apps/api/src/inventory/actions.js'
import { type state } from '../apps/api/src/inventory/store.js'
import type { Context } from '../apps/api/src/time/core.js'

// Exercise production validation and projection with an in-memory append sink.
// The API tests separately exercise the transaction, database and identity guard.
it('replays 10,000 seeded inventory sequences against independent integer balances', async () => {
  let seed = 0x7a010026,
    serial = 0
  const random = (n: number) => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed % n
  }
  const id = () => '10300000-0000-4000-9000-' + String(++serial).padStart(12, '0')
  const me = id(),
    finance = id()
  const fake = {
    resourceEvent: { create: async () => ({ sequence: serial }) },
    auditEvent: { create: async () => ({}) },
    timeNotice: { createMany: async () => ({}) },
  }
  const c = { tx: fake, businessId: id(), people: [] } as unknown as Context
  for (let trial = 0; trial < 10000; trial++) {
    const rows: Row[] = []
    const b = {
      rows,
      me,
      shifts: [],
      tasks: [],
      role: 'OWNER',
      now: 1800000000000,
      today: '2026-12-26',
      people: [{ id: me, active: true }],
      finance: [{ id: finance, eligible: true, net: '100000' }],
    } as unknown as Inventory
    const loaded = { b } as Awaited<ReturnType<typeof state>>
    const add = async (
      kind: string,
      fields: Row['data'],
      resourceId?: string,
      sourceId?: string,
      key = id(),
    ) => {
      const e = await record(
        c,
        { id: key, kind, fields, resourceId, sourceId, purpose: 'Check' },
        loaded,
      )
      rows.push(e)
      return e
    }
    try {
      const a = (await add('Location', { name: 'A' })).id,
        z = (await add('Location', { name: 'B' })).id
      const category = (await add('Category', { name: 'Stock' })).id
      const x = await add('Material', {
        name: 'Ink',
        code: 'A',
        category,
        place: a,
        precision: '6',
        unit: 'Liter',
        acquisition: 'Existing',
      })
      const initial = BigInt(50000000 + random(50000000)),
        move = BigInt(1 + random(20000000)),
        hold = BigInt(1 + random(10000000)),
        use = BigInt(1 + random(Number(hold))),
        blocked = BigInt(1 + random(1000000))
      await add('Opening inventory', { place: a, quantity: qty(initial) }, x.id)
      const original = JSON.stringify(rows)
      await add('Transfer', { place: a, to: z, quantity: qty(move) }, x.id)
      const holdId = (
        await add(
          'Request reservation',
          { start: String(b.now - 1), end: String(b.now + 60000), quantity: qty(hold), place: a },
          x.id,
        )
      ).id
      await add('Approve reservation', {}, x.id, holdId)
      await add('Restrict stock', { place: a, quantity: qty(blocked) }, x.id)
      const consume = await add('Consume reserved', { quantity: qty(use) }, x.id, holdId)
      const price = String(1 + random(999))
      await add('Allocate', { finance, amount: price, purposeOfCost: 'Acquisition' }, x.id)
      for (const op of [
        () => add('Consumption', { quantity: '1', place: z }, x.id, undefined, consume.id),
        () => add('Consumption', { quantity: qty(move + 1n), place: z }, x.id),
        () => add('Allocate', { finance, amount: '1000', purposeOfCost: 'Acquisition' }, x.id),
      ]) {
        let refused = false
        try {
          await op()
        } catch (e) {
          refused =
            (e as { status?: number }).status === 409 ||
            /Already recorded|Insufficient available|eligible net/.test((e as Error).message)
        }
        if (!refused) throw Error('expected refusal')
      }
      const v = inventory(b),
        total = v.stockAt(x),
        at = v.stockAt(x, a)
      if (
        v.stockAt(x, z).hand !== move ||
        at.hand !== initial - move - use ||
        total.hand !== initial - use ||
        at.reserved !== hold - use ||
        at.available !== initial - move - hold - blocked ||
        at.available < 0n ||
        total.restricted !== blocked ||
        v.allocated(finance) !== BigInt(price) * 100n ||
        parseUnits(qty(use)) !== use ||
        JSON.stringify(rows.slice(0, 5)) !== original
      )
        throw Error('reconciliation')
    } catch (error) {
      throw Error('7A seed 0x7a010026 trial ' + trial + ' state ' + seed + ' ' + String(error))
    }
  }
  expect(serial).toBeGreaterThan(100000)
  expect(scale).toBe(1000000n)
}, 90000)
