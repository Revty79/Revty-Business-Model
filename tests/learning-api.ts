import {
  blank,
  unrestricted,
  vacant,
  type Kind,
  type Content,
  type Access,
  type Revision,
} from '../packages/shared/learning.js'
import { randomUUID } from 'node:crypto'
import { describe, it, expect, beforeAll } from 'vitest'
import type { FastifyInstance } from 'fastify'
import { db, settings } from '../apps/api/src/config.js'
import { digest, token } from '../apps/api/src/security.js'
import { hour, type TimeData } from '../packages/shared/time.js'
import { claimed, type Definition } from '../packages/shared/schedule.js'
import { emptySpec, type Task, type Spec } from '../packages/shared/tasks.js'

export function trainingTests(current: () => FastifyInstance) {
  describe('Learning and responsibility review', () => {
    type User = { id: string; cookie: string }
    async function account(alias: string) {
      const { id } = await db.user.findUniqueOrThrow({ where: { email: alias + '@example.test' } })
      const raw = token()
      await db.session.create({
        data: { userId: id, digest: digest(raw), expiresAt: new Date(Date.now() + hour) },
      })
      return { id, cookie: 'revty_test_session=' + raw }
    }
    let owner: User, manager: User, a: User, category: string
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
      expect(r.statusCode, url + ' ' + (r.statusCode !== status ? r.body.slice(0, 120) : '')).toBe(
        status,
      )
      return r.json()
    }

    const time = async (u: User): Promise<TimeData> => {
      const result = await current().inject({ url: '/api/time', headers: headers(u) })
      expect(result.statusCode).toBe(200)
      return result.json()
    }
    const act = (u: User, input: object, status = 200, key: string = randomUUID()) =>
      post(u, '/api/time', { key, input }, status)
    const send = (u: User, command: object, status = 200, key?: string) =>
      act(u, { action: 'task', viewer: u.id, command }, status, key)
    const sched = (u: User, command: object, code = 200) => act(u, { action: 'schedule', command }, code)
    const ref = (v: { id: string; version: number }) => ({ id: v.id, version: v.version })
    const rows = async (u = owner) => (await time(u)).tasks.rows
    const get = async (id: string, u = owner) => (await rows(u)).find((v) => v.id === id)!
    const update = async (u: User, t: Task, op: string, data: object = {}, code = 200) =>
      send(u, { op, ...ref(await get(t.id)), ...data }, code)
    let index = 0
    const d = (opt: Partial<Spec> = {}): Spec => ({
      ...emptySpec(category),
      kind: 'Individual',
      people: [a.id],
      title: 'Teaching ' + ++index,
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

      category = (await time(owner)).categories.find((c) => !c.archived)!.id
    })

    const learn = (u: User, command: object, code = 200) =>
      act(u, { action: 'learn', viewer: u.id, command }, code)
    const info = async (u = owner) => (await time(u)).training
    const item = async (title: string, u = owner) =>
      (await info(u)).items.find((i) => i.history[0].data.title === title)
    const save = (kind: Kind, title: string, fields: Partial<Content> = {}) => ({
      op: 'save',
      kind,
      data: { ...blank(), title, ...fields },
      stage: 'Published',
      reason: 'Studio test update',
      change: 'Minor clarification',
      version: 0,
    })
    const publish = async (kind: Kind, title: string, fields: Partial<Content> = {}) => {
      await learn(owner, save(kind, title, fields))
      return (await item(title))!.current!
    }
    const fact = async (u: User, kind: string, v?: Revision) =>
      (await info(u)).facts.find(
        (f) => f.kind === kind && f.userId === u.id && (!v || v.id === f.revisionId),
      )!
    const decide = (record: string) => ({
      op: 'decide',
      record,
      accepted: true,
      feedback: 'Reviewed independently',
      privateNote: secret,
      results: [true],
    })
    const external = (v: Revision) => ({
      op: 'request',
      revision: v.id,
      issuer: 'Fictional school',
      reference: secret,
      text: 'Verified externally',
      date: '2025-01-01',
      until: '',
      external: true,
    })
    const lessons = (manual = false) => [
      {
        title: 'First',
        body: 'Compare code',
        exercise: '',
        reading: [],
        questions: [
          {
            type: manual ? ('Written response' as const) : ('Single choice' as const),
            prompt: 'Choose code',
            options: manual ? [] : ['A', 'B'],
            correct: manual ? [] : [1],
            required: true,
            explanation: 'Private answer explanation',
          },
        ],
      },
    ]
    const submit = (v: Revision, answers: (number[] | string)[], index = 0) => ({
      op: 'submit',
      revision: v.id,
      index,
      answers,
      text: '',
    })
    const accepted = () =>
      db.workSession.findMany({ where: { state: 'Accepted' }, orderBy: { id: 'asc' } })
    const standing = async (v: Revision, u = a) =>
      (await info(u)).standing.find((s) => s.id === v.itemId && s.userId === u.id)!
    const rule = (v: Revision) => ({
      ...unrestricted(),
      reason: 'Special equipment',
      required: [v.itemId],
    })
    let offset = 8200
    const shift = async (access?: Access, capacity = 1) => {
      const start = Date.now() + (offset += 26) * hour
      const data: Definition = {
        title: 'Shift ' + offset,
        start,
        end: start + hour,
        minimum: 1,
        capacity,
        categories: [category],
        mode: 'Remote',
        location: 'Studio',
        description: '',
        responsibilities: 'Proofing',
        equipment: '',
        instructions: '',
        notes: '',
        flexible: false,
        opens: null,
        deadline: null,
        access,
      }
      await sched(owner, { op: 'create', data, publish: true })
      return async () => (await time(owner)).schedule.shifts.find((s) => s.title === data.title)!
    }
    it('protects draft and restricted search data and checks management and link permissions', async () => {
      const x = save('Article', 'Private instruction', { description: secret })
      await learn(a, x, 403)
      await learn(manager, { ...x, stage: 'Draft' })
      expect(JSON.stringify(await info(a))).not.toContain(secret)
      await learn(owner, {
        ...x,
        ...ref((await item(x.data.title))!),
        data: { ...x.data, restricted: true },
      })
      expect(await item(x.data.title, a)).toBeUndefined()
      await learn(a, { op: 'view', revision: (await item(x.data.title))!.current!.id }, 403)
      await learn(
        manager,
        save('Article', 'Bad link', {
          blocks: [{ type: 'Link', href: 'javascript:alert(1)', text: 'Link' }],
        }),
        409,
      )
    })
    it('preserves bookmarks, suggestions and version-specific reading across a material update', async () => {
      const v = await publish('Procedure', 'Packet checks', { ack: true })
      for (const op of ['view', 'bookmark', 'ack']) await learn(a, { op, revision: v.id })
      await learn(a, {
        op: 'suggest',
        revision: v.id,
        text: 'Improve',
        replacement: 'New step',
        explanation: 'Missing check',
      })
      const suggestion = await fact(a, 'Suggestion', v)
      await learn(manager, {
        op: 'outcome',
        record: suggestion.id,
        state: 'Draft created',
        text: 'Review edit',
      })
      expect((await item(v.data.title, a))!.history).toHaveLength(1)
      const next = {
        ...save('Procedure', v.data.title),
        change: 'Acknowledgment required',
        id: v.itemId,
        version: 2,
      }
      await learn(owner, next)
      await learn(owner, next, 409)
      const after = (await item(v.data.title, a))!
      expect(after.history.map((r) => r.number)).toEqual([3, 1])
      expect((await fact(a, 'Bookmark')).state).toBe('On')
      expect((await fact(a, 'Acknowledgment')).revisionId).toBe(v.id)
      await learn(a, { op: 'ack', revision: after.current!.id })
      await learn(a, { op: 'ack', revision: after.current!.id }, 409)
      await learn(owner, { ...next, version: 3, restore: v.id })
      expect((await item(v.data.title))!.current!.number).toBe(4)
    })
    it('rejects circular and missing prerequisites and keeps server answer keys confidential', async () => {
      const v = await publish('Course', 'Introduction', { modules: lessons() })
      const w = await publish('Course', 'Handling', { modules: lessons(), prerequisites: [v.itemId] })
      await learn(a, { op: 'enroll', revision: w.id }, 409)
      await learn(
        owner,
        {
          ...save('Course', v.data.title, { modules: lessons(), prerequisites: [w.itemId] }),
          id: v.itemId,
          version: 1,
        },
        409,
      )
      for (const u of [a, manager, owner]) {
        const q = (await item(v.data.title, u))!.current!.data.modules[0].questions[0]
        expect(q.correct).toEqual([])
        expect(q.explanation).toBe('')
      }
    })
    let auth: Revision, course: Revision
    it('grades failed, repeated and sequential attempts, awards internal credentials and leaves time intact', async () => {
      const before = await accepted(),
        n = await db.workSession.count()
      course = await publish('Course', 'Console controls', {
        modules: [...lessons(), { ...lessons()[0], title: 'Finish', questions: [] }],
      })
      auth = await publish('Qualification', 'Console', {
        automatic: true,
        prerequisites: [course.itemId],
      })
      await learn(a, { op: 'enroll', revision: course.id })
      await learn(a, submit(course, [], 1), 409)
      await learn(a, submit(course, [[0]]))
      expect((await fact(a, 'Attempt', course)).state).toBe('Practice needed')
      expect((await standing(auth)).valid).toBe(false)
      await learn(a, submit(course, [[1]]))
      expect((await fact(a, 'Module', course)).data.index).toBe(0)
      await learn(a, submit(course, [], 1))
      expect((await standing(auth)).valid).toBe(true)
      await learn(a, submit(course, [], 1), 409)
      expect(await accepted()).toEqual(before)
      expect(await db.workSession.count()).toBe(n)
    })
    it('prevents self-verification, protects private notes and requires external evidence', async () => {
      const ext = await publish('Qualification', 'Courier', { credential: 'External certification' })
      await learn(owner, { ...external(ext), external: false }, 409)
      await learn(owner, external(ext))
      const req = await fact(owner, 'Request', ext)
      expect(JSON.stringify(await info(a))).not.toContain(secret)
      await learn(owner, decide(req.id), 403)
      await learn(a, decide(req.id), 403)
      await learn(manager, decide(req.id))
      expect((await standing(ext, owner)).valid).toBe(true)
      await learn(manager, decide(req.id), 409)
      expect(JSON.stringify(await db.auditEvent.findMany())).not.toContain(secret)
    })
    it('restricts a peer reviewer to the specified pending assessment and keeps confidential feedback private', async () => {
      const v = await publish('Course', 'Peer assessment', {
        modules: lessons(true),
        reviewerSkill: auth.itemId,
      })
      await learn(owner, { op: 'enroll', revision: v.id })
      await learn(owner, submit(v, ['Written example']))
      const f = await fact(owner, 'Attempt', v)
      await learn(manager, decide(f.id), 403)
      expect((await info(a)).facts.some((r) => r.id === f.id)).toBe(false)
      const grant = { op: 'reviewer', revision: v.id, user: a.id, enabled: true }
      await learn(manager, grant, 403)
      await learn(owner, grant)
      expect((await info(a)).facts.some((r) => r.id === f.id)).toBe(true)
      await learn(a, decide(f.id))
      expect((await fact(owner, 'Completion', v)).revisionId).toBe(v.id)
      expect(JSON.stringify(await info(a))).not.toContain(secret)
      await learn(owner, { ...grant, enabled: false })
    })
    it('requires independent observation of every practical step and supports documented initial verification', async () => {
      const v = await publish('Qualification', 'Demonstrator', { practical: ['Match codes'] })
      await learn(manager, external(v))
      await learn(owner, decide((await fact(manager, 'Request', v)).id))
      await learn(a, { ...external(v), issuer: '', reference: '', external: false, date: '' })
      const req = await fact(a, 'Request', v)
      await learn(owner, decide(req.id), 403)
      await learn(manager, { ...decide(req.id), results: [false] }, 409)
      await learn(manager, decide(req.id))
      expect((await standing(v)).valid).toBe(true)
      expect((await fact(a, 'Evaluation', v)).data.privateNote).toBeUndefined()
    })
    it('keeps ordinary positions open and enforces explicit restrictions on invitations, claims and exchanges including owners', async () => {
      const open = await shift(),
        free = await open()
      expect((await info(a)).gates[free.id]).toBeUndefined()
      await sched(owner, { op: 'claim', ...ref(free) })
      const read = await shift(rule(auth)),
        s = await read()
      await sched(owner, { op: 'invite', ...ref(s), user: manager.id }, 409)
      await sched(owner, { op: 'claim', ...ref(s) }, 409)
      await sched(a, { op: 'claim', ...ref(s) })
      const mine = claimed(await read())[0]
      await sched(a, { op: 'offer', ...ref(mine), user: null, swap: null })
      const exchange = (await time(owner)).schedule.exchanges.find((v) => v.offeredId === mine.id)!
      await sched(manager, { op: 'exchange', id: exchange.id, decision: 'Take', text: '' }, 409)
      expect(claimed(await read())[0].userId).toBe(a.id)
    })
    it('limits restrictions to the selected responsibility and rechecks supervision on release', async () => {
      const access = {
        ...unrestricted(),
        reason: 'Console demonstration',
        positions: [
          { ...vacant(1), required: [auth.itemId] },
          {
            ...vacant(2),
            mode: 'Supervised training' as const,
            supervisor: a.id,
            supervisorSkill: auth.itemId,
          },
        ],
      }
      const read = await shift(access, 3)
      const claim = async (u: User, slot: number, code = 200) =>
        sched(u, { op: 'claim', ...ref(await read()), slot }, code)
      await claim(manager, 1, 409)
      await claim(manager, 2, 409)
      await claim(owner, 3)
      await claim(a, 1)
      await claim(manager, 2)
      await sched(a, {
        op: 'release',
        ...ref(claimed(await read()).find((r) => r.userId === a.id)!),
        text: 'Unavailable',
      })
      expect((await info(manager)).gates[(await read()).id].find((g) => g.slot === 2)?.allowed).toBe(
        false,
      )
    })
    it('checks task assignments, task claiming and handover acceptance on the server', async () => {
      const access = rule(auth)
      await send(owner, { op: 'create', data: d({ access, people: [owner.id] }), publish: true }, 409)
      const t = await create({ access, kind: 'Available', people: [] })
      await update(manager, t, 'claim', {}, 409)
      await update(a, t, 'claim')
      await update(a, t, 'handover', {
        to: 'Available',
        text: 'Need cover',
        remaining: 'Print',
        share: false,
      })
      const f = (await get(t.id)).records.find((r) => r.kind === 'Handover')!
      await update(manager, t, 'answer', { record: f.id, decision: 'Accepted', text: '' }, 409)
      expect((await get(t.id)).people).toEqual([a.id])
    })
    it('shares skills voluntarily and keeps joint arrangements private, consensual and separate from time', async () => {
      const peer = (intent: string, extra: object = {}) => ({
        op: 'peer',
        intent,
        text: 'Practice proofing',
        ...extra,
      })
      await learn(manager, peer('Share'))
      expect((await info(a)).facts.some((f) => f.kind === 'Skills')).toBe(true)
      await learn(a, peer('Request', { at: Date.now() + 1500, user: manager.id }))
      const root = await fact(manager, 'Peer')
      expect((await info(owner)).facts.some((f) => f.id === root.id)).toBe(false)
      await learn(a, peer('Accept', { parent: root.id }), 403)
      await learn(manager, peer('Accept', { parent: root.id }))
      await learn(a, peer('Record', { parent: root.id }), 409)
      await learn(manager, peer('Withdraw'))
      expect((await info(a)).facts.some((f) => f.kind === 'Skills')).toBe(false)
      await new Promise((resolve) => setTimeout(resolve, 1550))
      for (const u of [a, manager]) {
        if (!(await time(u)).entries.some((e) => !e.end && e.userId === u.id))
          await act(u, { action: 'in', assignment: null })
        const current = async () => (await time(u)).entries.find((e) => !e.end && e.userId === u.id)!
        const clock = await current()
        await learn(u, peer('Record', { parent: root.id }))
        await learn(u, peer('Record', { parent: root.id }), 409)
        await learn(u, { op: 'activity', revision: course.id, text: 'Sample console' })
        expect((await current()).id).toBe(clock.id)
        await act(u, { action: 'out', ...ref(await current()) })
        expect((await time(u)).entries.find((e) => e.id === clock.id)?.summary).toContain(
          u === a ? 'Learning' : 'Teaching',
        )
      }
    })
    for (const mode of ['None', 'Selected', 'All'])
      it(
        'reopens with ' + mode + ' while preserving checks, handovers, completed work and dependencies',
        async () => {
          const read = await shift(),
            shiftId = (await read()).id
          await sched(a, { op: 'claim', ...ref(await read()) })
          const done = await create({ shiftId })
          await update(a, done, 'complete', { text: 'Done' })
          const one = await create({
            shiftId,
            priors: [done.id],
            items: [
              { text: 'First', required: true },
              { text: 'Second', required: true },
            ],
          })
          await update(a, one, 'step', { item: one.items[0].id, text: 'Verified' })
          await update(a, one, 'contribute', { text: 'First step recorded' })
          await update(a, one, 'handover', {
            to: 'Available',
            text: 'Leaving',
            remaining: 'Second',
            share: false,
          })
          const two = await create({ shiftId }),
            independent = await create({ shiftId })
          await update(owner, independent, 'cancel', { text: 'Replaced' })
          await sched(manager, { op: 'cancel', ...ref(await read()) })
          const v = (await info()).restoration[shiftId]
          const versions = Object.fromEntries(v.map((r) => [r.id, r.version]))
          const command = {
            op: 'reopen',
            ...ref(await read()),
            restoration: { mode, versions, ids: mode === 'Selected' ? [one.id] : [], reason: '' },
          }
          if (mode === 'Selected') {
            await sched(
              owner,
              { ...command, restoration: { ...command.restoration, ids: [independent.id] } },
              409,
            )
            await sched(
              owner,
              { ...command, restoration: { ...command.restoration, versions: {} } },
              409,
            )
          }
          const before = await accepted(),
            n = await db.task.count()
          const start = () =>
            current().inject({
              url: '/api/time',
              method: 'POST',
              headers: headers(owner),
              payload: { key: randomUUID(), input: { action: 'schedule', command } },
            })
          expect((await Promise.all([start(), start()])).map((r) => r.statusCode).sort()).toEqual([
            200, 409,
          ])
          const r = await get(one.id)
          expect(r.state === 'Cancelled').toBe(mode === 'None')
          expect(r.items[0].workerId).toBe(a.id)
          expect(r.records.some((f) => f.kind === 'Handover')).toBe(true)
          expect(r.records.some((f) => f.kind === 'Contribution')).toBe(true)
          expect(r.priors).toContain(done.id)
          expect(r.people).toHaveLength(0)
          expect((await get(done.id)).state).toBe('Completed')
          expect((await get(two.id)).state === 'Cancelled').toBe(mode !== 'All')
          expect((await get(independent.id)).state).toBe('Cancelled')
          expect(claimed(await read())).toHaveLength(0)
          expect(await db.task.count()).toBe(n)
          expect(await accepted()).toEqual(before)
        },
      )
    it('validates oversight on active task positions and records practice separately from sign-off', async () => {
      const access = {
        ...unrestricted(),
        reason: 'Equipment practice',
        positions: [
          { ...vacant(1), required: [auth.itemId] },
          {
            ...vacant(2),
            mode: 'Supervised training' as const,
            objective: 'Compare codes',
            checks: ['Select proof'],
            supervisor: a.id,
            supervisorSkill: auth.itemId,
          },
        ],
      }
      await learn(owner, { op: 'reviewer', revision: auth.id, user: a.id, enabled: true })
      const task = await create({ kind: 'Shared', capacity: 2, people: [a.id, manager.id], access })
      const x = {
        op: 'evaluate',
        user: manager.id,
        work: task.id,
        slot: 2,
        text: 'Observed',
        checks: [true],
        passed: true,
        practice: '',
      }
      await learn(manager, x, 403)
      await learn(a, { ...x, checks: [false] }, 409)
      await learn(a, { ...x, checks: [false], passed: false, practice: 'Try another sample' })
      await learn(a, x)
      expect((await fact(manager, 'Supervision')).state).toBe('Passed')
      expect((await standing(auth, manager)).valid).toBe(false)
    })
    it('preserves the completed course when retraining is required and revalidates multiple prerequisites', async () => {
      const v = await publish('Course', 'Revised study', { modules: lessons() })
      await learn(a, { op: 'enroll', revision: v.id })
      await learn(a, submit(v, [[1]]))
      const qualification = await publish('Qualification', 'Revised credential', {
        prerequisites: [course.itemId, v.itemId],
      })
      expect((await info(a)).needs[qualification.itemId]).toEqual([])
      await learn(owner, {
        ...save('Course', v.data.title, { modules: lessons() }),
        change: 'Retraining required',
        id: v.itemId,
        version: 1,
      })
      expect((await info(a)).needs[qualification.itemId]).toEqual([v.itemId])
      expect((await fact(a, 'Completion', v)).revisionId).toBe(v.id)
    })
    it('serializes conflicting prerequisite publications', async () => {
      const left = await publish('Course', 'Cycle left', { modules: lessons() }),
        right = await publish('Course', 'Cycle right', { modules: lessons() })
      const change = (v: Revision, p: Revision) =>
        current().inject({
          method: 'POST',
          url: '/api/time',
          headers: headers(owner),
          payload: {
            key: randomUUID(),
            input: {
              action: 'learn',
              viewer: owner.id,
              command: {
                ...save('Course', v.data.title, { modules: lessons(), prerequisites: [p.itemId] }),
                id: v.itemId,
                version: 1,
              },
            },
          },
        })
      expect(
        (await Promise.all([change(left, right), change(right, left)])).map((r) => r.statusCode).sort(),
      ).toEqual([200, 409])
    })
    it('renews by independent decision and serializes a simultaneous suspension and claim', async () => {
      const v = await publish('Qualification', 'Gallery registration', {
        credential: 'External certification',
      })
      for (let i = 0; i < 2; i++) {
        await learn(a, external(v))
        await learn(manager, decide((await fact(a, 'Request', v)).id))
      }
      expect(
        (await info(a)).facts.filter((f) => f.itemId === v.itemId && f.kind === 'Credential'),
      ).toHaveLength(2)
      const read = await shift(rule(v)),
        s = await read()
      const submit = (u: User, input: object) =>
        current().inject({
          method: 'POST',
          url: '/api/time',
          headers: headers(u),
          payload: { key: randomUUID(), input },
        })
      const [change, claim] = await Promise.all([
        submit(manager, {
          action: 'learn',
          viewer: manager.id,
          command: { op: 'status', revision: v.id, user: a.id, state: 'Suspended', text: 'Review' },
        }),
        submit(a, { action: 'schedule', command: { op: 'claim', ...ref(s) } }),
      ])
      expect(change.statusCode).toBe(200)
      expect([200, 409]).toContain(claim.statusCode)
      const gate = (await info(a)).gates[s.id][0]
      expect(gate.allowed).toBe(false)
      expect(!!gate.mine).toBe(claim.statusCode === 200)
    })
    it('flags inactive originals and never reassigns them when reopening all work', async () => {
      const read = await shift(),
        shiftId = (await read()).id
      await sched(a, { op: 'claim', ...ref(await read()) })
      const t = await create({ shiftId })
      await sched(owner, { op: 'cancel', ...ref(await read()) })
      const url = '/api/admin/partners/' + a.id
      await post(owner, url, { status: 'INACTIVE' })
      try {
        const all = (await info()).restoration[shiftId]
        expect(all.find((v) => v.id === t.id)?.issues).toContain('Inactive partner')
        await sched(owner, {
          op: 'reopen',
          ...ref(await read()),
          restoration: {
            mode: 'All',
            ids: [],
            reason: '',
            versions: Object.fromEntries(all.map((r) => [r.id, r.version])),
          },
        })
        expect((await get(t.id)).people).toEqual([])
      } finally {
        await post(owner, url, { status: 'ACTIVE' })
        a = await account('manager')
      }
    })
    it('rechecks revoked qualifications at reopening and preserves past validity evidence', async () => {
      const read = await shift(),
        shiftId = (await read()).id
      await sched(a, { op: 'claim', ...ref(await read()) })
      const t = await create({ shiftId, access: rule(auth) })
      await sched(owner, { op: 'cancel', ...ref(await read()) })
      await learn(owner, {
        op: 'status',
        revision: auth.id,
        state: 'Revoked',
        user: a.id,
        text: 'Controls changed',
      })
      expect((await info()).restoration[shiftId].find((r) => r.id === t.id)?.issues.join(' ')).toContain(
        'Revoked',
      )
      expect(
        (await info(a)).facts.filter((r) => r.kind === 'Credential' && r.itemId === auth.itemId),
      ).toHaveLength(2)
      expect((await standing(auth)).valid).toBe(false)
    })
  })
}
