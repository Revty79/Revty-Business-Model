import { randomUUID } from 'node:crypto'
import { describe, it, expect, beforeAll } from 'vitest'
import type { FastifyInstance } from 'fastify'
import sharp from 'sharp'
import { PDFDocument } from 'pdf-lib'
import { db, settings } from '../apps/api/src/config.js'
import { digest, token } from '../apps/api/src/security.js'
import { type Book, type Command, type Kind, indexBook, net } from '../packages/shared/ledger.js'

export function ledgerTests(app: () => FastifyInstance) {
  describe('Financial records', () => {
    type User = { cookie: string; id: string }
    let owner: User, manager: User, partner: User, day: string
    const account = 'Operating',
      purpose = 'Stock',
      secret = 'confidential-studio-alias'
    async function session(role: string) {
      const { id } = await db.user.findFirstOrThrow({
        where: { status: 'ACTIVE', membership: { role: role as 'OWNER' } },
      })
      const key = token()
      await db.session.create({
        data: { userId: id, digest: digest(key), expiresAt: new Date(Date.now() + 360000) },
      })
      return { id, cookie: 'revty_test_session=' + key }
    }
    const request = (u: User, entry?: Command, upload?: object, file = '') =>
      app().inject({
        method: entry ? 'POST' : 'GET',
        url: '/api/ledger' + (file ? '/files/' + file : ''),
        headers: {
          cookie: u.cookie,
          origin: settings.APP_ORIGIN,
          'x-revty': '1',
          'x-revty-viewer': u.id,
        },
        payload: entry ? { entry, upload } : undefined,
      })
    async function read(u = owner): Promise<Book> {
      const r = await request(u)
      expect(r.statusCode).toBe(200)
      return r.json()
    }
    const make = (
      kind: Kind,
      fields: Command['fields'] = {},
      sourceId?: string,
      version = 0,
    ): Command => ({
      kind,
      description: 'Studio ' + kind,
      fields,
      day,
      request: randomUUID(),
      ...(sourceId ? { sourceId, version } : {}),
    })
    async function send(u: User, entry: Command, code = 200, upload?: object) {
      const r = await request(u, entry, upload)
      expect(r.statusCode, entry.kind + ' ' + r.body.slice(0, 110)).toBe(code)
      return entry.request
    }
    beforeAll(async () => {
      owner = await session('OWNER')
      partner = await session('PARTNER')
      manager = await session('MANAGER')
      day = (await read()).today
    })
    it('refuses guest and role escalation and isolates inactive and former users', async () => {
      expect((await request({ cookie: '', id: '' })).statusCode).toBe(401)
      for (const status of ['INACTIVE', 'FORMER'] as const) {
        await db.$transaction(async (tx) => {
          await tx.user.update({ where: { id: partner.id }, data: { status } })
        })
        try {
          expect((await request(partner)).statusCode).toBe(401)
        } finally {
          await db.user.update({ where: { id: partner.id }, data: { status: 'ACTIVE' } })
        }
      }
      await send(manager, make('Protect', { account: 'Growth', amount: '1', purpose }), 403)
      await send(partner, make('Expense', { purpose, amount: '1', account, category: 'Supplies' }), 403)
      await send(manager, make('Investment', { purpose, amount: '1', account }), 403)
      await send(partner, make('Preview', { owner: '20', growth: '25' }), 403)
    })
    it('posts one receipt under concurrent retries, rejects fractional cents and unknown attributes', async () => {
      const x = make('Receipt', {
        account,
        amount: '1234.56',
        method: 'Cash',
        category: 'Service revenue',
        source: 'Counter',
        customer: secret,
      })
      expect(
        (await Promise.all([request(manager, x), request(manager, x)])).map((r) => r.statusCode).sort(),
      ).toEqual([200, 409])
      await send(manager, { ...x, fields: { ...x.fields, amount: '1.009' } }, 400)
      await send(manager, { ...x, debit: 'Capital' } as Command, 400)
      const b = await read(partner)
      expect(net(b.rows, 'Revenue')).toBe(-123456n)
      expect(JSON.stringify(b)).not.toContain(secret)
    })
    it('keeps expectations off cash, rejects stale competing corrections and excessive refunds', async () => {
      const id = await send(
        manager,
        make('Expected', {
          account,
          amount: '100',
          source: 'Counter',
          category: 'Product sales',
          due: day,
        }),
      )
      expect(net((await read()).rows, account)).toBe(123456n)
      const r = await send(manager, make('Receive', { amount: '50' }, id))
      expect(
        (
          await Promise.all([
            request(owner, make('Customer refund', { amount: '30' }, r)),
            request(owner, make('Customer refund', { amount: '30' }, r)),
          ])
        )
          .map((r) => r.statusCode)
          .sort(),
      ).toEqual([200, 409])
      await send(owner, make('Customer refund', { amount: '21' }, r, 1), 409)
      await send(owner, make('Customer refund', { amount: '20' }, r, 1))
      expect(net((await read()).rows, 'Revenue')).toBe(-123456n)
    })
    it('protects drafts and travel, requires independent approval, settles once and protects questions', async () => {
      const trip = await send(
        partner,
        make('Trip', {
          origin: secret,
          destinationPlace: 'Studio',
          distance: '12.5',
          purpose,
          transport: 'Van',
        }),
      )
      const fields = {
        amount: '25',
        funding: 'Personal',
        category: 'Business travel',
        purpose,
        travel: trip,
      }
      const c = await send(partner, make('Draft', fields))
      expect((await read()).rows.some((e) => e.id === c)).toBe(false)
      await send(partner, make('Submit', {}, c))
      await send(partner, make('Approve', {}, c, 1), 403)
      await send(manager, make('Clarify', {}, c, 1))
      await send(partner, make('Reply', {}, c, 2))
      await send(manager, make('Approve', {}, c, 3))
      await send(partner, make('Claim', fields), 409)
      const p = (await read()).rows.find((x) => x.kind === 'Post claim')!
      await send(manager, make('Reimburse', { amount: '5', account }, p.id))
      const q = await send(partner, {
        ...make('Question', { topic: 'Reimbursement discrepancy' }, p.id),
        description: secret,
      })
      expect(
        JSON.stringify((await read(manager)).rows.filter((x) => x.kind === 'Question')),
      ).not.toContain(secret)
      await send(manager, make('Resolve', {}, q), 403)
      await send(owner, make('Resolve', {}, q))
      await send(owner, make('Reimburse', { amount: '20', account }, p.id, 1))
      const b = await read()
      expect(indexBook(b.rows).status(p).state).toBe('Reimbursed')
      expect(b.openConcerns).toBe(0)
      expect(net(b.rows, 'Expenses')).toBe(2500n)
      expect(net(b.rows, 'Reimbursements')).toBe(0n)
      expect(JSON.stringify(await db.auditEvent.findMany())).not.toContain(secret)
    })
    it('protects owner claims and supplier credits', async () => {
      const c = await send(
        owner,
        make('Claim', { amount: '30', funding: 'Personal', category: 'Materials', purpose }),
      )
      await send(owner, make('Approve', { override: 'Attempt' }, c), 403)
      await send(manager, make('Approve', {}, c))
      const p = (await read()).rows.find((x) => x.kind === 'Post claim' && x.sourceId === c)!
      await send(owner, make('Reimburse', { amount: '30', account }, p.id), 403)
      await send(manager, make('Reimburse', { amount: '30', account }, p.id))
      const expense = await send(
        manager,
        make('Expense', { account, amount: '20', category: 'Materials', purpose }),
      )
      await send(manager, make('Supplier refund', { amount: '5' }, expense))
      await send(manager, make('Supplier refund', { amount: '16' }, expense, 1), 409)
      expect(net((await read()).rows, 'Expenses')).toBe(7000n)
    })
    it('authorizes attachments per file, rejects disguised executables, revokes replaced copies', async () => {
      const buffer = await sharp({ create: { width: 5, height: 5, channels: 3, background: 'white' } })
        .png()
        .toBuffer()
      const image = { format: 'png', base64: buffer.toString('base64') }
      const x = make('Expense', { amount: '1', purpose, account, category: 'Supplies' })
      await send(owner, x, 400, { format: 'png', base64: Buffer.from('MZ bad').toString('base64') })
      const id = await send(owner, x, 200, image)
      const original = (await read()).rows.find((e) => e.id === id)!.file!
      expect((await request(partner, undefined, undefined, original.id)).statusCode).toBe(403)
      const r = await request(owner, undefined, undefined, original.id)
      expect(r.headers['content-disposition']).toMatch(/attachment/)
      expect(r.headers['cache-control']).toBe('no-store')
      const redacted = await send(owner, make('Redaction', {}, id), 200, image)
      const file = (await read(partner)).rows.find((e) => e.id === redacted)!.file!
      expect((await request(partner, undefined, undefined, file.id)).statusCode).toBe(200)
      await send(owner, make('Redaction', {}, id), 200, image)
      expect((await request(partner, undefined, undefined, file.id)).statusCode).toBe(403)
      const doc = await PDFDocument.create()
      doc.addPage()
      const pdf = { format: 'pdf', base64: Buffer.from(await doc.save()).toString('base64') }
      await send(owner, make('Evidence', {}, id), 200, pdf)
      await send(owner, make('Redaction', {}, id), 400, pdf)
      doc.addJavaScript('test', 'void 0')
      await send(owner, make('Evidence', {}, id), 400, {
        ...pdf,
        base64: Buffer.from(await doc.save()).toString('base64'),
      })
    })
    it('rolls back partial writes, enforces balanced pairs and protects history and views', async () => {
      const e = await db.financeEvent.findFirstOrThrow({ where: { kind: 'Expense' } })
      const { sequence, ...fields } = e
      const count = await db.financeEvent.count()
      await expect(
        db.$transaction(async (tx) => {
          await tx.financeEvent.create({
            data: { ...fields, id: randomUUID(), request: randomUUID(), detail: {} },
          })
          await tx.financeEvent.create({
            data: { ...fields, id: randomUUID(), request: randomUUID(), detail: {}, credit: null },
          })
        }),
      ).rejects.toThrow()
      expect(await db.financeEvent.count()).toBe(count)
      await expect(db.financeEvent.deleteMany()).rejects.toThrow()
      await expect(db.financeEvent.updateMany({ data: { cents: 0n } })).rejects.toThrow()
      expect(
        await db.$queryRaw`SELECT * FROM inspection."LedgerCheck" WHERE legs<>2 OR difference<>0`,
      ).toEqual([])
      expect(
        await db.$queryRaw`SELECT has_table_privilege('revty_inspect','"FinanceFile"','SELECT') f,has_table_privilege('revty_inspect','"FinanceEvent"','SELECT') e,has_table_privilege('revty_inspect','inspection."Journal"','UPDATE') u`,
      ).toEqual([{ f: false, e: false, u: false }])
    })
  })
}
