import { timeZone } from '../apps/api/src/time/core.js'
import { randomUUID } from 'node:crypto'
import { describe, it, expect, beforeAll } from 'vitest'
import type { FastifyInstance } from 'fastify'
import { db, settings } from '../apps/api/src/config.js'
import { digest, token } from '../apps/api/src/security.js'
import { hour, type TimeData } from '../packages/shared/time.js'
import { claimed, type Definition } from '../packages/shared/schedule.js'
import { webAddress, quietNow, type Inbox, type Page, type Report } from '../packages/shared/messages.js'

export function messageTests(current: () => FastifyInstance) {
  describe('Internal communications on the existing business', () => {
    type User = { id: string; cookie: string }
    async function account(alias: string) {
      const { id } = await db.user.findUniqueOrThrow({ where: { email: alias + '@example.test' } })
      const raw = token()
      await db.session.create({
        data: { userId: id, digest: digest(raw), expiresAt: new Date(Date.now() + hour) },
      })
      return { id, cookie: 'revty_test_session=' + raw }
    }
    let owner: User,
      manager: User,
      a: User,
      b: User,
      general: string,
      management: string,
      direct: string,
      group: string
    const headers = (u: User) => ({
      cookie: u.cookie,
      origin: settings.APP_ORIGIN,
      'x-revty': '1',
      'x-revty-viewer': u.id,
    })
    async function post<T>(u: User, url: string, payload: object, status = 200): Promise<T> {
      const r = await current().inject({
        url,
        method: url.includes('admin/') ? 'PATCH' : 'POST',
        headers: headers(u),
        payload,
      })
      expect(r.statusCode, url + ' ' + Object.keys(payload).join(',')).toBe(status)
      return r.json()
    }
    const modify = (u: User, fields: object) => post(owner, '/api/admin/partners/' + u.id, fields)
    const read = <T>(u: User, input: object, status = 200) =>
      post<T>(u, '/api/messages/read', input, status)
    const inbox = (u: User, status = 200) => read<Inbox>(u, { view: 'inbox' }, status)
    const page = (u: User, room: string, status = 200, opts = {}) =>
      read<Page>(u, { view: 'page', room, ...opts }, status)
    const search = (u: User, text: string, opts = {}) =>
      read<Page>(u, { view: 'search', text, type: '', ...opts })
    const reports = (u: User) => read<Report[]>(u, { view: 'reports' })
    const action = (u: User, command: object, status = 200, key: string = randomUUID()) =>
      post<{ room: string; duplicate: boolean }>(
        u,
        '/api/messages',
        { command, viewer: u.id, key },
        status,
      )
    const msg = (room: string, body: string, opts = {}) => ({
      action: 'send',
      room,
      body,
      mentions: [],
      ...opts,
    })
    const latest = async (u: User, room: string) => (await page(u, room)).posts[0]
    const card = async (u: User, room: string) => (await inbox(u)).rooms.find((r) => r.id === room)!
    const time = async (u: User): Promise<TimeData> =>
      (await current().inject({ url: '/api/time', headers: headers(u) })).json()
    const schedule = (u: User, command: object) =>
      post(u, '/api/time', { key: randomUUID(), input: { action: 'schedule', command } })
    const secret = randomUUID(),
      reason = randomUUID()
    beforeAll(async () => {
      owner = await account('owner')
      manager = await account('other')
      a = await account('manager')
      b = await account('partner')
    })
    it('blocks inactive and former accounts even with fresh cookies, then admits reactivated accounts', async () => {
      for (const u of [a, b]) {
        await inbox(u, 401)
        await action(u, { action: 'readAll' }, 401)
        await modify(u, { status: 'ACTIVE' })
      }
      a = await account('manager')
      b = await account('partner')
    })
    it('provisions one General under concurrent opens, restricts management and validates the session viewer', async () => {
      const [left, right] = await Promise.all([inbox(a), inbox(owner)])
      general = left.rooms.find((r) => r.kind === 'General')!.id
      management = right.rooms.find((r) => r.kind === 'Management')!.id
      expect(right.rooms.filter((r) => r.kind === 'General').map((r) => r.id)).toEqual([general])
      expect(left.rooms.some((r) => r.id === management)).toBe(false)
      await inbox({ ...a, id: owner.id }, 403)
      await post(
        a,
        '/api/messages',
        { key: randomUUID(), viewer: b.id, command: msg(general, 'Test') },
        403,
      )
      const signal = await read<Inbox>(a, { view: 'inbox', summary: true })
      expect(signal).not.toHaveProperty('rooms')
      expect(await read(a, { view: 'inbox', revision: signal.revision })).toHaveProperty(
        'unchanged',
        true,
      )
    })
    it('uses a single direct conversation even with simultaneous opposite initiators', async () => {
      const pair = await Promise.all([
        action(a, { action: 'direct', user: b.id }),
        action(b, { action: 'direct', user: a.id }),
      ])
      direct = pair[0].room
      expect(direct).toBe(pair[1].room)
      await action(a, { action: 'direct', user: a.id }, 403)
      await action(a, msg(direct, secret))
      for (const u of [owner, manager]) {
        await page(u, direct, 403)
        await action(u, msg(direct, 'Denied'), 403)
        expect(await card(u, direct)).toBeUndefined()
        expect((await search(u, secret)).posts).toHaveLength(0)
      }
    })
    it('serializes delivery, replays one request and rejects reuse with changed content', async () => {
      const key = randomUUID()
      const send = () => action(a, msg(direct, 'One copy'), 200, key)
      const results = await Promise.all([send(), send(), action(b, msg(direct, 'Second sender'))])
      expect(results.filter((r) => r.duplicate)).toHaveLength(1)
      await action(a, msg(direct, 'Changed'), 409, key)
      const list = (await page(b, direct)).posts
      expect(list).toHaveLength(3)
      expect(list.map((p) => p.seq)).toEqual(list.map((p) => p.seq).sort((x, y) => y - x))
      expect(await db.timeNotice.count({ where: { event: 'chat/' + direct, userId: b.id } })).toBe(1)
    })
    it('protects author edits, versions, reactions, mentions, replies and removed originals', async () => {
      const first = (await page(b, direct)).posts.at(-1)!
      const ref = { room: direct, message: first.id },
        edit = { ...ref, action: 'edit', body: 'Correction', version: 1 }
      await action(b, edit, 403)
      await action(a, edit)
      await action(a, edit, 409)
      await action(b, msg(direct, 'Not a member', { mentions: [owner.id] }), 403)
      await action(b, msg(general, 'Wrong room', { reply: first.id }), 403)
      await action(b, msg(direct, 'Thanks', { mentions: [a.id], reply: first.id }))
      const reply = await latest(a, direct)
      expect(reply.reply).toMatchObject({ preview: 'Correction' })
      expect(reply.mentions).toHaveLength(1)
      const react = { action: 'react', ...ref, emoji: '👍', enabled: true }
      await action(b, react)
      await action(b, react)
      await action(a, { action: 'pin', ...ref, enabled: true })
      expect((await page(a, direct)).pins[0]).toMatchObject({
        edited: true,
        reactions: [{ count: 1, mine: false }],
      })
      await action(b, { ...react, enabled: false })
      expect((await page(a, direct)).pins[0].reactions).toHaveLength(0)
      const remove = { ...ref, action: 'remove', version: 2, reason: '' }
      await action(b, remove, 403)
      await action(a, remove)
      expect((await latest(b, direct)).reply).toBe(false)
      expect((await page(a, direct)).posts.at(-1)).toMatchObject({ removed: true, body: '' })
      expect(await db.chatRevision.count({ where: { messageId: first.id } })).toBe(2)
    })
    it('enforces the edit window, safe links, size limits and nonempty submissions', async () => {
      const old = await db.$transaction(async (tx) => {
        await timeZone(tx)
        return tx.chatMessage.create({
          data: {
            roomId: general,
            authorId: a.id,
            body: 'Earlier',
            kind: 'Text',
            createdAt: new Date(Date.now() - 31 * 60000),
          },
        })
      })
      await action(
        a,
        { action: 'edit', room: general, message: old.id, version: 1, body: 'Rewritten' },
        409,
      )
      for (const v of ['  ', '\u200B', 'x'.repeat((await inbox(a)).limit + 1)])
        await action(a, msg(general, v), 400)
      for (const v of [
        'javascript:alert(1)',
        'https://user@example.test',
        'data:text/html,hello',
        '//example.test',
      ])
        expect(webAddress(v)).toBeNull()
      expect(webAddress('https://example.test')).toBe('https://example.test/')
    })
    it('keeps pins, mute, archive and read state personal and monotone', async () => {
      const pref = { action: 'preferences', room: direct, alerts: 'Muted', pinned: true, archived: true }
      await action(b, pref)
      await action(b, { action: 'readAll' })
      await action(a, msg(direct, 'New activity'))
      const cardB = await card(b, direct)
      expect(cardB).toMatchObject({ archived: true, pinned: true, unread: 1 })
      expect((await card(a, direct)).archived).toBe(false)
      expect(
        await db.timeNotice.count({ where: { userId: b.id, event: 'chat/' + direct, read: false } }),
      ).toBe(0)
      const mark = { action: 'read', room: direct, through: cardB.latest }
      await action(b, mark)
      await action(b, { ...mark, through: 1 })
      expect(await card(b, direct)).toMatchObject({ readThrough: cardB.latest, unread: 0 })
      await action(b, { ...pref, alerts: 'Mentions', archived: false })
      await action(a, msg(direct, 'Mention', { mentions: [b.id] }))
      expect(
        await db.timeNotice.count({ where: { userId: b.id, event: 'chat/' + direct, read: false } }),
      ).toBe(1)
      const quiet = { quietStart: 1320, quietEnd: 360, announcements: false }
      await action(b, { action: 'quiet', ...quiet })
      expect([1320, 0, 359, 360, 1200].map((t) => quietNow(quiet, t))).toEqual([
        true,
        true,
        true,
        false,
        false,
      ])
      await action(b, { action: 'quiet', quietStart: null, quietEnd: null, announcements: true })
    })
    it('excludes pre-admission posts, pins and quoted previews on add and readmission', async () => {
      group = (
        await action(a, { action: 'group', title: 'Press crew', description: 'Planning', users: [b.id] })
      ).room
      await action(a, msg(group, secret))
      const original = await latest(a, group)
      await action(a, { action: 'pin', room: group, message: original.id, enabled: true })
      const add = { action: 'add', room: group, user: manager.id }
      await action(b, add, 403)
      await action(a, add)
      await action(b, msg(group, 'Follow-up', { reply: original.id }))
      expect((await latest(manager, group)).reply).toBe(false)
      expect((await page(manager, group)).pins).toHaveLength(0)
      await page(manager, group, 403, { through: original.seq })
      await action(
        manager,
        { action: 'react', room: group, message: original.id, emoji: '👍', enabled: true },
        403,
      )
      expect((await search(manager, secret)).posts).toHaveLength(0)
      await action(a, { ...add, action: 'removeMember' })
      await page(manager, group, 403)
      await action(manager, msg(group, 'After removal'), 403)
      expect((await search(manager, 'Press crew')).posts).toHaveLength(0)
      expect(JSON.stringify(await time(manager)).includes(group)).toBe(false)
      await action(a, add)
      expect((await page(manager, group)).posts).toHaveLength(1)
    })
    it('transfers group control independently of business roles and handles departure', async () => {
      await action(a, { action: 'transfer', room: group, user: b.id })
      expect((await card(a, group)).admin).toBe(false)
      expect((await card(b, group)).admin).toBe(true)
      await page(b, management, 403)
      await action(b, { action: 'rename', room: group, title: 'Print crew', description: '' })
      await action(b, { action: 'leave', room: group })
      await page(b, group, 403)
      expect((await card(a, group)).admin).toBe(true)
      await modify(a, { status: 'INACTIVE' })
      await inbox(a, 401)
      expect((await card(manager, group)).admin).toBe(true)
      await modify(a, { status: 'ACTIVE' })
      a = await account('manager')
      await page(a, group, 403)
      await page(a, direct)
    })

    it('paginates and filters by sender, text, room title, type, business dates and cursor', async () => {
      await db.$transaction(async (tx) => {
        await timeZone(tx)
        return tx.chatMessage.createMany({
          data: Array.from({ length: 35 }, (_, i) => ({
            roomId: general,
            authorId: b.id,
            body: 'Index sample ' + i,
            kind: 'Text',
          })),
        })
      })
      const recent = await page(a, general)
      expect(recent.older).toBe(true)
      expect(recent.posts).toHaveLength(30)
      const before = recent.posts.at(-1)!.seq
      const older = await page(a, general, 200, { before })
      expect(older.posts.every((p) => p.seq < before)).toBe(true)
      expect((await search(a, 'sample', { room: general, before, sender: b.id })).posts).toHaveLength(5)
      expect(
        (
          await search(a, 'General', {
            type: 'General',
            sender: b.id,
            first: '2020-01-01',
            last: '2090-01-01',
          })
        ).posts,
      ).toHaveLength(30)
      expect((await search(a, 'sample', { last: '2001-02-03' })).posts).toHaveLength(0)
      expect((await search(a, '%', { room: general })).posts).toHaveLength(0)
    })
    const announcement = {
      title: 'Open studio',
      priority: 'Important',
      requiresAck: true,
      link: '/schedule',
      expiresAt: null,
    }
    const publish = {
      action: 'publish',
      announcement,
      audience: 'Company',
      body: 'Read the schedule',
      pinned: true,
    }
    it('distinguishes read state and receipts and requires fresh acknowledgment after revision', async () => {
      await action(a, publish, 403)
      const { room } = await action(manager, publish)
      const n = await latest(a, room)
      expect(n.announcement).toMatchObject({
        acknowledged: false,
        receipts: null,
        priority: 'Important',
      })
      await action(a, { action: 'readAll' })
      expect((await latest(a, room)).announcement?.acknowledged).toBe(false)
      const ack = { action: 'ack', room, message: n.id, version: 1 }
      await action(a, ack)
      await action(a, ack)
      expect((await latest(owner, room)).announcement?.receipts?.filter((v) => v.at)).toHaveLength(1)
      await action(owner, { ...ack, action: 'revise', body: 'New hours', announcement })
      await action(b, ack, 409)
      expect((await latest(a, room)).announcement).toMatchObject({
        acknowledged: false,
        history: [{ version: 1, body: publish.body }],
      })
      await action(a, { ...ack, version: 2 })
      expect(await db.chatReceipt.count({ where: { messageId: n.id } })).toBe(2)
    })
    it('blocks past publication and expired acknowledgment while retaining the bulletin', async () => {
      await action(
        owner,
        { ...publish, announcement: { ...announcement, expiresAt: Date.now() - 1 } },
        409,
      )
      const { room } = await action(owner, {
        ...publish,
        announcement: { ...announcement, expiresAt: Date.now() + hour },
      })
      const n = await latest(a, room)
      await db.$transaction(async (tx) => {
        await timeZone(tx)
        return tx.chatAnnouncement.update({
          where: { messageId: n.id },
          data: { expiresAt: new Date(Date.now() - hour) },
        })
      })
      await action(a, { action: 'ack', room, message: n.id, version: 1 }, 409)
      expect((await latest(b, room)).id).toBe(n.id)
    })
    it('revokes management history, announcements, search and saved links on demotion', async () => {
      const { room } = await action(owner, { ...publish, audience: 'Management', body: secret })
      await action(manager, msg(management, secret))
      await modify(manager, { role: 'PARTNER' })
      await page(manager, management, 403)
      await page(manager, room, 403)
      expect((await search(manager, secret)).posts).toHaveLength(0)
      expect((await inbox(manager)).rooms.some((r) => r.id === room || r.id === management)).toBe(false)
      await modify(manager, { role: 'MANAGER' })
      expect((await latest(manager, management)).body === secret).toBe(true)
    })
    it('isolates each recurring occurrence and follows assignment, takeover, release and cancellation', async () => {
      const start = Date.now() + hour * 5000
      const data: Definition = {
        title: 'Shift chat series',
        start,
        end: start + hour,
        capacity: 2,
        minimum: 1,
        categories: [(await time(owner)).categories.find((c) => !c.archived)!.id],
        mode: 'Remote',
        location: 'Studio',
        description: '',
        responsibilities: 'Coordination',
        instructions: '',
        equipment: '',
        notes: '',
        flexible: false,
        opens: null,
        deadline: null,
      }
      await schedule(owner, {
        op: 'create',
        data,
        publish: true,
        rule: { frequency: 'Weekly', days: [], count: 2, until: null, interval: 1 },
      })
      const all = async () => (await time(owner)).schedule.shifts.filter((s) => s.title === data.title)
      const [one, two] = await all()
      const current = async () => (await all()).find((s) => s.id === one.id)!
      const ref = (s: { id: string; version: number }) => ({ id: s.id, version: s.version })
      const open = { action: 'shift', shift: one.id }
      const { room } = await action(owner, open)
      const news = (await action(manager, { ...publish, audience: 'Shift', shift: one.id })).room
      await action(manager, msg(room, 'Prepare handover', { handover: true }))
      await page(b, room, 403)
      await schedule(a, { op: 'claim', ...ref(one) })
      expect((await action(a, open)).room).toBe(room)
      expect((await latest(a, room)).kind).toBe('Handover')
      await action(a, { ...open, shift: two.id }, 403)
      await page(a, news)
      const slot = claimed(await current())[0]
      const count = await db.shiftWork.count()
      await action(a, msg(room, 'Can you cover?'))
      expect(await db.shiftWork.count()).toBe(count)
      expect(claimed(await current())[0].id).toBe(slot.id)
      await schedule(a, { op: 'offer', ...ref(slot), user: b.id, swap: null })
      const offer = (await time(owner)).schedule.exchanges.find((e) => e.offeredId === slot.id)!
      await schedule(b, { op: 'exchange', id: offer.id, decision: 'Take', text: reason })
      await page(a, room, 403)
      await page(a, news, 403)
      await page(b, news)
      expect(JSON.stringify(await inbox(b)).includes(reason)).toBe(false)
      await schedule(a, { op: 'claim', ...ref(await current()) })
      const second = claimed(await current()).find((v) => v.userId === b.id)!
      await schedule(b, { op: 'release', ...ref(second), text: reason })
      await page(b, room, 403)
      await schedule(manager, { op: 'cancel', ...ref(await current()) })
      expect((await card(a, room)).shift?.cancelled).toBe(true)
      await action(a, msg(room, 'Cancelled'), 403)
      await page(b, room, 403)
    })
    it('retains completed assignments and keeps their attendance and time history separate', async () => {
      const shift = (await time(owner)).schedule.shifts.find(
        (s) => s.title === 'Shift chat series' && s.state === 'Published',
      )!
      const u = b
      await schedule(u, { op: 'claim', id: shift.id, version: shift.version })
      // Move only the disposable occurrence and its booking into the past.
      await db.$transaction(async (tx) => {
        await tx.$executeRaw`UPDATE "Shift" SET start=now()-interval '80 days',"end"=now()-interval '80 days'+interval '1 hour' WHERE id=${shift.id}::uuid`
        await tx.$executeRaw`UPDATE "ShiftAssignment" SET start=now()-interval '80 days',"end"=now()-interval '80 days'+interval '1 hour' WHERE "shiftId"=${shift.id}::uuid`
      })
      const counts = () =>
        Promise.all([
          db.workSession.count(),
          db.clockEvent.count(),
          db.shiftWork.count(),
          db.scheduleEvent.count(),
        ])
      const before = await counts()
      const { room } = await action(u, { action: 'shift', shift: shift.id })
      await action(u, msg(room, 'End of shift summary', { handover: true }))
      expect((await latest(manager, room)).kind).toBe('Handover')
      expect(await counts()).toEqual(before)
    })
    it('limits disclosure to reported evidence, allows clarification and protects retained material', async () => {
      const evidence = randomUUID()
      await action(a, msg(direct, evidence))
      const n = await latest(b, direct)
      const ref = { room: direct, message: n.id, version: 1 }
      await action(b, { action: 'report', ...ref, category: 'Spam', explanation: '' }, 400)
      await action(b, { action: 'report', ...ref, category: 'Spam', explanation: reason })
      await action(a, { action: 'remove', ...ref, reason: '' })
      const review = (await reports(owner)).find((r) => r.evidence === evidence)!
      expect(review.privateRoom).toBe(true)
      expect(JSON.stringify(review).includes(secret)).toBe(false)
      expect((await reports(a)).length).toBe(0)
      const decision = {
        action: 'review',
        report: review.id,
        decision: 'Clarification',
        version: 1,
        explanation: 'Explain the issue',
      }
      await action(a, decision, 403)
      await action(b, decision, 403)
      await action(manager, { ...decision, decision: 'Removed' }, 403)
      await action(manager, decision)
      await action(b, { ...decision, decision: 'Reply', version: 2 })
      await action(owner, { ...decision, decision: 'Escalated', version: 3 })
      await action(manager, { ...decision, decision: 'Resolved', version: 4 })
      expect((await reports(b))[0].steps.some((d) => d.action === 'Escalated')).toBe(false)
      expect((await reports(owner))[0].status).toBe('Resolved')
      await expect(db.chatDecision.deleteMany()).rejects.toThrow()
    })
    it('requires an independent reviewer and a reason for shared removal', async () => {
      await action(owner, msg(general, 'Operational information'))
      const n = await latest(manager, general)
      const ref = { message: n.id, room: general, version: 1 }
      await action(manager, { action: 'remove', ...ref, reason: '' }, 409)
      await action(manager, { action: 'report', ...ref, category: 'Other', explanation: reason })
      const r = (await reports(manager)).find((v) => !v.reviewer)!
      expect(r.waiting).toBe(true)
      const cmd = {
        action: 'review',
        report: r.id,
        version: 1,
        decision: 'Removed',
        explanation: reason,
      }
      await action(owner, cmd, 403)
      await action(manager, cmd, 403)
      await modify(a, { role: 'MANAGER' })
      await action(a, cmd)
      expect((await latest(b, general)).removed).toBe(true)
      await modify(a, { role: 'PARTNER' })
    })
    it('keeps ordinary notices and audit free of message text and report explanations', async () => {
      const raw = JSON.stringify([await db.auditEvent.findMany(), await db.timeNotice.findMany()])
      for (const v of [secret, reason]) expect(raw.includes(v)).toBe(false)
    })
    it('rejects expired sessions and throttles new mutations while allowing safe retries', async () => {
      const key = randomUUID(),
        cmd = msg(general, 'Final update')
      await action(owner, cmd, 200, key)
      await db.chatCommand.createMany({
        data: Array.from({ length: 100 }, () => ({
          userId: owner.id,
          requestId: randomUUID(),
          fingerprint: digest(randomUUID()),
          result: '',
        })),
      })
      await action(owner, cmd, 429)
      expect((await action(owner, cmd, 200, key)).duplicate).toBe(true)
      await db.session.updateMany({ where: { userId: a.id }, data: { expiresAt: new Date(0) } })
      await page(a, direct, 401)
    })
  })
}
