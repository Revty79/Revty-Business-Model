import { formats, type Idea } from '../packages/shared/ideas.js'
import { randomUUID } from 'node:crypto'
import { describe, it, expect, beforeAll } from 'vitest'
import type { FastifyInstance } from 'fastify'
import { db, settings } from '../apps/api/src/config.js'
import { digest, token } from '../apps/api/src/security.js'
import { hour, type TimeData } from '../packages/shared/time.js'
export function ideaTests(current: () => FastifyInstance) {
  describe('Ideas, ballots and implementation', () => {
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

    const send = (u: User, command: object, code = 200) =>
      act(u, { action: 'idea', viewer: u.id, command }, code)
    const url = (u: User) => '/api/admin/partners/' + u.id
    const raw = (u: User, command: object) =>
      current().inject({
        url: '/api/time',
        method: 'POST',
        headers: headers(u),
        payload: { key: randomUUID(), input: { action: 'idea', viewer: u.id, command } },
      })
    const race = async (...requests: ReturnType<typeof raw>[]) =>
      expect((await Promise.all(requests)).map((r) => r.statusCode).sort()).toEqual([200, 409])
    const state = async (u = owner) => (await time(u)).ideas
    let id = '',
      suggestion = '',
      previous = '',
      ballot = '',
      revision = '',
      categoryId = '',
      task = '',
      procedure = ''
    const row = async (u = owner, key = id) => (await state(u)).rows.find((i) => i.id === key)!
    const ref = (i: Pick<Idea, 'id' | 'version'>) => ({ id: i.id, version: i.version })
    const change = async (u: User, op: string, fields: object = {}, code = 200) =>
      send(u, { op, ...ref(await row(u)), ...fields }, code)
    const title = 'Shared cooling unit',
      summary = 'Reduce the current monthly running costs',
      text = 'Compare service plans'
    const data = { title, summary }
    const save = { op: 'Save', version: 0, kind: 'Suggestion', publish: false, data }
    const details = {
      title: 'Consider the purchase',
      explanation: text,
      format: formats[1],
      opens: null,
      closes: Date.now() + hour,
    }
    const cast = (choice: number, version = 0) => ({ op: 'Vote', ballot, revision, choice, version })
    const fixed = async () =>
      Promise.all([
        db.simulation.count(),
        db.simulationRevision.count(),
        db.workSession.count(),
        db.workActivity.count(),
        db.shift.count(),
        db.shiftAssignment.count(),
        db.learningRecord.count(),
        db.clockEvent.count(),
      ])
    let before: number[]
    beforeAll(async () => {
      owner = await account('owner')
      manager = await account('other')
      a = await account('manager')
      const t = await time(owner)
      category = t.categories.find((v) => !v.archived)!.id
      task = t.tasks.rows.find((v) => v.state !== 'Draft')!.id
      procedure =
        t.training.items.find(
          (v) => v.kind === 'Procedure' && v.current && !v.current.data.restricted && !v.archived,
        )?.current?.id ?? ''
      before = await fixed()
    })
    it('provides editable defaults and restricts changing the catalogue', async () => {
      const option = (await state()).options[0]
      categoryId = option.id
      await send(a, { op: 'Option', ...option }, 403)
      await send(manager, { op: 'Option', ...option, name: 'Operating changes' })
      await send(owner, { op: 'Option', ...option }, 409)
      await send(manager, {
        op: 'Option',
        kind: 'Template',
        name: 'Small tests',
        prompt: 'Limit trial duration',
        archived: false,
        version: 0,
      })
      expect((await state(a)).options.at(-1)?.id).toBeTruthy()
    })
    it('keeps drafts private even from owners, saves incomplete work and requires both submission fields', async () => {
      await send(a, { ...save, data: { title: 'Private test' } })
      id = suggestion = (await state(a)).rows[0].id
      expect(await row(owner)).toBeUndefined()
      await send(owner, { ...save, id, version: 1 }, 403)
      await change(a, 'Save', { ...save, version: 1, data: { title, category: categoryId } })
      await change(a, 'Save', { ...save, version: 2, publish: true, data: { title } }, 409)
      await change(a, 'Save', {
        ...save,
        version: 2,
        publish: true,
        data: { ...data, category: categoryId },
      })
      expect((await row()).history).toHaveLength(1)
      expect((await row(a)).history).toHaveLength(3)
      expect(JSON.stringify(await state())).not.toContain('Private test')
    })
    it('keeps named authors and previous category labels through archiving, clarification and conversion', async () => {
      const opt = (await state()).options.find((o) => o.id === categoryId)!
      await send(manager, { op: 'Option', ...opt, archived: true, name: 'New label' })
      expect((await row()).history[0].data.categoryName).toBe('Operating changes')
      await send(manager, { op: 'Option', ...opt, version: opt.version + 1, name: 'New label' })
      await change(manager, 'Review', { state: 'Needs clarification', text })
      expect((await row()).state).toBe('Additional information requested')
      await change(a, 'Clarify', { text })
      await change(a, 'Convert', { text })
      expect((await row()).state).toBe('Converted to proposal')
      id = (await state()).rows.find((i) => i.kind === 'Proposal')!.id
      expect((await row()).events[0].data.related).toBe(suggestion)
      expect((await row()).authorId).toBe(a.id)
    })
    it('requires consent and checks revision conflicts, team references and canonical discussion identity', async () => {
      const roomId = (await row()).roomId
      const edit = { ...save, kind: 'Proposal', publish: true, text }
      await change(a, 'Invite', { user: manager.id })
      await send(manager, { ...edit, ...ref(await row()) }, 403)
      await change(manager, 'Respond', { accept: false })
      await change(a, 'Invite', { user: manager.id })
      await change(manager, 'Respond', { accept: true })
      const restricted = (await time(owner)).training.items.find(
        (v) => v.current?.data.restricted,
      )!.current!
      await send(
        owner,
        { ...edit, ...ref(await row()), data: { ...data, materials: [restricted.id] } },
        403,
      )
      await send(
        manager,
        { ...edit, ...ref(await row()), data: { ...data, materials: [restricted.id] } },
        403,
      )
      await send(a, { ...edit, ...ref(await row()), data: { ...data, tasks: [randomUUID()] } }, 403)
      expect(procedure).toBeTruthy()
      const draft = {
        ...edit,
        ...ref(await row()),
        data: { ...data, tasks: [task], materials: [procedure], initial: '5000' },
      }
      await race(raw(a, draft), raw(manager, draft))
      const i = await row()
      expect(i.roomId).toBe(roomId)
      expect(i.history).toHaveLength(2)
      expect(i.history[0].data.materials).toEqual([procedure])
      expect(await db.chatRoom.count({ where: { canonical: 'idea/' + id } })).toBe(1)
    })
    it('keeps management reports, resolution evidence and private notes separate', async () => {
      await change(a, 'Report', { text: 'Private evidence' })
      const report = (await row()).events[0].id
      await change(manager, 'Private note', { text: 'Private follow-up' })
      await change(manager, 'Resolve', {
        report,
        disposition: 'No action',
        text: 'Ordinary disagreement',
      })
      expect(JSON.stringify(await state(a))).not.toMatch(
        /Private evidence|Private follow-up|Ordinary disagreement/,
      )
      expect((await row()).events.some((e) => e.kind === 'Resolution')).toBe(true)
      await change(a, 'Private note', { text }, 403)
      await change(a, 'Request vote', { text })
      await change(a, 'Ballot', { details }, 403)
    })
    it('locks scheduled wording, refuses early voting and preserves explained cancellation', async () => {
      await change(manager, 'Ballot', { details: { ...details, opens: Date.now() + hour / 2 } })
      let i = await row()
      ballot = i.ballots[0].id
      revision = i.history[0].id
      await send(a, cast(0), 403)
      await change(manager, 'Cancel ballot', { ballot, text: '' }, 400)
      await change(manager, 'Cancel ballot', { ballot, text })
      await send(a, cast(0), 403)
      expect((await row()).ballots[0].state).toBe('Cancelled')
    })
    it('honors optional alerts without disclosing choices', async () => {
      await send(a, { op: 'Preference', enabled: false })
      const notices = async () => (await time(a)).notices.filter((n) => n.idea === id)
      const prior = await notices()
      await change(manager, 'Review', { state: 'Under review', text })
      expect((await notices()).length).toBe(prior.length)
      await send(a, { op: 'Preference', enabled: true })
      await change(manager, 'Review', { state: 'Ready for advisory vote', text })
      expect((await notices()).length).toBe(prior.length + 1)
      expect(JSON.stringify(await notices())).not.toMatch(/abstain|oppose|support/i)
    })
    it('freezes the exact version, excludes unauthorized votes and prevents concurrent duplicates', async () => {
      await change(manager, 'Ballot', { details })
      const i = await row()
      ballot = i.ballots.find((b) => b.state === 'Open')!.id
      expect(i.ballots.find((b) => b.id === ballot)?.eligible).toBe(
        (await time(owner)).members.filter((m) => m.status === 'ACTIVE').length,
      )
      await send(a, { ...save, kind: 'Proposal', publish: true, text, ...ref(i) }, 409)
      await change(owner, 'Decision', { decision: 'Approve', text }, 409)
      await send(owner, { ...cast(0), userId: a.id }, 400)
      await send(manager, { ...cast(1), weight: 5 }, 400)
      await send(a, { ...cast(0), revision: randomUUID() }, 409)
      await send(a, cast(5), 409)
      await race(raw(a, cast(0)), raw(a, cast(1)))
      expect(await db.selection.count({ where: { ballotId: ballot } })).toBe(1)
      await send(a, cast(1, 1))
    })
    it('rejects a new member after opening even when their profile date is backdated', async () => {
      const { businessId } = await db.membership.findUniqueOrThrow({ where: { userId: a.id } })
      await db.user.create({
        data: {
          email: 'arrival@example.test',
          name: 'Fictional arrival',
          passwordHash: randomUUID(),
          membership: { create: { businessId, role: 'PARTNER', joinedAt: new Date(0) } },
        },
      })
      const late = await account('arrival')
      await send(late, cast(0), 403)
      expect((await row(late)).ballots.find((b) => b.id === ballot)?.included).toBe(false)
    })
    it('keeps effective votes confidential, including from management and general audit', async () => {
      for (const u of [owner, manager]) {
        const b = (await row(u)).ballots.find((v) => v.id === ballot)!
        expect(b.mine).toBeUndefined()
        expect(b.result).toBeNull()
        expect(b).not.toHaveProperty('electorate')
      }
      expect((await row(a)).ballots.find((b) => b.id === ballot)?.mine).toEqual({
        choice: 1,
        version: 2,
      })
      expect(JSON.stringify(await db.auditEvent.findMany({ where: { targetId: id } }))).not.toMatch(
        /choice|selection/i,
      )
      await send(owner, cast(0))
      await send(manager, cast(2))
    })
    it('preserves votes and attribution after deactivation and rejects inactive sessions', async () => {
      await post(owner, url(a), { status: 'INACTIVE' })
      await send(a, cast(0, 2), 401)
      await change(manager, 'Close ballot', { ballot, text })
      const i = await row()

      expect((await state()).names[a.id]).toBeTruthy()
      expect(i.ballots.find((b) => b.id === ballot)?.result).toMatchObject({
        counts: [1, 1, 1],
        total: 3,
      })
      await send(manager, cast(0, 1), 409)
      await post(owner, url(a), { status: 'ACTIVE' })
      a = await account('manager')
    })
    it('reconciles missed automatic windows, absent members and zero turnout', async () => {
      await post(owner, url(a), { status: 'INACTIVE' })
      const opens = Date.now() + 350
      await change(owner, 'Ballot', {
        details: {
          ...details,
          format: formats[2],
          choices: ['Lease', 'Buy', 'Wait'],
          opens,
          closes: opens + 450,
        },
      })
      await new Promise((resolve) => setTimeout(resolve, Math.max(0, opens + 10 - Date.now())))
      await post(owner, url(a), { status: 'ACTIVE' })
      a = await account('manager')
      await new Promise((resolve) => setTimeout(resolve, Math.max(0, opens + 460 - Date.now())))
      const b = (await row(a)).ballots.find((b) => b.opens === opens)!
      expect(b.included).toBe(false)
      expect(b.result).toEqual({ counts: [0, 0, 0], total: 0, absent: b.eligible, eligible: b.eligible })
      expect((await row()).state).toBe('Voting closed')
    })
    it('keeps votes distinct from recommendations, owner decisions and subsequent revisions', async () => {
      await change(manager, 'Recommend', { recommendation: 'Reject', text })
      await change(manager, 'Decision', { decision: 'Approve', text }, 403)
      await change(owner, 'Decision', { decision: 'Defer', text: '' }, 400)
      await change(owner, 'Decision', { decision: 'Defer', text })
      await send(a, { ...save, ...ref(await row()), publish: true, kind: 'Proposal', text })
      await change(manager, 'Ballot', { details: { ...details, format: formats[0] } })
      const current = await row()
      previous = ballot
      ballot = current.ballots.find((b) => b.state === 'Open')!.id
      await send(a, cast(0), 409)
      revision = current.history[0].id
      await send(a, cast(1))
      await send(manager, cast(1))
      await send(owner, cast(0))
      await change(manager, 'Close ballot', { ballot, text })
      const decision = {
        op: 'Decision',
        ...ref(await row()),
        text: 'Test a single device',
        decision: 'Approve a limited evaluation',
      }
      await race(raw(owner, decision), raw(owner, decision))
      const i = await row()
      expect(i.events.filter((e) => e.kind === 'Decision')).toHaveLength(2)
      expect(i.events[0].data.ballots).toEqual([ballot])
      expect(i.ballots.find((b) => b.id === ballot)?.result?.counts).toEqual([1, 2])
      expect(i.ballots.find((b) => b.id === previous)?.result?.total).toEqual(3)
      expect(i.state).toBe('Approved')
    })
    const plan = (u: User, action: string, extra: object = {}, code = 200) =>
      change(u, 'Implementation', { command: { action, ...extra } }, code)
    it('requires confirmation and coordination consent and creates one dependency chain of voluntary drafts', async () => {
      const details = {
        title: 'Set up trial',
        steps: 'Prepare area\nCheck power',
        user: a.id,
        category,
        procedure,
      }
      await plan(a, 'Plan', { text, details }, 403)
      await plan(manager, 'Plan', { text, details })
      await plan(manager, 'Generate', { confirm: true }, 409)
      await plan(a, 'Accept coordination')
      await plan(manager, 'Generate', {}, 400)
      await plan(manager, 'Generate', { confirm: true })
      await plan(owner, 'Generate', { confirm: true }, 409)
      const d = await time(owner),
        tasks = d.tasks.rows.filter((t) => d.ideas.rows.find((i) => i.id === id)!.tasks.includes(t.id))
      expect(tasks).toHaveLength(2)
      expect(
        tasks.every(
          (t) => t.state === 'Draft' && !t.required && !t.people.length && t.procedure === procedure,
        ),
      ).toBe(true)
      expect(tasks.find((t) => t.title === 'Check power')?.priors).toEqual([
        tasks.find((t) => t.title === 'Prepare area')!.id,
      ])
      expect((await row(a)).tasks).toEqual([])
      const second = tasks.find((t) => t.title === 'Check power')!
      await act(
        manager,
        { action: 'task', viewer: manager.id, command: { op: 'publish', ...ref(second) } },
        409,
      )
      await plan(owner, 'Link task', { task, confirm: true })
      await plan(a, 'Progress', { text, details: { blocked: 'Power supply' } })
      await plan(manager, 'Implemented', { text }, 409)
    })
    it('preserves unsuccessful reports and protects history while allowing annotated corrections', async () => {
      await plan(manager, 'Outcome', {
        text: 'Unexpected outages',
        details: { expectations: text, result: 'Unsuccessful', followup: 'No' },
      })
      await plan(owner, 'Close', { text })
      await change(owner, 'Archive', { text })
      await change(manager, 'Review', { text, state: 'Under review' }, 409)
      await change(owner, 'Correction', { text })
      expect((await row()).events.find((e) => e.kind === 'Outcome')?.data.result).toBe('Unsuccessful')
      await expect(
        db.advisoryBallot.update({ where: { id: ballot }, data: { title: 'Changed' } }),
      ).rejects.toThrow()
      await expect(db.ideaRevision.delete({ where: { id: revision } })).rejects.toThrow()
    })
    for (const kind of ['Suggestion', 'Proposal'])
      it('allows named ' + kind + ' withdrawal without a vote', async () => {
        await send(a, { ...save, kind, publish: true })
        id = (await state(a)).rows[0].id
        await change(manager, 'Withdraw', { text }, 403)
        await change(a, 'Withdraw', { text })
        expect((await row()).state).toBe('Withdrawn')
      })
    it('limits inspection to reconciled aggregate counts without access to voters or notes', async () => {
      const grants = await db.$queryRaw<
        { denied: boolean }[]
      >`SELECT NOT has_any_column_privilege('revty_inspect',quote_ident(table_name),'SELECT') AS denied FROM information_schema.tables WHERE table_schema='public' AND table_name IN ('Elector','Selection','IdeaEvent','IdeaRevision','EligibilityChange')`
      expect(grants).toHaveLength(5)
      expect(grants.every((r) => r.denied)).toBe(true)
      const counts = await db.$queryRaw<
        { ok: boolean }[]
      >`SELECT sum(votes)=max(cast_count) AND max(cast_count)+max(nonparticipation)=max(eligible) AS ok FROM inspection."BallotResults" GROUP BY id`
      expect(counts.length).toBeGreaterThanOrEqual(3)
      expect(counts.every((r) => r.ok)).toBe(true)
    })
    it('introduces no financial, qualification, scheduling or working-time effects', async () =>
      expect(await fixed()).toEqual(before))
  })
}
