import { randomUUID } from 'node:crypto'
import { it, expect, describe, beforeAll } from 'vitest'
import type { FastifyInstance } from 'fastify'
import { db, settings } from '../apps/api/src/config.js'
import { digest, token } from '../apps/api/src/security.js'
import { duration, hour, participation, type Entry, type TimeData } from '../packages/shared/time.js'

export function timeTests(current: () => FastifyInstance) {
  describe('Time on the existing four-person test business', () => {
    let owner = '',
      manager = '',
      worker = '',
      peer = '',
      oid = '',
      mid = '',
      wid = '',
      pid = ''
    async function account(alias: string) {
      const person = await db.user.findUniqueOrThrow({ where: { email: alias + '@example.test' } })
      const raw = token()
      await db.session.create({
        data: { userId: person.id, digest: digest(raw), expiresAt: new Date(Date.now() + hour) },
      })
      return [person.id, 'revty_test_session=' + raw]
    }
    beforeAll(async () => {
      ;[oid, owner] = await account('owner')
      ;[mid, manager] = await account('other')
      ;[wid, worker] = await account('partner')
      ;[pid, peer] = await account('manager')
    })
    function send(cookie: string, input?: object, key = randomUUID(), path = 'time') {
      return current().inject({
        url: '/api/' + path,
        method: !input ? 'GET' : path === 'time' ? 'POST' : 'PATCH',
        headers: { origin: settings.APP_ORIGIN, 'x-revty': '1', cookie },
        payload: input && path === 'time' ? { key, input } : input,
      })
    }
    async function run(cookie: string, input: object, status = 200) {
      const result = await send(cookie, input)
      expect(result.statusCode, result.body).toBe(status)
    }
    const admin = async (id: string, input: object) =>
      expect((await send(owner, input, undefined, 'admin/partners/' + id)).statusCode).toBe(200)
    async function get(cookie: string): Promise<TimeData> {
      const res = await send(cookie)
      expect(res.statusCode).toBe(200)
      return res.json()
    }
    const row = async (cookie: string, id?: string) =>
      (await get(cookie)).entries.find((e) => (id ? e.id === id : e.userId === wid))!
    const ref = (e: Entry) => ({ id: e.id, version: e.version })
    const action = async (a: string, props = {}) => ({ action: a, ...ref(await row(worker)), ...props })
    const period = { from: 0, until: Date.now() + hour }
    const total = async () =>
      participation(await get(owner), period, Date.now()).find((p) => p.id === wid)!.confirmed
    const manual = (userId: string, offset = 0) => ({
      action: 'manual',
      userId,
      span: {
        start: Date.UTC(2026, 0, 3 + offset),
        end: Date.UTC(2026, 0, 3 + offset, 9),
        pauses: [],
        summary: 'Recorded inventory',
      },
      activities: [],
      reason: 'Recovered log',
    })
    const decide = (e: Entry, decision = 'Accepted', reason = '', override = false) => ({
      action: 'decision',
      ...ref(e),
      decision,
      reason,
      override,
      requestId: e.requests[0].id,
      step: e.requests[0].decisions.length,
    })
    const byDate = async (cookie: string, day = 0) =>
      (await get(cookie)).entries.find((e) => e.start === manual('', day).span.start)!
    const pauseNote = 'confidential pause'
    it('serializes competing devices and rejects browser time and retries', async () => {
      expect((await send('')).statusCode).toBe(401)
      const start = Date.now() + 300000
      const data = {
        title: 'Inventory',
        start,
        end: start + hour,
        categories: [(await get(owner)).categories[0].id],
        description: '',
        mode: 'On-site',
        location: '',
        responsibilities: 'Inventory',
        instructions: '',
        notes: '',
        equipment: '',
        minimum: 1,
        capacity: 1,
        opens: null,
        deadline: null,
        flexible: false,
      }
      await run(manager, { action: 'schedule', command: { op: 'create', publish: true, data } })
      const shift = (await get(worker)).schedule.shifts[0]
      await run(worker, {
        action: 'schedule',
        command: { op: 'claim', id: shift.id, version: shift.version },
      })
      await run(worker, { action: 'in', start: 1 }, 400)
      const attempts = await Promise.all([
        send(worker, { action: 'in' }),
        send(worker, { action: 'in' }),
      ])
      expect(attempts.map((a) => a.statusCode).sort()).toEqual([200, 409])
      const first = await row(worker)
      const [, second] = await account('partner')
      expect(await row(second)).toEqual(first)
      expect(first.start).toBeGreaterThan(Date.now() - 60000)
      await run(second, await action('resume'), 409)
    })
    it('persists multiple pauses and stops immediately even while paused', async () => {
      const key = randomUUID(),
        pause = await action('pause', { note: pauseNote })
      expect((await send(worker, pause, key)).statusCode).toBe(200)
      expect((await send(worker, pause, key)).statusCode).toBe(409)
      await run(worker, await action('pause'), 409)
      await run(worker, await action('resume'))
      await run(worker, await action('pause'))
      const out = await action('out')
      await run(worker, out)
      await run(worker, out, 409)
      const r = await row(worker)
      expect(r.state).toBe('Summary required')
      expect(r.pauses).toHaveLength(2)
      expect(r.pauses[1].end).toBe(r.end)
      expect(duration(r, Date.now()).net).toBe(
        r.pauses[0].start - r.start + r.pauses[1].start - r.pauses[0].end!,
      )
      expect(JSON.stringify(await get(manager))).not.toContain(pauseNote)
      await run(worker, await action('summary', { summary: 'Inventory check', draft: true }))
      expect((await row(worker)).summary).toBe('Inventory check')
      await run(worker, await action('summary', { summary: 'Checked the inventory' }))
      expect(await row(peer)).toMatchObject({
        state: 'Accepted',
        end: r.end,
        summary: 'Checked the inventory',
      })
    })
    it('archives a custom category without changing completed activity labels or revealing notes', async () => {
      await run(worker, { action: 'in' })
      const category = { action: 'category', name: 'Restocking', archived: false }
      await run(worker, category, 403)
      await run(manager, category)
      const cat = (await get(worker)).categories.find((a) => a.name === category.name)!
      const activity = {
        categoryId: cat.id,
        text: 'Replenished paper',
        notes: 'Internal notes',
        done: true,
      }
      await run(worker, await action('activity', { activity }))
      await run(owner, { ...category, categoryId: cat.id, name: 'Supplies', archived: true })
      await run(worker, await action('out'))
      expect((await row(worker)).summary).toBe(activity.text)
      await run(worker, await action('summary', { summary: activity.text }))
      const shared = await row(peer)
      expect(shared.activities[0]).toMatchObject({ label: 'Restocking', notes: '' })
      expect((await get(worker)).entries.filter((r) => r.state === 'Accepted')).toHaveLength(2)
    })
    it('requires a reason, past positive spans and independent manual review', async () => {
      const x = manual(wid)
      await run(worker, { ...x, reason: '' }, 400)
      await run(worker, { ...x, span: { ...x.span, end: 1 } }, 400)
      await run(peer, x, 403)
      await run(worker, x)
      const r = await byDate(worker)
      expect(r.state).toBe('Needs review')
      expect(await byDate(peer)).toBeUndefined()
      await run(worker, decide(r), 403)
      await run(manager, decide(r, 'Rejected'), 400)
      await run(manager, decide(r, 'Clarification', 'Which count?'))
      await run(manager, decide(r), 409)
      await run(worker, decide(await byDate(worker), 'Response', 'Shelf two'))
      await run(manager, decide(await byDate(manager)))
      expect(await total()).toBe(540)
    })
    it('holds the original until independent approval and rejects stale decisions and edits', async () => {
      const first = await byDate(worker)
      const correction = {
        action: 'correct',
        ...ref(first),
        span: { ...manual(wid).span, end: first.end! - 45 * 60000 },
        reason: 'Missed break',
      }
      await run(manager, correction)
      const pending = await byDate(manager)
      expect(pending.requests[0].adjustment).toBe(-45 * 60000)
      expect(await total()).toBe(540)
      await run(manager, decide(pending), 403)
      await run(worker, decide(pending), 403)
      await run(worker, correction, 409)
      await run(owner, decide(pending))
      await run(owner, decide(pending), 409)
      expect(await total()).toBe(495)
      expect((await byDate(worker)).requests[0].original.net).toBe(9 * hour)
      await expect(db.timeDecision.deleteMany()).rejects.toThrow()
      await expect(db.timeRequest.updateMany({ data: { reason: 'replace' } })).rejects.toThrow()
    })
    it('flags overlap, prevents acceptance and keeps rejected time separate', async () => {
      await run(owner, manual(wid))
      const pending = (await get(manager)).entries.find((e) => e.flag === 'Overlap')!
      expect(pending.requests[0].overlap).toBe(true)
      await run(manager, decide(pending), 409)
      await run(manager, decide(pending, 'Rejected', 'Duplicate'))
      expect(await total()).toBe(495)
    })
    it('protects allegations, accepts evidence and resolves without docking accepted time', async () => {
      const r = (await get(peer)).entries.find((e) => e.start === manual(wid).span.start)!
      await run(peer, {
        action: 'dispute',
        ...ref(r),
        concern: 'Incorrect working time',
        reason: 'Private allegation',
      })
      expect(await total()).toBe(495)
      expect((await row(peer, r.id)).disputes[0].messages[0].text).toBe('Private allegation')
      const d = (await row(manager, r.id)).disputes[0]
      const resolve = {
        action: 'discuss',
        ...ref(r),
        disputeId: d.id,
        decision: 'Resolved',
        reason: 'Checked receipts',
      }
      await run(worker, resolve, 403)
      await run(peer, resolve, 403)
      await run(worker, { ...resolve, decision: 'Additional information' })
      await run(manager, { ...resolve, decision: 'Under review' })
      await run(owner, resolve)
      expect((await row(worker, r.id)).disputes[0].messages).toHaveLength(4)
      expect(await total()).toBe(495)
      expect(JSON.stringify(await db.auditEvent.findMany())).not.toContain('Private allegation')
    })
    it('rejects self review for managers and owner and restricts delegated review to owner records', async () => {
      await run(manager, manual(mid, 1))
      const mine = await byDate(manager, 1)
      await run(manager, decide(mine), 403)
      await run(owner, manual(oid, 2))
      const own = await byDate(owner, 2)
      await run(owner, decide(own, 'Accepted', 'Alone', true), 403)
      await run(owner, { action: 'assign', userId: pid, enabled: true })
      expect((await byDate(peer, 2)).requests[0].canDecide).toBe(true)
      await run(peer, decide(mine), 403)
      await run(peer, decide(own))
      await run(owner, decide(mine))
      await run(owner, { action: 'assign', userId: pid, enabled: false })
    })
    it('serializes reviewer changes with overrides, links removal and broadcasts the justified exception', async () => {
      await admin(mid, { role: 'PARTNER' })
      await run(owner, manual(oid, 3))
      const own = await byDate(owner, 3)
      const override = decide(own, 'Accepted', 'Independent reviewer unavailable', true)
      await run(owner, { ...override, reason: '' }, 400)
      const results = await Promise.all([
        send(owner, { action: 'assign', userId: pid, enabled: true }),
        send(owner, override),
      ])
      expect(results[0].statusCode).toBe(200)
      expect([200, 403]).toContain(results[1].statusCode)
      if (results[1].statusCode === 200) {
        const events = await db.auditEvent.findMany({
          where: { action: { in: ['TIME_OWNER_OVERRIDE', 'TIME_REVIEWER_ASSIGNED'] } },
          orderBy: { occurredAt: 'desc' },
        })
        expect(events[0].action).toBe('TIME_REVIEWER_ASSIGNED')
      }
      await run(owner, manual(oid, 4))
      const request = await byDate(owner, 4)
      await run(owner, decide(request, 'Accepted', 'Alone', true), 403)
      await run(owner, { action: 'assign', userId: pid, enabled: false })
      await run(peer, decide(request), 403)
      await run(owner, decide(request, 'Accepted', 'Alone', true))
      const saved = (await byDate(peer, 4)).requests[0].decisions[0]
      expect(saved.change).toContain('Reviewer removed')
      expect(saved.override).toBe(true)
      expect((await get(worker)).notices.some((n) => n.message.includes('Owner override'))).toBe(true)
      expect(JSON.stringify(await get(manager))).not.toContain('Private allegation')
    })
    it('keeps owner-created time for another pending without a manager and scopes notifications', async () => {
      await run(owner, manual(wid, 5))
      const pending = await byDate(owner, 5)
      expect(pending.requests[0].waiting).toBe(true)
      await run(owner, decide(pending, 'Accepted', 'No one else', true), 403)
      const n = (await get(worker)).notices.find((n) => n.sessionId === pending.id)!
      await run(peer, { action: 'read', noticeId: n.id })
      expect((await get(worker)).notices.find((a) => a.id === n.id)?.read).toBe(false)
      await run(worker, { action: 'read' })
      expect((await get(worker)).notices.every((a) => a.read)).toBe(true)
      await admin(mid, { role: 'MANAGER' })
      await run(manager, decide(pending))
    })
    it('catches up threshold notifications once, excludes abandoned projections and requires reconciliation', async () => {
      await run(peer, { action: 'in' })
      const r = (await get(peer)).entries.find((e) => e.end === null)!
      await db.$executeRaw`UPDATE "WorkSession" SET start=now()-interval '25 hours' WHERE id=${r.id}::uuid`
      const flagged = await row(peer, r.id)
      expect(flagged.flag).toBe('Reconcile')
      expect((await row(peer, r.id)).reminders).toHaveLength(4)
      expect((await get(peer)).notices.filter((n) => n.sessionId === r.id)).toHaveLength(4)
      await run(peer, { action: 'confirm', ...ref(flagged) })
      await run(peer, { action: 'out', ...ref(await row(peer, r.id)) })
      const submit = { action: 'summary', ...ref(await row(peer, r.id)), summary: 'Long trip' }
      await run(peer, submit, 409)
      await run(peer, { ...submit, reason: 'Travel verified' })
      expect((await row(manager, r.id)).state).toBe('Needs review')
    })
    it('separates an inactive user from an active timer and retains the stopped pause', async () => {
      await run(manager, { action: 'in' })
      const live = (await get(manager)).entries.find((e) => e.end === null && e.userId === mid)!
      await run(manager, { action: 'pause', ...ref(live) })
      await admin(mid, { status: 'INACTIVE' })
      const closed = await row(owner, live.id)
      expect(closed.flag).toBe('Access ended')
      expect(closed.pauses[0].end).toBe(closed.end)
      expect((await send(manager)).statusCode).toBe(401)
      await admin(mid, { status: 'ACTIVE' })
      ;[mid, manager] = await account('other')
    })
    it('keeps absolute instants across DST in PostgreSQL and invalidates superseded requests', async () => {
      const start = Date.parse('2026-03-08T01:30:00-07:00'),
        end = Date.parse('2026-03-08T03:30:00-06:00')
      const x = { ...manual(wid), span: { ...manual(wid).span, start, end } }
      await run(worker, x)
      const original = (await get(manager)).entries.find((e) => e.start === start)!
      const [raw] = await db.$queryRaw<
        { ms: number }[]
      >`select (extract(epoch from start)*1000)::float8 ms from "WorkSession" where id=${original.id}::uuid`
      expect(raw.ms).toBe(start)
      expect(original.requests[0].proposed.net).toBe(hour)
      await run(worker, {
        action: 'correct',
        ...ref(original),
        span: { ...x.span, end: end + 60000 },
        reason: 'One more minute',
      })
      await run(manager, decide(original), 409)
      const updated = await row(manager, original.id)
      expect(updated.requests[1].state).toBe('Superseded')
      const results = await Promise.all([send(manager, decide(updated)), send(owner, decide(updated))])
      expect(results.map((r) => r.statusCode).sort()).toEqual([200, 409])
      expect((await row(worker, original.id)).end).toBe(end + 60000)
    })
    it('applies configured reminder stages to old clocks without assuming a stop', async () => {
      const change = { action: 'hours', hours: [1, 2, 3, 4] }
      await run(manager, change, 403)
      await run(owner, { ...change, hours: [3, 2, 1, 4] }, 400)
      await run(owner, change)
      await run(manager, { action: 'in' })
      const live = (await get(manager)).entries.find((e) => e.end === null && e.userId === mid)!
      for (const n of [1, 2, 3]) {
        await db.$executeRaw`UPDATE "WorkSession" SET start=now()-(${n} * interval '1 hour') WHERE id=${live.id}::uuid`
        const current = await row(manager, live.id)
        expect(current.end).toBeNull()
        expect(current.reminders).toHaveLength(n)
        expect(current.flag).toBe(n === 3 ? 'Long session' : '')
      }
      await run(manager, { action: 'out', ...ref(live) })
      await run(manager, {
        action: 'summary',
        ...ref(await row(manager, live.id)),
        summary: 'Long shift',
        reason: 'Overnight inventory',
      })
      expect((await row(owner, live.id)).state).toBe('Needs review')
      await run(owner, { action: 'hours', hours: [8, 12, 16, 24] })
    })
    it('stops work for reconciliation on departure and preserves earlier accepted records', async () => {
      await run(worker, { action: 'in' })
      const active = await row(worker)
      const before = await total()
      await admin(wid, { status: 'FORMER' })
      expect((await send(worker)).statusCode).toBe(401)
      const stopped = await row(owner, active.id)
      expect(stopped.end).not.toBeNull()
      expect(stopped.flag).toBe('Access ended')
      expect((await get(owner)).schedule.shifts[0].assignments[0].state).toBe('Released')
      expect(await total()).toBe(before)
      await run(manager, { action: 'void', ...ref(stopped), reason: 'Started in error' })
      await run(owner, decide(await row(owner, active.id)))
      expect((await row(owner, active.id)).state).toBe('Voided')
      expect(await total()).toBe(before)
    })
  })
}
