import { randomUUID } from 'node:crypto'
import { it, expect, describe, beforeAll } from 'vitest'
import type { FastifyInstance } from 'fastify'
import { db, settings } from '../apps/api/src/config.js'
import { digest, token } from '../apps/api/src/security.js'
import { inventory, type Inventory, type Row, scale as u } from '../packages/shared/resources.js'
import { type Book, indexBook } from '../packages/shared/ledger.js'
import { statement } from '../packages/shared/statement.js'

export function inventoryTests(app: () => FastifyInstance) {
  describe('Physical resources', () => {
    type User = { id: string; cookie: string }
    let owner: User,
      manager: User,
      partner: User,
      place: string,
      other: string,
      category: string,
      stock: string,
      asset: string
    const now = Date.now(),
      due = String(now + 7200000),
      window = { start: String(now - 60000), end: String(now + 86400000) }
    const condition = 'Good',
      confirm = 'PC-01',
      duty = 'Custody',
      purpose = 'Inventory test',
      account = 'Operating'
    const session = async (role: 'OWNER' | 'MANAGER' | 'PARTNER') => {
      const { id } = await db.user.findFirstOrThrow({
        where: { status: 'ACTIVE', membership: { role } },
      })
      const raw = token()
      await db.session.create({
        data: { userId: id, digest: digest(raw), expiresAt: new Date(Date.now() + 360000) },
      })
      return { id, cookie: 'revty_test_session=' + raw }
    }
    const call = (user: User, payload?: object, path = 'inventory') =>
      app().inject({
        url: '/api/' + path,
        method: payload ? 'POST' : 'GET',
        headers: {
          origin: settings.APP_ORIGIN,
          cookie: user.cookie,
          'x-revty': '1',
          'x-revty-viewer': user.id,
        },
        payload,
      })
    const book = async (user = owner): Promise<Inventory> => {
      const res = await call(user)
      expect(res.statusCode, res.body.slice(0, 100)).toBe(200)
      return res.json()
    }
    const view = async () => inventory(await book())
    const make = (kind: string, fields: Row['data'] = {}, resourceId?: string, sourceId?: string) => ({
      kind,
      fields,
      resourceId,
      sourceId,
      purpose,
      id: randomUUID(),
    })
    const send = async (
      user: User,
      kind: string,
      fields: Row['data'] = {},
      resourceId?: string,
      sourceId?: string,
      expected = 200,
    ) => {
      const command = make(kind, fields, resourceId, sourceId)
      const r = await call(user, command)
      expect(r.statusCode, kind + ' ' + r.body.slice(0, 120)).toBe(expected)
      return command.id
    }
    const ledger = async (): Promise<Book> => (await call(owner, undefined, 'ledger')).json()
    const post = async (kind: string, fields: Row['data'], sourceId?: string) => {
      const b = await ledger(),
        request = randomUUID()
      const r = await call(
        owner,
        {
          entry: {
            request,
            kind,
            fields,
            description: 'Resource ' + kind,
            day: b.today,
            sourceId,
            version: sourceId
              ? indexBook(b.rows).status(b.rows.find((e) => e.id === sourceId)!).version
              : undefined,
          },
        },
        'ledger',
      )
      expect(r.statusCode, r.body.slice(0, 180)).toBe(200)
      return request
    }
    const equipment = (code: string) => ({
      name: 'Computer',
      code,
      category,
      place,
      condition,
      ownership: 'Business owned',
      acquisition: 'Purchase',
      serial: 'Sensitive sample serial',
    })
    const material = (code: string) => ({
      name: 'Paper',
      code,
      category,
      place,
      precision: '2',
      unit: 'Each',
      acquisition: 'Existing',
    })
    beforeAll(async () => {
      owner = await session('OWNER')
      manager = await session('MANAGER')
      partner = await session('PARTNER')
      place = await send(owner, 'Location', {
        name: 'Studio',
        privateLocation: 'Private sample address',
      })
      other = await send(owner, 'Location', { name: 'Shelf', parent: place })
      category = await send(owner, 'Category', { name: 'Printing' })
      stock = await send(manager, 'Material', material('RES-1'))
      asset = await send(owner, 'Equipment', equipment(confirm))
    })
    it('scopes serials, locations and write access and preserves unique numbers', async () => {
      expect(JSON.stringify(await book(partner))).not.toMatch(
        /Private sample address|Sensitive sample serial/,
      )
      expect(JSON.stringify(await book())).toContain('Sensitive sample serial')
      await send(manager, 'Equipment', equipment('pc-01'), undefined, undefined, 409)
      await send(partner, 'Location', { name: 'Test' }, undefined, undefined, 403)
      await send(partner, 'Inspect', { condition }, asset, undefined, 403)
      await send(manager, 'Retire', {}, asset, undefined, 403)
      await send(owner, 'Inspect', { condition, available: 'yes' }, asset, undefined, 409)
    })
    it('serializes exclusive checkout and transfers only on acceptance without creating time', async () => {
      const n = await db.workSession.count()
      const check = () => call(partner, make('Checkout', { confirm, duty, due, condition }, asset))
      expect((await Promise.all([check(), check()])).map((r) => r.statusCode).sort()).toEqual([200, 409])
      const offer = await send(partner, 'Offer transfer', { person: manager.id, due, duty }, asset)
      expect((await view()).holder((await view()).byId.get(asset)!)?.data.person).toBe(partner.id)
      await send(manager, 'Accept custody', { confirm, condition }, asset, offer)
      await send(partner, 'Return', { confirm, place, condition }, asset, undefined, 409)
      await send(manager, 'Return', { confirm, place, condition: 'Damaged' }, asset)
      expect((await check()).statusCode).toBe(409)
      await send(manager, 'Return to service', { condition }, asset)
      expect(await db.workSession.count()).toBe(n)
    })
    it('guards independent qualification restrictions while ordinary custody remains available', async () => {
      const b = await book()
      const skill = b.training.find((t) => t.kind === 'Qualification')!
      expect(skill).toBeDefined()
      const link = await send(
        manager,
        'Link training',
        { training: skill.id, duty: 'Independent operation' },
        asset,
      )
      const person = [partner, manager, owner]
      let rejected = 0
      for (const user of person) {
        const r = await call(
          user,
          make('Checkout', { confirm, due, condition, duty: 'Independent operation' }, asset),
        )
        if (r.statusCode === 409) {
          rejected++
          break
        }
        expect(r.statusCode).toBe(200)
        await send(user, 'Return', { confirm, place, condition }, asset)
      }
      expect(rejected).toBe(1)
      await send(manager, 'Remove link', {}, asset, link)
    })
    it('excludes overlapping approvals including overnight, revalidates at physical issue', async () => {
      const a = await send(partner, 'Request reservation', window, asset)
      const b = await send(manager, 'Request reservation', window, asset)
      await send(manager, 'Approve reservation', {}, asset, a)
      await send(manager, 'Approve reservation', {}, asset, b, 409)
      await send(partner, 'Checkout', { confirm, due, condition, duty }, asset, undefined, 409)
      const issue = await send(partner, 'Report issue', { concern: 'Safety concern' }, asset)
      await send(partner, 'Use reservation', { confirm, due, condition }, asset, a, 409)
      await send(manager, 'Resolve issue', {}, asset, issue)
      await send(manager, 'Return to service', { condition }, asset)
      await send(partner, 'Use reservation', { confirm, due, condition }, asset, a)
      await send(partner, 'Return', { confirm, place, condition }, asset)
      await send(manager, 'Release reservation', {}, asset, b)
    })
    it('preserves both sides of transfers, exact conversions, restrictions and reversals', async () => {
      await send(manager, 'Opening inventory', { place, quantity: '100' }, stock)
      await send(manager, 'Opening inventory', { place: other, quantity: '50' }, stock)
      const move = await send(manager, 'Transfer', { place, to: other, quantity: '30' }, stock)
      const v = await view(),
        x = v.byId.get(stock)!
      expect([v.stockAt(x, place).hand, v.stockAt(x, other).hand, v.stockAt(x).hand]).toEqual([
        70n * u,
        80n * u,
        150n * u,
      ])
      await send(owner, 'Archive', {}, other, undefined, 409)
      await send(manager, 'Reverse movement', {}, stock, move)
      await send(manager, 'Reverse movement', {}, stock, move, 409)
      await send(manager, 'Convert unit', { via: 'Box', factor: '10' }, stock)
      await send(manager, 'Consumption', { place, quantity: '0.001' }, stock, undefined, 409)
      await send(manager, 'Consumption', { place, quantity: '0.1', via: 'Pound' }, stock, undefined, 409)
      const adjustment = await send(
        manager,
        'Additional stock',
        { place, quantity: '0.25', via: 'Box' },
        stock,
      )
      expect((await view()).stockAt(x, place).hand).toBe(102500000n)
      await send(manager, 'Reverse movement', {}, stock, adjustment)
    })
    it('consumes reserved quantities exactly once and never overdraws available stock', async () => {
      const a = await send(partner, 'Request reservation', { place, quantity: '30', ...window }, stock)
      await send(manager, 'Approve reservation', {}, stock, a)
      await send(manager, 'Restrict stock', { place, quantity: '10' }, stock)
      const x = (await view()).byId.get(stock)!
      expect((await view()).stockAt(x, place).available).toBe(60n * u)
      const once = make('Consume reserved', { quantity: '20' }, stock, a)
      expect(
        (await Promise.all([call(partner, once), call(partner, once)])).map((r) => r.statusCode).sort(),
      ).toEqual([200, 409])
      expect((await view()).stockAt(x, place)).toMatchObject({
        hand: 80n * u,
        reserved: 10n * u,
        restricted: 10n * u,
        available: 60n * u,
      })
      const consume = () => call(partner, make('Consumption', { place: other, quantity: '40' }, stock))
      expect((await Promise.all([consume(), consume()])).map((r) => r.statusCode).sort()).toEqual([
        200, 409,
      ])
    })
    it('separates draft, approval, outstanding deliveries and partial receipt', async () => {
      const a = await send(
        partner,
        'Purchase request',
        { name: 'Paper', place, quantity: '50', unit: 'Each' },
        stock,
      )
      expect((await book()).rows.some((r) => r.id === a)).toBe(false)
      await send(partner, 'Submit request', {}, stock, a)
      await send(manager, 'Review request', { verdict: 'Approved' }, stock, a)
      await send(manager, 'Order', {}, stock, a)
      const delivery = { place, quantity: '20', item: stock }
      await send(manager, 'Receive delivery', delivery, stock, a)
      await send(manager, 'Receive delivery', { ...delivery, quantity: '35' }, stock, a, 409)
      const v = await view()
      expect(v.stockAt(v.byId.get(stock)!, place)).toMatchObject({
        hand: 100n * u,
        incoming: 30n * u,
        available: 80n * u,
      })
    })
    it('requires a fresh independent count and applies the variance once', async () => {
      const cutoff = async () => {
        const v = await view()
        return v.cutoff(v.byId.get(stock)!, place)
      }
      const batch = await send(owner, 'Begin count', { place, category })
      const line = (await book()).rows.find((e) => e.sourceId === batch && e.resourceId === stock)!.id
      await send(manager, 'Count reading', { cutoff: await cutoff(), quantity: '94' }, stock, line)
      await send(manager, 'Submit count', {}, stock, line)
      await send(manager, 'Approve count', {}, stock, line, 409)
      await send(manager, 'Additional stock', { place, quantity: '2' }, stock)
      await send(owner, 'Approve count', {}, stock, line, 409)
      await send(owner, 'Request recount', {}, stock, line)
      await send(manager, 'Count reading', { cutoff: await cutoff(), quantity: '96' }, stock, line)
      await send(manager, 'Submit count', {}, stock, line)
      const approve = () => call(owner, make('Approve count', {}, stock, line))
      expect((await Promise.all([approve(), approve()])).map((r) => r.statusCode).sort()).toEqual([
        200, 409,
      ])
      const v = await view()
      expect(v.stockAt(v.byId.get(stock)!, place).hand).toBe(96n * u)
      expect(v.of('Approve count').at(-1)?.data.variance).toBe('-6')
    })

    it('does not subtract reimbursement of a liability from original cost capacity', async () => {
      const e = (await ledger()).rows.find((r) => r.kind === 'Post claim' && r.cents === '2500')!
      expect((await book()).finance.find((t) => t.id === e.id)?.net).toBe('2500')
    })
    it('allocates a single posted purchase across three computers, prevents excess and preserves statement totals', async () => {
      await post('Receipt', {
        account,
        category: 'Product sales',
        amount: '5000',
        source: 'Counter',
        method: 'Cash',
      })
      const finance = await post('Asset purchase', { account, purpose, amount: '3000' })
      const before = await ledger(),
        baseline = statement(before.rows, before.today, before.today)
      const computers = [
        asset,
        await send(owner, 'Equipment', equipment('PC-02')),
        await send(owner, 'Equipment', equipment('PC-03')),
      ]
      const fields = { finance, purposeOfCost: 'Acquisition', amount: '1000' }
      for (const id of computers.slice(0, 2)) await send(owner, 'Allocate', fields, id)
      const allocate = () => call(owner, make('Allocate', fields, computers[2]))
      expect((await Promise.all([allocate(), allocate()])).map((r) => r.statusCode).sort()).toEqual([
        200, 409,
      ])
      await send(owner, 'Allocate', { ...fields, amount: '0.01' }, stock, undefined, 409)
      await send(manager, 'Allocate', fields, stock, undefined, 403)
      const after = await ledger()
      expect((await view()).allocated(finance)).toBe(300000n)
      expect(after.rows).toEqual(before.rows)
      expect(statement(after.rows, after.today, after.today)).toEqual(baseline)
    })
    it('retains the asset after a partial refund and requires documented reconciliation', async () => {
      const finance = await post('Asset purchase', { account, purpose, amount: '1200' })
      const fields = { finance, amount: '1200', purposeOfCost: 'Acquisition' }
      const link = await send(owner, 'Allocate', fields, asset)
      await post('Supplier refund', { amount: '200' }, finance)
      const b = await book(),
        v = inventory(b)
      expect(b.finance.find((t) => t.id === finance)?.net).toBe('100000')
      const alert = v.steps(v.byId.get(link)!).find((e) => e.kind === 'Review funding')!
      await send(owner, 'Reconcile funding', {}, asset, alert.id, 409)
      await send(owner, 'Unlink', {}, asset, link)
      await send(owner, 'Allocate', { ...fields, amount: '1000' }, asset)
      await send(owner, 'Reconcile funding', {}, asset, alert.id)
      expect((await view()).allocated(finance)).toBe(100000n)
    })
    it('retains physical history on a single financial reversal', async () => {
      const finance = await post('Asset purchase', { account, purpose, amount: '100' })
      await send(owner, 'Allocate', { finance, amount: '100', purposeOfCost: 'Acquisition' }, asset)
      await post('Reverse', {}, finance)
      const b = await book(),
        v = inventory(b)
      expect(b.finance.find((e) => e.id === finance)?.net).toBe('0')
      expect(v.of('Review funding').filter((e) => e.financeId === finance)).toHaveLength(1)
      expect(v.availability(v.byId.get(asset)!)).toBe('Available')
      expect(
        (await ledger()).rows.filter((e) => e.kind === 'Reverse' && e.sourceId === finance),
      ).toHaveLength(1)
    })
    it('uses existing tasks and financial costs for service and resolves one blockage', async () => {
      const service = await send(
        manager,
        'Schedule service',
        {
          person: manager.id,
          ...window,
          service: 'Repair',
          workCategory: (await book()).workCategories[0].id,
        },
        asset,
      )
      await send(manager, 'Start service', {}, asset, service)
      await send(manager, 'Offer assignment', { person: partner.id, due, duty }, asset, undefined, 409)
      const task = (await view()).byId.get(service)!.data.task
      const part = await send(manager, 'Material', material('PART-1'))
      await send(manager, 'Additional stock', { place, quantity: '30' }, part)
      const q = await send(
        manager,
        'Requirement',
        { task, use: 'Replacement part', quantity: '50' },
        part,
      )
      const block = await send(manager, 'Block task', { task }, part, q)
      await send(manager, 'Block task', { task }, part, q, 409)
      await send(manager, 'Additional stock', { place, quantity: '20' }, part)
      await send(manager, 'Resolve blockage', {}, part, block)
      expect((await book()).tasks.find((t) => t.id === task)).toMatchObject({
        state: 'Open',
        blocks: [],
      })
      await send(manager, 'Task usage', { task, quantity: '50', place, serviceId: service }, part)
      const finance = await post('Expense', { account, amount: '45', purpose, category: 'Maintenance' })
      await send(
        owner,
        'Allocate',
        { finance, amount: '45', purposeOfCost: 'Maintenance', serviceId: service },
        asset,
      )
      await send(manager, 'Finish service', { condition }, asset, service)
      await send(manager, 'Return to service', { condition }, asset)
    })
    it('releases a shift reservation once and never reissues it on reopening', async () => {
      const action = async (command: object) => {
        const r = await call(
          owner,
          { key: randomUUID(), input: { action: 'schedule', command } },
          'time',
        )
        expect(r.statusCode, r.body).toBe(200)
      }
      const start = now + 86400000 * 65,
        end = start + 7200000,
        title = 'Inventory coverage'
      await action({
        op: 'create',
        publish: true,
        data: {
          title,
          start,
          end,
          capacity: 1,
          minimum: 1,
          categories: [(await book()).workCategories[0].id],
          mode: 'Remote',
          location: 'Studio',
          description: 'Check',
          responsibilities: 'Prepare',
          instructions: '',
          equipment: '',
          notes: '',
          flexible: false,
          opens: null,
          deadline: null,
        },
      })
      const shift = (await book()).shifts.find((s) => s.name === title)!.id
      const a = await send(
        owner,
        'Request reservation',
        { shift, start: String(start), end: String(end) },
        asset,
      )
      await send(manager, 'Approve reservation', {}, asset, a)
      for (const op of ['cancel', 'reopen']) {
        const { version } = await db.shift.findUniqueOrThrow({ where: { id: shift } })
        await action({ op, id: shift, version })
      }
      const v = await view()
      expect(v.steps(v.byId.get(a)!).filter((e) => e.kind === 'Release reservation')).toHaveLength(1)
      expect(v.reservations(v.byId.get(asset)!)).toHaveLength(0)
    })
    it('keeps assigned custody at departure, notifies management and accepts a documented return', async () => {
      const offer = await send(manager, 'Offer assignment', { person: partner.id, duty, due }, asset)
      await send(partner, 'Accept custody', { confirm, condition }, asset, offer)
      const res = await app().inject({
        url: '/api/admin/partners/' + partner.id,
        method: 'PATCH',
        headers: { cookie: owner.cookie, origin: settings.APP_ORIGIN, 'x-revty': '1' },
        payload: { status: 'INACTIVE', reason: 'Away from studio' },
      })
      expect(res.statusCode, res.body).toBe(200)
      const v = await view(),
        x = v.byId.get(asset)!
      expect(v.holder(x)?.data.person).toBe(partner.id)
      expect(v.availability(x)).toBe('Awaiting return')
      expect(
        await db.timeNotice.count({
          where: { userId: owner.id, message: { contains: 'outstanding equipment return' } },
        }),
      ).toBeGreaterThan(0)
      await send(manager, 'Return', { confirm, place, condition }, asset)
      await send(owner, 'Retire', {}, asset)
      await send(owner, 'Dispose', { disposition: 'Donation' }, asset)
      await send(manager, 'Checkout', { confirm, duty, due, condition }, asset, undefined, 409)
    })
    it('protects records against update, delete and truncate', async () => {
      const n = await db.resourceEvent.count()
      await expect(db.resourceEvent.updateMany({ data: { purpose: 'overwrite' } })).rejects.toThrow()
      await expect(db.resourceEvent.deleteMany()).rejects.toThrow()
      await expect(db.$executeRawUnsafe('TRUNCATE "ResourceEvent"')).rejects.toThrow()
      expect(await db.resourceEvent.count()).toBe(n)
    })
  })
}
