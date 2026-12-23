import { randomUUID } from 'node:crypto'
import { describe, beforeAll, it, expect } from 'vitest'
import type { FastifyInstance } from 'fastify'
import { db, settings } from '../apps/api/src/config.js'
import { digest, token } from '../apps/api/src/security.js'
import { hour, type TimeData, type Entry, totals } from '../packages/shared/time.js'
import {
  claimed,
  standard,
  initialPreferences,
  type Definition,
  type Shift,
} from '../packages/shared/schedule.js'

export function scheduleTests(current: () => FastifyInstance) {
  describe('Voluntary scheduling on the populated test business', () => {
    type User = { id: string; cookie: string }
    const account = async (alias: string) => {
      const { id } = await db.user.findUniqueOrThrow({ where: { email: alias + '@example.test' } })
      const raw = token()
      await db.session.create({
        data: { userId: id, digest: digest(raw), expiresAt: new Date(Date.now() + hour) },
      })
      return { id, cookie: 'revty_test_session=' + raw }
    }
    let owner: User, manager: User, partner: User, former: User, category: string
    const headers = (u: User) => ({ cookie: u.cookie, origin: settings.APP_ORIGIN, 'x-revty': '1' })
    const read = async (u: User): Promise<TimeData> => {
      const r = await current().inject({ url: '/api/time', headers: headers(u) })
      expect(r.statusCode, r.body.slice(0, 100)).toBe(200)
      return r.json()
    }
    const send = (u: User, command: object) =>
      current().inject({
        url: '/api/time',
        method: 'POST',
        headers: headers(u),
        payload: {
          key: randomUUID(),
          input: 'action' in command ? command : { action: 'schedule', command },
        },
      })
    const run = async (u: User, cmd: object, status = 200) => {
      const r = await send(u, cmd)
      expect(r.statusCode, r.body).toBe(status)
    }
    beforeAll(async () => {
      owner = await account('owner')
      manager = await account('other')
      partner = await account('manager')
      former = await account('partner')
      category = (await read(owner)).categories.find((c) => !c.archived)!.id
    })
    const start = Date.now() + hour * 48
    let index = 0
    const make = (time: number, capacity = 1): Definition => ({
      title: 'Workshop ' + ++index,
      start: time,
      end: time + hour * 2,
      capacity,
      minimum: 1,
      categories: [category],
      mode: 'Remote',
      location: 'Room 1',
      description: 'Open',
      responsibilities: 'Prepare plates',
      instructions: '',
      equipment: '',
      notes: '',
      flexible: false,
      opens: null,
      deadline: null,
    })
    const create = async (data: Definition, publish = true) => {
      await run(manager, { op: 'create', data, publish })
      return (await read(owner)).schedule.shifts.find((s) => s.title === data.title)!
    }
    const ref = (s: { id: string; version: number }) => ({ id: s.id, version: s.version })
    const currentShift = async (s: Shift) =>
      (await read(owner)).schedule.shifts.find((o) => o.id === s.id)!
    const claim = (s: Shift) => ({ op: 'claim', ...ref(s) })
    const rules = async (data: typeof standard) =>
      run(owner, { op: 'policy', data, version: (await read(owner)).schedule.version })
    it('restricts publishing and settings, hides drafts and accepts manager templates', async () => {
      const data = make(start)
      await run(partner, { op: 'create', data, publish: true }, 403)
      await run(partner, { op: 'policy', data: standard, version: 0 }, 403)
      const draft = await create(data, false)
      expect((await read(partner)).schedule.shifts.some((s) => s.id === draft.id)).toBe(false)
      await run(partner, claim(draft), 409)
      await run(manager, { op: 'template', data, publish: false })
      expect((await read(owner)).schedule.templates[0].data).toEqual(data)
      await run(manager, { op: 'publish', ...ref(draft) })
      await run(manager, {
        op: 'copy',
        items: [ref(await currentShift(draft))],
        days: 7,
        publish: false,
      })
      expect((await read(owner)).schedule.shifts.filter((s) => s.title === data.title)).toHaveLength(2)
    })
    it('edits a single exception and the following series, guarding duplicate generation and history', async () => {
      const data = make(start + 400 * hour)
      const rule = { frequency: 'Weekly', days: [], count: 4, until: null, interval: 1 }
      await run(owner, { op: 'create', data, publish: true, rule })
      const rows = async () => (await read(owner)).schedule.shifts.filter((s) => s.title === data.title)
      const list = await rows()
      expect(list).toHaveLength(4)
      await run(owner, {
        op: 'edit',
        scope: 'One',
        ...ref(list[0]),
        data: { ...data, location: 'Room 2' },
      })
      await run(owner, {
        op: 'edit',
        scope: 'Following',
        ...ref(list[2]),
        data: { ...data, start: list[2].start, end: list[2].end, location: 'Room 3' },
      })
      expect((await rows()).map((o) => o.location)).toEqual(['Room 2', 'Room 1', 'Room 3', 'Room 3'])
      await run(owner, { op: 'generate', id: list[0].seriesId, cursor: 0, publish: true }, 409)
      await run(owner, { op: 'generate', id: list[0].seriesId, cursor: 4, publish: true }, 409)
    })
    it('serializes competing final claims and prevents duplicates, overlap and inactive access', async () => {
      const s = await create(make(start + 5 * hour))
      const results = await Promise.all([send(owner, claim(s)), send(manager, claim(s))])
      expect(results.map((r) => r.statusCode).sort()).toEqual([200, 409])
      const winner = results[0].statusCode === 200 ? owner : manager
      expect(claimed(await currentShift(s))).toHaveLength(1)
      await run(winner, claim(s), 409)
      const other = await create(make(s.start + hour, 2))
      await run(winner, claim(other), 409)
      expect([401, 403]).toContain((await send(former, claim(other))).statusCode)
    })
    it('protects reserved capacity and preserves cancelled assignments on reopen', async () => {
      const data = make(start + 10 * hour, 2)
      const s = await create(data)
      await run(owner, claim(s))
      await run(manager, claim(s))
      await run(owner, { op: 'edit', ...ref(s), scope: 'One', data: { ...data, capacity: 1 } }, 409)
      await run(owner, { op: 'edit', ...ref(s), scope: 'One', data: { ...data, capacity: 3 } })
      await run(manager, { op: 'cancel', ...ref(await currentShift(s)) })
      const cancelled = await currentShift(s)
      expect(cancelled.assignments.map((a) => a.state)).toEqual(['Cancelled', 'Cancelled'])
      await run(partner, claim(cancelled), 409)
      await run(manager, { op: 'reopen', ...ref(cancelled) })
      expect(claimed(await currentShift(s))).toHaveLength(0)
      expect((await read(owner)).notices.some((n) => n.message.includes('cancelled'))).toBe(true)
    })
    it('enforces booking limits on the server then restores voluntary first come access', async () => {
      const s = await create(make(start + 15 * hour))
      await rules({ ...standard, advance: 1 })
      await run(partner, claim(s), 409)
      await rules(standard)
      await run(partner, claim(s))
      const a = claimed(await currentShift(s))[0]
      await run(manager, { op: 'release', ...ref(a), text: '' }, 403)
      await run(partner, { op: 'release', ...ref(a), text: 'first private release' })
      expect((await currentShift(s)).assignments[0]).toMatchObject({
        state: 'Released',
        late: false,
        remaining: 1,
      })
      expect(JSON.stringify(await db.auditEvent.findMany())).not.toContain('private-release')
      await run(manager, claim(s))
    })
    const offer = async (s: Shift, target?: User, swap?: string) => {
      const a = claimed(await currentShift(s))[0]
      await run(owner, { op: 'offer', ...ref(a), user: target?.id ?? null, swap: swap ?? null })
      return (await read(owner)).schedule.exchanges.find((o) => o.offeredId === a.id)!
    }
    const decide = (id: string, decision = 'Take', text = '') => ({ op: 'exchange', id, decision, text })
    it('retains both assignments until direct consent, then swaps atomically', async () => {
      const s = await create(make(start + 21 * hour)),
        b = await create(make(start + 24 * hour))
      await run(owner, claim(s))
      await run(partner, claim(b))
      const e = await offer(s, partner, claimed(await currentShift(b))[0].id)
      await run(manager, decide(e.id), 403)
      expect(claimed(await currentShift(s))[0].userId).toBe(owner.id)
      await run(partner, decide(e.id))
      expect(claimed(await currentShift(s))[0].userId).toBe(partner.id)
      expect(claimed(await currentShift(b))[0].userId).toBe(owner.id)
    })
    it('completes a team offer just once across simultaneous takers', async () => {
      const s = await create(make(start + 31 * hour))
      await run(owner, claim(s))
      const e = await offer(s)
      const results = await Promise.all([send(partner, decide(e.id)), send(manager, decide(e.id))])
      expect(results.map((r) => r.statusCode).sort()).toEqual([200, 409])
      expect(claimed(await currentShift(s))).toHaveLength(1)
    })
    it('routes conflicts to review and rolls back failed approval without losing the original holder', async () => {
      const s = await create(make(start + 35 * hour)),
        o = await create(make(s.start + hour))
      await run(owner, claim(s))
      await run(partner, claim(o))
      const e = await offer(s, partner)
      await run(partner, decide(e.id))
      await run(manager, decide(e.id, 'Approve', 'Exception'), 409)
      expect(claimed(await currentShift(s))[0].userId).toBe(owner.id)
      await run(partner, { op: 'release', ...ref(claimed(await currentShift(o))[0]), text: '' })
      await run(manager, decide(e.id, 'Approve'))
      expect(claimed(await currentShift(s))[0].userId).toBe(partner.id)
    })
    it('requires optional management consent and permits declining an offer', async () => {
      const s = await create(make(start + 40 * hour))
      await run(owner, claim(s))
      const e = await offer(s, partner)
      await run(partner, decide(e.id, 'Decline'))
      await rules({ ...standard, review: true })
      const second = await offer(s, partner)
      await run(partner, decide(second.id))
      await run(partner, decide(second.id, 'Approve'), 403)
      expect(claimed(await currentShift(s))[0].userId).toBe(owner.id)
      await run(manager, decide(second.id, 'Reject'))
      await rules(standard)
    })
    it('keeps proposals private, requests clarification and confirmation before publication', async () => {
      const data = make(start + 48 * hour)
      await run(manager, { op: 'propose', data, benefit: 'private-request' })
      expect(JSON.stringify(await read(partner))).not.toContain('private-request')
      const latest = async () => (await read(manager)).schedule.proposals[0]
      const reply = async (u: User, decision: string, extra = {}, code = 200) =>
        run(u, { op: 'respond', decision, ...ref(await latest()), text: 'Please check', ...extra }, code)
      await reply(owner, 'Clarify')
      await reply(manager, 'Reply')
      await reply(owner, 'Modify', { data: { ...data, capacity: 2 } })
      await reply(owner, 'Approve', {}, 409)
      await reply(manager, 'Confirm')
      await reply(owner, 'Approve')
      await reply(owner, 'First')
      const s = (await read(partner)).schedule.shifts.find((s) => s.title === data.title)!
      expect(claimed(s)).toHaveLength(0)
      await run(partner, claim(s), 409)
      await run(manager, { op: 'pass', ...ref(s) })
      await run(partner, claim(await currentShift(s)))
    })
    it('honors notification preferences, protects availability and never auto-assigns invitations', async () => {
      await run(manager, {
        op: 'availability',
        data: { ...initialPreferences, windows: 'private-window' },
      })
      await run(partner, { op: 'availability', data: { ...initialPreferences, news: false } })
      const s = await create(make(start + 53 * hour))
      expect(JSON.stringify(await read(partner))).not.toContain('private-window')
      expect((await read(partner)).notices.some((n) => n.message.includes(s.title + ' ·'))).toBe(false)
      await run(owner, { op: 'invite', ...ref(s), user: partner.id })
      expect(claimed(await currentShift(s))).toHaveLength(0)
      expect((await read(partner)).notices.some((n) => n.message.includes('Invitation for'))).toBe(true)
    })

    const open = async (u: User) => (await read(u)).entries.find((r) => r.userId === u.id && !r.end)!
    const byId = async (u: User, e: Entry) => (await read(u)).entries.find((r) => r.id === e.id)!
    const finish = async (u: User, r: Entry, reason = '') => {
      await run(u, { action: 'out', ...ref(r) })
      const stopped = await byId(u, r)
      await run(u, { action: 'summary', ...ref(stopped), summary: 'Printing', reason })
      return byId(u, r)
    }
    const relocate = async (s: Shift, from: number, until: number) => {
      await db.$transaction(async (tx) => {
        await tx.$executeRaw`UPDATE "Shift" SET start=to_timestamp(${from}/1000.0),"end"=to_timestamp(${until}/1000.0) WHERE id=${s.id}::uuid`
        await tx.$executeRaw`UPDATE "ShiftAssignment" SET start=to_timestamp(${from}/1000.0),"end"=to_timestamp(${until}/1000.0) WHERE "shiftId"=${s.id}::uuid`
      })
    }
    it('requires an unscheduled explanation, excludes pending work and routes to a reviewer', async () => {
      await run(partner, { action: 'in' })
      const r = await open(partner)
      expect(r.link?.assignmentId).toBeNull()
      await run(partner, { action: 'out', ...ref(r) })
      const cmd = { action: 'summary', ...ref(await byId(partner, r)), summary: 'Rush order' }
      await run(partner, cmd, 409)
      await run(partner, { ...cmd, reason: 'Unplanned delivery' })
      const e = await byId(manager, r)
      expect(e.state).toBe('Needs review')
      expect(totals([e], { from: 0, until: Infinity }, Date.now()).accepted).toBe(0)
      await run(manager, {
        action: 'decision',
        ...ref(e),
        decision: 'Accepted',
        requestId: e.requests[0].id,
        step: 0,
        reason: '',
      })
      expect((await byId(partner, r)).state).toBe('Accepted')
    })
    it('flags early arrival on explicit choice, counts repeated sessions and flags a late release', async () => {
      const s = await create(make(Date.now() + hour))
      await run(owner, claim(s))
      const a = claimed(await currentShift(s))[0]
      await run(manager, { action: 'in', assignment: a.id }, 409)
      await run(owner, { action: 'in', assignment: a.id })
      const r = await open(owner)
      expect(r.link?.variance).toBe('Early arrival')
      expect((await finish(owner, r)).state).toBe('Needs review')
      await relocate(s, Date.now() - 300000, Date.now() + hour)
      for (let n = 0; n < 2; n++) {
        await run(owner, { action: 'in' })
        const r = await open(owner)
        expect(r.link?.assignmentId).toBe(a.id)
        expect((await finish(owner, r)).state).toBe('Accepted')
      }
      await run(owner, { op: 'release', ...ref(a), text: 'private-release' })
      expect((await currentShift(s)).assignments[0]).toMatchObject({ late: true, state: 'Released' })
      expect(JSON.stringify(await read(partner))).not.toContain('private-release')
      expect((await read(manager)).notices.some((n) => n.message.includes('Staffing shortage'))).toBe(
        true,
      )
    })
    it('retains a paused timer at scheduled end and routes extended work and late arrival to review', async () => {
      const s = await create(make(Date.now() + hour))
      await run(owner, claim(s))
      await relocate(s, Date.now() - hour, Date.now() + 60000)
      await run(owner, { action: 'in' })
      const r = await open(owner)
      expect(r.link?.variance).toBe('Late arrival')
      await run(owner, { action: 'pause', ...ref(r) })
      await relocate(s, Date.now() - hour, Date.now() - 20 * 60000)
      const paused = await open(owner)
      expect(paused.flag).toBe('Reconcile')
      expect(paused.link?.marker).toBeTruthy()
      expect(paused.start).toBe(r.start)
      expect(paused.end).toBeNull()
      expect(totals([paused], { from: 0, until: Infinity }, Date.now()).eligible).toBe(0)
      await run(owner, {
        action: 'shiftEnd',
        ...ref(paused),
        answer: 'Extension',
        text: 'Finish print run',
      })
      expect((await open(owner)).link?.continuedAt).toBeTruthy()
      const submitted = await finish(owner, await open(owner), 'Confirmed actual departure')
      expect(submitted.link?.variance).toContain('Extended shift')
      expect(submitted.state).toBe('Needs review')
      expect(submitted.pauses).toHaveLength(1)
      expect(submitted.end!).toBeGreaterThan(submitted.link!.marker!)
      expect(
        (await read(manager)).notices.filter(
          (n) => n.message.includes('Shift ended.') && n.sessionId === r.id,
        ),
      ).toHaveLength(0)
    })
    it('supports earlier departure without erasing the actual stop', async () => {
      const s = await create(make(Date.now() + hour))
      await run(owner, claim(s))
      await relocate(s, Date.now() - 60000, Date.now() + 300000)
      await run(owner, { action: 'in' })
      const r = await open(owner)
      await run(owner, {
        action: 'shiftEnd',
        ...ref(r),
        answer: 'Earlier',
        end: r.start + 1,
        text: 'Private explanation',
        summary: 'Wrapped up',
      })
      const submitted = await byId(manager, r)
      expect(submitted.requests[0].proposed.end).toBe(r.start + 1)
      expect(submitted.end!).toBeGreaterThan(r.start + 1)
      expect(submitted.requests[0].reason).toBe('Private explanation')
      expect(submitted.requests[0].proposed.summary).toBe('Wrapped up')
      expect(JSON.stringify(await read(partner))).not.toContain('Private explanation')
      await run(owner, { op: 'cancel', ...ref(s) })
      expect((await byId(owner, r)).end).toBe(submitted.end)
    })
    it('requires management evidence for missed attendance and preserves decisions', async () => {
      const s = await create(make(Date.now() + hour))
      await run(manager, claim(s))
      await relocate(s, Date.now() - 5 * hour, Date.now() - 4 * hour)
      const a = claimed(await currentShift(s))[0]
      const cmd = { op: 'attendance', ...ref(a), status: 'Missed', text: 'Verified in person' }
      await run(partner, cmd, 403)
      await run(manager, { ...cmd, text: '' }, 400)
      await run(owner, cmd)
      expect(claimed(await currentShift(s))[0].reviews[0].text).toContain('Verified')
      expect(JSON.stringify(await read(partner))).not.toContain('Verified in person')
      await run(manager, { op: 'cancel', ...ref(s) }, 409)
      await expect(db.scheduleEvent.deleteMany()).rejects.toThrow()
    })
    it('expires an unanswered offer at start and preserves the claimant', async () => {
      const s = await create(make(Date.now() + hour))
      await run(owner, claim(s))
      const e = await offer(s, partner)
      await relocate(s, Date.now() - 500, Date.now() + hour)
      expect((await read(partner)).schedule.exchanges.find((r) => r.id === e.id)?.state).toBe('Expired')
      await run(partner, decide(e.id), 409)
      const a = claimed(await currentShift(s))[0]
      expect(a.userId).toBe(owner.id)
      await run(owner, { op: 'release', ...ref(a), text: '' })
    })
    it('enforces slot bounds and independent overlap constraints directly in PostgreSQL', async () => {
      const s = await create(make(start + 175 * hour))
      const o = await create(make(s.start + hour))
      const member = await db.membership.findUniqueOrThrow({ where: { userId: owner.id } })
      const insert = (shift: Shift, slot: number) =>
        db.$executeRaw`INSERT INTO "ShiftAssignment"(id,"memberId","shiftId",slot,start,"end") SELECT gen_random_uuid(),${member.id}::uuid,id,${slot},start,"end" FROM "Shift" WHERE id=${shift.id}::uuid`
      await expect(insert(s, 2)).rejects.toThrow()
      await run(owner, claim(s))
      await expect(insert(o, 1)).rejects.toThrow()
      expect(claimed(await currentShift(o))).toHaveLength(0)
    })
    it('deduplicates reminders and records continued work without assuming a stop', async () => {
      const s = await create(make(Date.now() + 600000))
      await run(owner, claim(s))
      const a = claimed(await currentShift(s))[0]
      await read(owner)
      const alerts = (await read(owner)).notices.filter((n) =>
        n.message.startsWith(s.title + ' · Starts'),
      )
      expect(alerts).toHaveLength(1)
      await relocate(s, Date.now() - 500, Date.now() + 60000)
      await run(owner, { action: 'in' })
      const r = await open(owner)
      await run(owner, { action: 'shiftEnd', ...ref(r), answer: 'Continue', text: '' })
      const live = await open(owner)
      expect(live.link?.continuedAt).toBeTruthy()
      expect(live.end).toBeNull()
      await finish(owner, live)
      await run(owner, { op: 'release', ...ref(a), text: '' })
    })
    it('releases future capacity on suspension and prevents further actions', async () => {
      const s = await create(make(start + 150 * hour))
      await run(partner, claim(s))
      const patch = await current().inject({
        url: '/api/admin/partners/' + partner.id,
        method: 'PATCH',
        headers: headers(owner),
        payload: { status: 'INACTIVE' },
      })
      expect(patch.statusCode).toBe(200)
      expect((await currentShift(s)).assignments[0].state).toBe('Released')
      expect((await send(partner, claim(s))).statusCode).toBe(401)
    })
  })
}
