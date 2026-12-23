import { randomUUID } from 'node:crypto'
import { describe, it, expect, beforeAll } from 'vitest'
import type { FastifyInstance } from 'fastify'
import { db, settings } from '../apps/api/src/config.js'
import { digest, token } from '../apps/api/src/security.js'
import { hour, type TimeData } from '../packages/shared/time.js'
import { claimed, type Definition } from '../packages/shared/schedule.js'
import { emptySpec, status, progress, type Task, type Spec } from '../packages/shared/tasks.js'

export function taskTests(current: () => FastifyInstance) {
  describe('Tasks in the existing business', () => {
    type User = { id: string; cookie: string }
    async function account(alias: string) {
      const { id } = await db.user.findUniqueOrThrow({ where: { email: alias + '@example.test' } })
      const raw = token()
      await db.session.create({
        data: { userId: id, digest: digest(raw), expiresAt: new Date(Date.now() + hour) },
      })
      return { id, cookie: 'revty_test_session=' + raw }
    }
    let owner: User, manager: User, a: User, b: User, category: string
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

    const time = async (u: User): Promise<TimeData> => {
      const result = await current().inject({ url: '/api/time', headers: headers(u) })
      expect(result.statusCode).toBe(200)
      return result.json()
    }
    const act = (u: User, input: object, status = 200, key: string = randomUUID()) =>
      post(u, '/api/time', { key, input }, status)
    const send = (u: User, command: object, status = 200, key?: string) =>
      act(u, { action: 'task', viewer: u.id, command }, status, key)
    const sched = (u: User, command: object) => act(u, { action: 'schedule', command })
    const ref = (v: { id: string; version: number }) => ({ id: v.id, version: v.version })
    const rows = async (u = owner) => (await time(u)).tasks.rows
    const get = async (id: string, u = owner) => (await rows(u)).find((v) => v.id === id)!
    const update = async (u: User, t: Task, op: string, data: object = {}, code = 200) =>
      send(u, { op, ...ref(await get(t.id)), ...data }, code)
    const finish = (u: User, t: Task, code = 200) => update(u, t, 'complete', { text: '' }, code)
    const dep = (t: Task, p: Task, code = 200, decision = 'Require', text = '') =>
      update(manager, t, 'dependency', { prior: p.id, decision, text }, code)
    let index = 0
    const d = (opt: Partial<Spec> = {}): Spec => ({
      ...emptySpec(category),
      kind: 'Individual',
      people: [a.id],
      title: 'Proofing ' + ++index,
      ...opt,
    })
    async function create(opt: Partial<Spec> = {}, publish = true) {
      const data = d(opt)
      await send(owner, { op: 'create', data, publish })
      return (await rows()).find((t) => t.title === data.title)!
    }
    const secret = randomUUID()
    beforeAll(async () => {
      owner = await account('owner')
      manager = await account('other')
      a = await account('manager')
      b = await account('partner')
      category = (await time(owner)).categories.find((c) => !c.archived)!.id
    })
    it('keeps draft and management notes out of team responses and ordinary audit', async () => {
      const t = await create({ notes: secret }, false)
      expect(await get(t.id, a)).toBeUndefined()
      await update(a, t, 'publish', {}, 403)
      await update(manager, t, 'publish')
      expect((await get(t.id, a)).notes).toBe('')
      expect(JSON.stringify(await time(a)).includes(secret)).toBe(false)
      expect(JSON.stringify(await db.auditEvent.findMany()).includes(secret)).toBe(false)
      await send(a, { op: 'create', data: d(), publish: true }, 403)
      await act(a, { action: 'task', viewer: owner.id, command: { op: 'publish', ...ref(t) } }, 403)
    })
    it('retires drafts privately and prevents accidental publication', async () => {
      const t = await create({ description: secret }, false)
      await update(owner, t, 'cancel', { text: 'Draft withdrawn' })
      expect((await get(t.id)).archivedAt).toBeTruthy()
      expect(await get(t.id, b)).toBeUndefined()
      await update(owner, t, 'publish', {}, 409)
    })
    it('withdraws an unanswered handover and keeps the original responsibility', async () => {
      const t = await create()
      await update(a, t, 'handover', {
        to: 'Available',
        text: 'Cover',
        remaining: 'Check',
        share: false,
      })
      const record = (await get(t.id)).records[0].id
      await update(b, t, 'answer', { record, decision: 'Withdrawn', text: 'No' }, 403)
      await update(a, t, 'answer', { record, decision: 'Withdrawn', text: 'Continuing' })
      await update(b, t, 'answer', { record, decision: 'Accepted', text: '' }, 409)
      await finish(a, t)
    })
    it('routes deadline and dependent alerts without private explanations or duplicate due reminders', async () => {
      const p = await create({ due: Date.now() + hour / 2, notes: secret }),
        q = await create({ priors: [p.id], people: [b.id] })
      await time(a)
      const alerts = (await time(a)).notices.filter(
        (n) => n.task === p.id && n.message.includes('within an hour'),
      )
      expect(alerts).toHaveLength(1)
      await update(b, p, 'notify', { target: 'Management' }, 403)
      await update(a, p, 'notify', { target: 'Dependents' })
      expect(
        (await time(b)).notices.some(
          (n) => n.task === q.id && n.message.includes('check a prerequisite'),
        ),
      ).toBe(true)
      await update(a, p, 'concern', { text: secret })
      expect(JSON.stringify(await time(b)).includes(secret)).toBe(false)
      await send(b, { op: 'alerts', enabled: false })
      const v = await create({ kind: 'Available', people: [] })
      expect((await time(b)).notices.some((n) => n.task === v.id)).toBe(false)
      await update(b, v, 'claim')
      expect((await time(b)).notices.some((n) => n.task === v.id)).toBe(true)
    })
    it('edits, reassigns and preserves previous responsibility', async () => {
      const t = await create()
      await update(manager, t, 'edit', { scope: 'One', data: d({ people: [b.id], priority: 'High' }) })
      const edited = await get(t.id)
      expect(edited.people).toEqual([b.id])
      expect(edited.priority).toBe('High')
      expect(await db.taskAssignment.count({ where: { taskId: t.id } })).toBe(2)
      await finish(a, t, 403)
      await finish(b, t)
      await update(owner, t, 'edit', { scope: 'One', data: d() }, 409)
    })
    it('serializes the final voluntary claim and rejects a second claim', async () => {
      const t = await create({ kind: 'Available', people: [] })
      const claim = (u: User) =>
        current().inject({
          url: '/api/time',
          method: 'POST',
          headers: headers(u),
          payload: {
            key: randomUUID(),
            input: { action: 'task', viewer: u.id, command: { op: 'claim', ...ref(t) } },
          },
        })
      expect((await Promise.all([claim(a), claim(b)])).map((r) => r.statusCode).sort()).toEqual([
        200, 409,
      ])
      const row = await get(t.id)
      expect(row.people).toHaveLength(1)
      await update(row.people.includes(a.id) ? a : b, row, 'claim', {}, 409)
    })
    it('serializes two final submissions and retains one verified completion', async () => {
      const task = await create({ kind: 'Shared', people: [a.id, b.id], review: 'Management' })
      const submit = (u: User) =>
        current().inject({
          url: '/api/time',
          method: 'POST',
          headers: headers(u),
          payload: {
            key: randomUUID(),
            input: { action: 'task', viewer: u.id, command: { op: 'complete', ...ref(task), text: '' } },
          },
        })
      expect((await Promise.all([submit(a), submit(b)])).map((v) => v.statusCode).sort()).toEqual([
        200, 409,
      ])
      const reviews = (await get(task.id)).records.filter((r) => r.kind === 'Verification')
      expect(reviews).toHaveLength(1)
      await update(owner, task, 'answer', { record: reviews[0].id, decision: 'Accepted', text: '' })
      expect((await get(task.id)).state).toBe('Completed')
    })
    it('accepts voluntary cover and returns the same work to management for reassignment', async () => {
      const t = await create()
      for (const [from, to, recipient] of [
        [a, 'Available', b],
        [b, 'Management', manager],
      ] as const) {
        await update(from, t, 'handover', { to, text: 'Need cover', remaining: 'Print', share: false })
        const r = (await get(t.id)).records.find((r) => r.kind === 'Handover' && r.state === 'Open')!
        await update(recipient, t, 'answer', { record: r.id, decision: 'Accepted', text: '' })
      }
      expect((await get(t.id)).people).toHaveLength(0)
      expect(status(await get(t.id), Date.now())).toBe('Unassigned')
      await update(manager, t, 'edit', { scope: 'One', data: d({ kind: 'Ongoing', people: [a.id] }) })
      await finish(a, t)
    })
    it('enforces overlapping exclusive windows and availability dates', async () => {
      const window = { earliest: Date.now() - hour, due: Date.now() + hour, exclusive: true }
      await create(window)
      const t = await create({ ...window, kind: 'Available', people: [] })
      await update(a, t, 'claim', {}, 409)
      const next = await create({ earliest: Date.now() + hour })
      await finish(a, next, 409)
    })
    it('records each person independently, preserves steps and completes the shared result once', async () => {
      const items = [
        { text: 'First', required: true },
        { text: 'Second', required: false },
        { text: 'Last', required: false },
      ]
      const options = { kind: 'Shared' as const, people: [a.id, b.id], items }
      const t = await create(options)
      await finish(a, t, 409)
      await update(a, t, 'step', { item: t.items[0].id, text: 'Ready' })
      await update(b, t, 'step', { item: t.items[1].id, text: '' })
      await update(manager, t, 'edit', { scope: 'One', data: d({ ...options, items: [] }) }, 409)
      expect(progress(await get(t.id))).toMatchObject({ done: 1, optional: 1, left: 0, percent: 67 })
      await update(a, t, 'partial', { text: 'Progress' })
      await finish(b, t)
      await finish(a, t, 409)
      const row = await get(t.id)
      expect(row.state).toBe('Completed')
      expect(new Set(row.records.map((r) => r.actorId)).size).toBe(2)
      await expect(db.taskEvent.deleteMany()).rejects.toThrow()
    })
    it('blocks self, duplicate and indirect cycles including concurrent opposite changes', async () => {
      const p = await create(),
        q = await create(),
        r = await create()
      await dep(p, p, 409)
      await dep(p, q)
      await dep(q, p, 409)
      await dep(p, q, 409)
      await dep(q, r)
      await dep(r, p, 409)
      const x = await create(),
        y = await create()
      const requireTask = (t: Task, prior: Task) =>
        current().inject({
          url: '/api/time',
          method: 'POST',
          headers: headers(owner),
          payload: {
            key: randomUUID(),
            input: {
              action: 'task',
              viewer: owner.id,
              command: { op: 'dependency', ...ref(t), prior: prior.id, decision: 'Require', text: '' },
            },
          },
        })
      expect(
        (await Promise.all([requireTask(x, y), requireTask(y, x)])).map((r) => r.statusCode).sort(),
      ).toEqual([200, 409])
    })
    it('waits for all parallel prerequisites, including verification, on multiple branches', async () => {
      const p = await create(),
        q = await create({ review: 'Management' }),
        priors = [p.id, q.id]
      const x = await create({ priors }),
        y = await create({ priors })
      await finish(a, p)
      await finish(a, q)
      await finish(a, x, 409)
      const v = (await get(q.id)).records.find((r) => r.kind === 'Verification')!
      await update(b, q, 'answer', { record: v.id, decision: 'Accepted', text: '' }, 403)
      await update(manager, q, 'answer', { record: v.id, decision: 'Accepted', text: '' })
      for (const t of [x, y]) expect((await get(t.id)).waitingAt).toBeNull()
      await finish(a, x)
      await update(manager, p, 'reopen', { text: 'Check changed order' })
      expect((await get(x.id)).flagged).toBe(true)
      expect((await get(x.id)).completedAt).toBeTruthy()
      expect((await get(y.id)).waitingAt).toBeTruthy()
      await finish(a, p)
      await update(manager, x, 'clear', { text: 'Verified again' })
      expect((await get(x.id)).flagged).toBe(false)
    })
    it('requires explained waivers and retains cancelled prerequisite status', async () => {
      const p = await create(),
        q = await create({ priors: [p.id] })
      await update(owner, p, 'cancel', { text: 'Changed requirements' })
      await finish(a, q, 409)
      await dep(q, p, 409, 'Waived')
      await update(a, q, 'dependency', { decision: 'Waived', text: 'Emergency', prior: p.id }, 403)
      await dep(q, p, 200, 'Waived', 'Reviewed replacement')
      await finish(a, q)
      expect((await get(p.id)).state).toBe('Cancelled')
      expect((await get(q.id)).edges[0]).toMatchObject({ deciderId: manager.id, state: 'Waived' })
      await update(owner, q, 'archive')
    })
    it('keeps independent review separate, records clarification and excludes the owner from self-verification', async () => {
      const t = await create({ people: [owner.id], review: 'Independent' })
      await finish(owner, t)
      const answer = async (u: User, decision: string, text: string, code = 200) =>
        update(
          u,
          t,
          'answer',
          { record: (await get(t.id)).records.find((r) => r.state === 'Open')!.id, decision, text },
          code,
        )
      await answer(owner, 'Accepted', '', 403)
      await answer(manager, 'Return', '', 409)
      await answer(manager, 'Clarification', 'Confirm dimensions')
      await finish(owner, t)
      await answer(manager, 'Return', 'Inspect the edges')
      await finish(owner, t)
      await answer(manager, 'Accepted', '')
      expect((await get(t.id)).state).toBe('Completed')
    })
    it('records multiple simultaneous obstacles without erasing a dependency or another block', async () => {
      const p = await create(),
        t = await create({ priors: [p.id], due: Date.now() - hour })
      for (const category of ['Customer', 'Supplier'])
        await update(a, t, 'block', { category, text: 'Awaiting answer', help: 'Please call' })
      await update(a, t, 'unavailable', { text: secret })
      expect(JSON.stringify(await time(b)).includes(secret)).toBe(false)
      const blocks = (await get(t.id)).records.filter((r) => r.kind === 'Block')
      for (const r of blocks) {
        expect(status(await get(t.id), Date.now())).toBe('Blocked')
        await update(owner, t, 'answer', { record: r.id, decision: 'Resolved', text: 'Received answer' })
      }
      expect(status(await get(t.id), Date.now())).toBe('Waiting on dependency')
      await finish(a, p)
      await finish(a, t)
    })
    it('offers assistance and confirms or disputes attribution without overwriting contributions', async () => {
      const t = await create()
      await update(a, t, 'help', { text: 'Please check' })
      const respond = (decision: string, id: string) =>
        update(b, t, 'answer', { record: id, decision, text: 'Explanation' })
      await respond('Volunteer', (await get(t.id)).records[0].id)
      await update(b, t, 'contribute', { text: 'Checked proofs' })
      for (const decision of ['Confirmed', 'Disputed']) {
        await update(a, t, 'attribute', { user: b.id, text: 'Assisted' })
        await respond(
          decision,
          (await get(t.id)).records.find((v) => v.kind === 'Attribution' && v.state === 'Open')!.id,
        )
      }
      const issue = (await get(t.id)).records.find((v) => v.kind === 'Concern')!
      expect((await get(t.id, a)).records.find((r) => r.id === issue.id)).toBeUndefined()
      await update(manager, t, 'answer', {
        decision: 'Resolved',
        record: issue.id,
        text: 'Clarified credit',
      })
    })
    it('retains identity, completed items and assignments through decline, clarification and voluntary acceptance', async () => {
      const t = await create({ items: [{ text: 'Prepare', required: true }] })
      await update(a, t, 'step', { item: t.items[0].id, text: 'Done' })
      for (const decision of ['Declined', 'Accepted']) {
        await update(a, t, 'handover', {
          to: 'Partner',
          recipient: b.id,
          text: 'Next team',
          remaining: 'Send',
          share: true,
        })
        const r = (await get(t.id)).records.find((v) => v.kind === 'Handover' && v.state === 'Open')!
        expect((await get(t.id)).people).toEqual([a.id])
        await update(owner, t, 'answer', { record: r.id, decision, text: '' }, 403)
        await update(b, t, 'answer', { record: r.id, decision: 'Clarification', text: 'When?' })
        await update(a, t, 'answer', { record: r.id, decision: 'Reply', text: 'This week' })
        await update(b, t, 'answer', { record: r.id, decision, text: 'Reviewed' })
      }
      const after = await get(t.id)
      expect(after.people).toEqual([b.id])
      expect(after.items[0].workerId).toBe(a.id)
      expect(await db.taskMessage.count({ where: { taskId: t.id } })).toBe(2)
      await finish(b, t)
    })

    it('binds recurring prerequisites by date across a month boundary and preserves earlier instances', async () => {
      const start = Date.parse('2030-01-31T15:00:00Z')
      const rule = { frequency: 'Daily', interval: 1, count: 3, until: null, days: [] }
      const first = d({ earliest: start }),
        second = d({ earliest: start + hour })
      await send(manager, {
        op: 'create',
        data: first,
        series: { rule, parents: [] },
        publish: true,
        save: true,
      })
      const src = (await time(manager)).tasks.templates.find((v) => v.kind === 'Series')!
      await send(owner, {
        op: 'create',
        data: second,
        series: { rule, parents: [src.id] },
        publish: true,
      })
      const list = await rows()
      const instances = list.filter((t) => t.title === second.title)
      expect(instances).toHaveLength(3)
      for (const t of instances) expect(list.find((v) => v.id === t.priors[0])?.ordinal).toBe(t.ordinal)
      expect((await time(a)).tasks.templates).toHaveLength(0)
      await send(owner, { op: 'generate', ...ref(src) }, 409)
      await send(manager, {
        op: 'template',
        ...ref(src),
        data: { ...first, minutes: 70 },
        series: { rule: { ...rule, count: 4 }, parents: [] },
      })
      const edited = (await time(owner)).tasks.templates.find((v) => v.id === src.id)!
      await send(manager, { op: 'generate', ...ref(edited) })
      await send(manager, { op: 'generate', ...ref(edited) }, 409)
      const after = (await rows()).filter((t) => t.templateId === src.id)
      expect(after).toHaveLength(4)
      expect(after.filter((v) => v.minutes === 70)).toHaveLength(1)
      await update(
        owner,
        after.find((v) => v.ordinal === 2)!,
        'edit',
        { data: { ...first, priority: 'High' }, scope: 'Following' },
      )
      expect(
        (await rows()).filter((t) => t.templateId === src.id && t.priority === 'High'),
      ).toHaveLength(2)
    })
    it('preserves a continuous session across tasks and clock-out with obstacles and incomplete work', async () => {
      const accepted = async () =>
        db.workSession.findMany({ where: { state: 'Accepted' }, orderBy: { id: 'asc' } })
      const before = await accepted()
      const t = await create(),
        q = await create()
      await act(b, { action: 'in', assignment: null })
      const active = async () => (await time(b)).entries.find((e) => !e.end && e.userId === b.id)!
      await act(b, {
        action: 'activity',
        ...ref(await active()),
        activity: { categoryId: category, text: 'Original activity', done: true, notes: secret },
      })
      const session = await active()
      const extra = {
        op: 'extra',
        title: 'Outside checklist',
        categoryId: category,
        text: 'Helped a visitor',
      }
      const key = randomUUID()
      await send(b, extra, 200, key)
      await send(b, extra, 409, key)
      const one = await create({ people: [b.id] }),
        two = await create({ people: [b.id] })
      await update(b, one, 'start')
      await finish(b, one)
      await update(b, two, 'block', { category: 'Supplier', text: 'Delayed', help: '' })
      const still = await active()
      expect(still.id).toBe(session.id)
      expect(still.start).toBe(session.start)
      expect(still.pauses).toEqual(session.pauses)
      expect(still.activities).toHaveLength(3)
      await act(b, { action: 'out', ...ref(still) })
      const stopped = (await time(b)).entries.find((e) => e.id === session.id)!
      expect(stopped.state).toBe('Summary required')
      for (const text of ['Original activity', 'Outside checklist', 'Helped a visitor', one.title])
        expect(stopped.summary.includes(text)).toBe(true)
      expect(stopped.summary.includes(secret)).toBe(false)
      const n = await db.workSession.count()
      await finish(a, t)
      await finish(a, q)
      expect(await db.workSession.count()).toBe(n)
      expect(await accepted()).toEqual(before)
    })
    it('reconciles per-person and shared shift duties on exchange, release and cancellation', async () => {
      const start = Date.now() + 8000 * hour
      const data: Definition = {
        title: 'Task coverage',
        start,
        end: start + hour,
        minimum: 1,
        capacity: 2,
        categories: [category],
        mode: 'Remote',
        location: 'Studio',
        description: '',
        responsibilities: 'Cover reception',
        equipment: '',
        instructions: '',
        notes: '',
        flexible: false,
        opens: null,
        deadline: null,
      }
      await sched(owner, {
        op: 'create',
        data,
        publish: true,
        duties: [
          { title: 'Once', every: false, required: true },
          { title: 'Per person', every: true, required: false },
        ],
      })
      const shift = async () => (await time(owner)).schedule.shifts.find((v) => v.title === data.title)!
      const s = await shift()
      await sched(a, { op: 'claim', ...ref(s) })
      const list = async () => (await rows()).filter((t) => t.shiftId === s.id)
      const shared = (await list()).find((v) => v.kind === 'Shift')!
      const follow = { ...data, title: 'Next coverage', start: start + 2 * hour, end: start + 3 * hour }
      await sched(owner, { op: 'create', data: follow, publish: true })
      const next = (await time(owner)).schedule.shifts.find((v) => v.title === follow.title)!
      await sched(b, { op: 'claim', ...ref(next) })
      const later = await create({ shiftId: next.id, people: [b.id], priors: [shared.id] })
      await finish(b, later, 409)
      const transfer = await create({ shiftId: s.id })
      await update(a, transfer, 'handover', {
        to: 'Shift',
        shift: next.id,
        text: 'Continue',
        remaining: 'Prepare',
        share: false,
      })
      await update(b, transfer, 'answer', {
        record: (await get(transfer.id)).records[0].id,
        decision: 'Accepted',
        text: '',
      })
      expect((await get(transfer.id)).shiftId).toBe(next.id)
      await finish(b, transfer)
      const individual = (await list()).find((v) => v.kind === 'Individual')!
      expect(shared.people).toEqual([a.id])
      await update(b, shared, 'discuss', { text: 'Denied' }, 403)
      await update(a, shared, 'discuss', { text: 'Working together' })
      expect(await db.taskMessage.count({ where: { taskId: shared.id } })).toBe(1)
      const personal = await create({ shiftId: s.id })
      await finish(a, individual)
      const first = claimed(await shift())[0]
      await sched(a, { op: 'offer', ...ref(first), user: b.id, swap: null })
      const offer = (await time(owner)).schedule.exchanges.find((e) => e.offeredId === first.id)!
      await sched(b, { op: 'exchange', id: offer.id, decision: 'Take', text: '' })
      expect((await get(individual.id)).people).toEqual([a.id])
      expect((await get(shared.id)).people).toEqual([b.id])
      expect((await get(personal.id)).people).toEqual([])
      await update(a, shared, 'discuss', { text: 'Removed' }, 403)
      await sched(b, { op: 'release', ...ref(claimed(await shift())[0]), text: '' })
      expect((await get(shared.id)).people).toHaveLength(0)
      const count = (await list()).length
      await sched(b, { op: 'claim', ...ref(await shift()) })
      expect(await list()).toHaveLength(count)
      expect((await list()).some((r) => r.kind === 'Individual' && r.people.includes(b.id))).toBe(true)
      await sched(manager, { op: 'cancel', ...ref(await shift()) })
      expect((await get(shared.id)).state).toBe('Cancelled')
      expect((await get(later.id)).waitingAt).toBeTruthy()
      expect((await get(individual.id)).state).toBe('Completed')
    })
    it('restricts designated reviewers, inactive accounts, former members and preserves historical work', async () => {
      await act(owner, { action: 'assign', userId: b.id, enabled: true })
      expect((await time(b)).members.find((v) => v.id === b.id)?.reviewer).toBe(true)
      const t = await create({ kind: 'Shared', people: [b.id, a.id] })
      await update(b, t, 'contribute', { text: 'Sample sorted' })
      await update(b, t, 'cancel', { text: 'Denied' }, 403)
      await modify(b, { status: 'INACTIVE' })
      await send(b, { op: 'claim', ...ref(t) }, 401)
      expect((await get(t.id)).people).toEqual([a.id])
      expect((await get(t.id)).records[0].actorId).toBe(b.id)
      await modify(b, { status: 'FORMER', reason: 'Leaving the studio' })
      const old = await account('partner')
      await send(old, { op: 'claim', ...ref(t) }, 401)
      expect((await get(t.id)).records[0].actorId).toBe(b.id)
    })
  })
}
