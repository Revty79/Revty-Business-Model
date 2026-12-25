import { annual } from '../packages/shared/annual.js'
import { adopted } from '../packages/shared/financial-examples.js'
import {
  monthly,
  blankModel,
  reference,
  monthlyVersion,
  type Source,
} from '../packages/shared/allocation.js'
import { examples } from '../packages/shared/examples.js'
import { randomUUID } from 'node:crypto'
import { describe, it, expect, beforeAll } from 'vitest'
import type { FastifyInstance } from 'fastify'
import { db, settings } from '../apps/api/src/config.js'
import { digest, token } from '../apps/api/src/security.js'
import { hour } from '../packages/shared/time.js'
export function financialTests(current: () => FastifyInstance) {
  describe('Financial experiment versioning', () => {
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
      partner: User,
      manager: User,
      model: string,
      source: Source,
      original: unknown,
      before: number[]
    const headers = (u: User) => ({
      cookie: u.cookie,
      origin: settings.APP_ORIGIN,
      'x-revty': '1',
      'x-revty-viewer': u.id,
    })
    const call = (u: User, path: string, payload?: object) =>
      current().inject({
        method: payload ? 'POST' : 'GET',
        url: '/api/' + path,
        headers: headers(u),
        payload,
      })
    const request = async (u: User, path: string, payload?: object, code = 200) => {
      const r = await call(u, path, payload)
      expect(r.statusCode, path + (r.statusCode !== code ? r.body.slice(0, 130) : '')).toBe(code)
      return r.json()
    }
    const modelInput = {
      ...blankModel(),
      name: 'Private draft',
      rate: { owner: 1250, growth: 1750 },
      notes: randomUUID(),
    }
    const input = adopted()
    const counts = () =>
      Promise.all([
        db.workSession.count(),
        db.workActivity.count(),
        db.clockEvent.count(),
        db.learningRecord.count(),
        db.shiftAssignment.count(),
        db.task.count(),
        db.selection.count(),
        db.user.count(),
      ])
    beforeAll(async () => {
      owner = await account('owner')
      partner = await account('manager')
      manager = await account('other')
      const saved = await db.simulationRevision.findFirstOrThrow({ where: { engineVersion: '1.0.0' } })
      source = { id: saved.simulationId, revision: saved.number }
      original = await request(owner, 'simulations/' + source.id + '?revision=' + source.revision)
      before = await counts()
    })
    it('keeps hypothetical years and unpublished model revisions owner-only', async () => {
      model = (await request(owner, 'experiments', { kind: 'Model', input: modelInput })).id
      expect(await request(owner, 'financial-models?view=published')).toEqual([])
      for (const u of [manager, partner]) {
        expect(await request(u, 'financial-models')).toEqual([])
        await request(u, 'annual', undefined, 403)
        await request(u, 'experiments', { kind: 'Model', input: modelInput }, 403)
        await request(u, 'experiments', { kind: 'Annual', input }, 403)
      }
    })
    it('refuses retroactivity, malformed rates and supplied workers', async () => {
      for (const change of [
        { effective: '2020-03', explanation: 'Backdate', notice: 'Notice' },
        { rate: { owner: -1, growth: 1 } },
        { rate: { ...reference, workers: 7000 } },
        { rate: { ...reference, growth: 4001 } },
        { rate: { owner: 0.5, growth: 10 } },
      ])
        await request(owner, 'experiments', { kind: 'Model', input: { ...modelInput, ...change } }, 400)
      await request(
        owner,
        'simulations',
        { input: examples[0], allocation: { ...reference, workers: 1 } },
        400,
      )
      await request(
        owner,
        'experiments',
        {
          kind: 'Annual',
          input: {
            ...input,
            months: input.months.map((m) => ({ ...m, rate: { ...reference, workers: 1 } })),
          },
        },
        400,
      )
    })
    it('serializes publication, records a future effective month and limits published fields', async () => {
      const row = (await request(owner, 'financial-models'))[0]
      const body = {
        kind: 'Model',
        id: row.experimentId,
        expected: 1,
        input: {
          ...modelInput,
          name: 'Public proposal',
          published: true,
          effective: '2099-01',
          notice: 'Illustration only',
          explanation: 'Test transition',
        },
      }
      const result = await Promise.all([
        call(owner, 'experiments', body),
        call(owner, 'experiments', body),
      ])
      expect(result.map((r) => r.statusCode).sort()).toEqual([200, 409])
      for (const u of [partner, manager]) {
        const rows = await request(u, 'financial-models')
        expect(await request(owner, 'financial-models?view=published')).toEqual(rows)
        expect(rows).toHaveLength(1)
        expect(rows[0].input.rate).toEqual(modelInput.rate)
        expect(JSON.stringify(rows)).not.toContain(modelInput.notes)
        expect(JSON.stringify(rows)).not.toContain('Private draft')
      }
    })
    it('duplicates the original deliberately and preserves the original snapshot and monthly references', async () => {
      const rate = { ...modelInput.rate, model }
      const saved = await request(owner, 'simulations/' + source.id + '/copy', {
        revision: source.revision,
        name: 'Deliberate copy',
        allocation: rate,
      })
      expect(saved.engineVersion).toBe(monthlyVersion)
      expect(saved.source).toEqual(source)
      expect(monthly(saved.input, rate)).toEqual(saved.results)
      await request(
        owner,
        'simulations',
        { id: saved.scenario.id, expectedRevision: 1, input: saved.input },
        409,
      )
      await request(
        owner,
        'simulations',
        { input: examples[1], allocation: { ...reference, model } },
        400,
      )
      const latest = await request(owner, 'simulations', {
        id: saved.scenario.id,
        expectedRevision: 1,
        input: saved.input,
        allocation: reference,
      })
      expect(latest.source).toEqual(source)
      expect((await request(owner, 'simulations/' + saved.scenario.id + '?revision=1')).results).toEqual(
        saved.results,
      )
      expect(await request(owner, 'simulations/' + source.id + '?revision=' + source.revision)).toEqual(
        original,
      )
    })
    it('retains monthly configuration IDs and reproducible years through archive, rename, restore and duplication', async () => {
      input.months[0].source = source
      input.months[1].rate = { ...modelInput.rate, model }
      const row = (await request(owner, 'financial-models'))[0]
      await request(owner, 'experiments/archive', { id: row.experimentId, expected: 2, archive: true })
      const first = await request(owner, 'experiments', { kind: 'Annual', input })
      const year = (await request(owner, 'annual'))[0]
      expect(year.result).toEqual(annual(input))
      expect(year.input.months[0].source).toEqual(source)
      const body = {
        kind: 'Annual',
        id: year.experimentId,
        expected: 1,
        input: { ...input, name: 'Revised year', opening: '50' },
      }
      await request(owner, 'experiments', body)
      await request(owner, 'experiments', body, 409)
      for (const archive of [true, false])
        await request(owner, 'experiments/archive', { id: year.experimentId, expected: 2, archive })
      await request(owner, 'experiments', { kind: 'Annual', sourceId: first.id, input })
      expect(
        (await request(owner, 'annual')).find((r: { id: string }) => r.id === first.id).result,
      ).toEqual(year.result)
      expect(await db.edition.findMany({ where: { sourceId: first.id } })).toHaveLength(1)
    })
    it('guards the database independently from form and API validation', async () => {
      const e = await db.edition.findUniqueOrThrow({ where: { id: model } })
      await expect(
        db.edition.update({ where: { id: model }, data: { published: true } }),
      ).rejects.toThrow()
      await expect(db.edition.delete({ where: { id: model } })).rejects.toThrow()
      const h = await db.experiment.create({
        data: {
          businessId: (await db.experiment.findUniqueOrThrow({ where: { id: e.experimentId } }))
            .businessId,
          kind: 'Model',
        },
      })
      for (const rate of [
        { owner: 5000, growth: 1 },
        { ...reference, workers: 1 },
        { owner: -1, growth: 2 },
      ]) {
        await expect(
          db.edition.create({
            data: {
              experimentId: h.id,
              authorId: owner.id,
              number: 1,
              version: monthlyVersion,
              input: { ...modelInput, rate },
              result: { version: monthlyVersion },
            },
          }),
        ).rejects.toThrow(/Invalid financial allocation/)
      }
      const [row] = await db.$queryRaw<
        { denied: boolean; n: number }[]
      >`SELECT NOT has_table_privilege('revty_inspect','"Edition"','SELECT') AS denied, (SELECT count(*)::int FROM inspection."AnnualParticipation") n`
      expect(row).toEqual({ denied: true, n: 15 })
      expect(await counts()).toEqual(before)
    })
  })
}
