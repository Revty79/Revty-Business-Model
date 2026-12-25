import type { FastifyInstance } from 'fastify'
import { z } from 'zod'
import {
  allocation,
  modelSchema,
  monthlyVersion,
  worker,
  sourceRef,
  type Allocation,
  type Source,
  blankModel,
} from '../../../packages/shared/allocation.js'
import { annual, annualSchema, type Year } from '../../../packages/shared/annual.js'
import { configurations, examplesAnnual } from '../../../packages/shared/financial-examples.js'
import { dayOf } from '../../../packages/shared/time.js'
import { audit, Problem, write, type Tx } from './security.js'
import { timeZone } from './time/core.js'
import type { Guard } from './partners.js'
import { db } from './config.js'

const id = z.uuid(),
  number = z.int().positive().max(2147483647)
const header = { id: id.optional(), expected: number.optional(), sourceId: id.optional() }
const save = z.discriminatedUnion('kind', [
  z.strictObject({ kind: z.literal('Model'), ...header, input: modelSchema }),
  z.strictObject({ kind: z.literal('Annual'), ...header, input: annualSchema }),
])
const conflict = () =>
  new Problem(
    409,
    'This revision changed, is archived or is a protected example. Reopen it or save a new copy.',
  )
export async function verifyRate(tx: Tx, businessId: string, rate: Allocation) {
  if (!rate.model) return
  const v = await tx.edition.findFirst({
    where: { id: rate.model, experiment: { businessId, kind: 'Model' } },
  })
  if (!v) throw new Problem(400, 'Choose an available model revision.')
  const expected = modelSchema.parse(v.input).rate
  if (rate.owner !== expected.owner || rate.growth !== expected.growth)
    throw new Problem(400, 'Rates must match the selected model version.')
}
export async function verifySource(tx: Tx, businessId: string, source: Source) {
  sourceRef.parse(source)
  const v = await tx.simulationRevision.findFirst({
    where: { simulationId: source.id, number: source.revision, simulation: { businessId } },
    select: { engineVersion: true },
  })
  if (!v || !['1.0.0', monthlyVersion].includes(v.engineVersion))
    throw new Problem(400, 'Choose a compatible saved month.')
}
function runYear(input: Year) {
  try {
    return annual(input)
  } catch (e) {
    throw new Problem(
      400,
      e instanceof Error && e.message.startsWith('Month ')
        ? e.message
        : 'Check the annual inputs and reserve movements.',
    )
  }
}
const policy = (rate: Allocation) => ({
  version: monthlyVersion,
  workers: worker(allocation.parse(rate)),
})
export function financialRoutes(app: FastifyInstance, guard: Guard) {
  app.get('/api/financial-models', async (req) => {
    const { businessId, viewer } = await guard(db, req)
    const owner = viewer.role === 'OWNER' && (req.query as { view?: unknown }).view !== 'published'
    const editions = await db.edition.findMany({
      where: { experiment: { businessId, kind: 'Model' }, ...(!owner ? { published: true } : {}) },
      include: { author: { select: { name: true } }, experiment: true },
      orderBy: [{ createdAt: 'desc' }, { number: 'desc' }],
    })
    const latest = new Map<string, number>()
    for (const e of editions)
      latest.set(e.experimentId, Math.max(latest.get(e.experimentId) ?? 0, e.number))
    return editions.map(({ input, experiment, author, ...e }) => {
      const data = modelSchema.parse(input)
      if (owner) return { ...e, experiment, author: author.name, input: data }
      // A private successor must not reveal its existence or private annotations.
      const { name, rate, description, existing, explanation, notice, effective } = data
      return {
        id: e.id,
        number: e.number,
        createdAt: e.createdAt,
        version: e.version,
        author: author.name,
        archived: experiment.archived,
        historical: e.number !== latest.get(e.experimentId),
        input: {
          name,
          rate,
          description,
          existing: { owner: existing.owner, growth: existing.growth },
          explanation,
          notice,
          effective,
        },
      }
    })
  })
  app.get('/api/annual', async (req) => {
    const { businessId } = await guard(db, req, ['OWNER'])
    return (
      await db.edition.findMany({
        where: { experiment: { businessId, kind: 'Annual' } },
        include: { experiment: true, author: { select: { name: true } } },
        orderBy: [{ createdAt: 'desc' }, { number: 'desc' }],
      })
    ).map((v) => ({ ...v, author: v.author.name }))
  })
  app.post('/api/experiments', { bodyLimit: 1024 * 1024 }, async (req) =>
    write(async (tx) => {
      const { businessId, viewer } = await guard(tx, req, ['OWNER'])
      await timeZone(tx)
      const x = save.parse(req.body)
      if (!!x.id !== !!x.expected) throw conflict()
      const source = x.sourceId
        ? await tx.edition.findFirst({
            where: { id: x.sourceId, experiment: { businessId, kind: x.kind } },
          })
        : null
      if (x.sourceId && !source) throw conflict()
      let effective: string | null = null,
        published = false
      if (x.kind === 'Model') {
        const { timezone } = await tx.businessSettings.findUniqueOrThrow({ where: { businessId } })
        effective = x.input.effective || null
        published = x.input.published
        if (effective && effective <= dayOf(Date.now(), timezone).slice(0, 7))
          throw new Problem(400, 'Choose a future simulated month in the business calendar.')
        await verifyRate(tx, businessId, x.input.existing)
      } else {
        for (const m of x.input.months) {
          await verifyRate(tx, businessId, m.rate)
          if (m.source) await verifySource(tx, businessId, m.source)
        }
      }
      const result = x.kind === 'Model' ? policy(x.input.rate) : runYear(x.input)
      const current = x.id
        ? await tx.experiment.findFirst({
            where: {
              businessId,
              id: x.id,
              kind: x.kind,
              revision: x.expected,
              archived: false,
              fixture: false,
            },
          })
        : null
      if (x.id && !current) throw conflict()
      const h = current
        ? await tx.experiment.update({ where: { id: current.id }, data: { revision: { increment: 1 } } })
        : await tx.experiment.create({ data: { businessId, kind: x.kind } })
      const e = await tx.edition.create({
        data: {
          experimentId: h.id,
          number: h.revision,
          authorId: viewer.id,
          input: x.input,
          result,
          version: result.version,
          published,
          effective,
          sourceId: source?.id,
        },
      })
      await audit(
        tx,
        businessId,
        viewer.id,
        published ? 'MODEL_SCENARIO_PUBLISHED' : 'EXPERIMENT_SAVED',
        x.kind,
        h.id,
        { number: h.revision, version: result.version, edition: e.id },
      )
      return { id: e.id }
    }),
  )
  app.post('/api/experiments/archive', async (req) =>
    write(async (tx) => {
      const { businessId, viewer } = await guard(tx, req, ['OWNER'])
      const x = z.strictObject({ id, expected: number, archive: z.boolean() }).parse(req.body)
      const updated = await tx.experiment.updateMany({
        where: { businessId, id: x.id, revision: x.expected, archived: !x.archive, fixture: false },
        data: { archived: x.archive },
      })
      if (!updated.count) throw conflict()
      await audit(
        tx,
        businessId,
        viewer.id,
        x.archive ? 'EXPERIMENT_ARCHIVED' : 'EXPERIMENT_RESTORED',
        'Experiment',
        x.id,
        { revision: x.expected },
      )
      return { ok: true }
    }),
  )
}

export async function seedExperiments(tx: Tx, reference: Date) {
  const { businessId, userId: authorId } = await tx.membership.findFirstOrThrow({
    where: { role: 'OWNER' },
  })
  let index = 0
  const uuid = () => '81000000-0000-4000-8000-' + String(++index).padStart(12, '0')
  const at = () => new Date(+reference - 86400000 + index * 1000)
  const ids = new Map<string, string>()
  for (const [name, rate] of configurations) {
    const input = {
      ...blankModel(),
      name,
      rate,
      published: name.startsWith('Reference'),
      description: 'Fictional allocation comparison.',
    }
    const id = uuid()
    ids.set(rate.owner + '-' + rate.growth, id)
    await tx.experiment.create({
      data: {
        id: uuid(),
        kind: 'Model',
        businessId,
        fixture: true,
        editions: {
          create: {
            id,
            authorId,
            createdAt: at(),
            published: input.published,
            number: 1,
            input,
            result: policy(rate),
            version: monthlyVersion,
          },
        },
      },
    })
  }
  for (const input of examplesAnnual()) {
    for (const m of input.months) {
      const model = ids.get(m.rate.owner + '-' + m.rate.growth)
      if (model) m.rate = { ...m.rate, model }
    }
    const result = annual(input)
    await tx.experiment.create({
      data: {
        id: uuid(),
        kind: 'Annual',
        businessId,
        fixture: true,
        editions: {
          create: {
            id: uuid(),
            authorId,
            createdAt: at(),
            number: 1,
            input,
            result,
            version: result.version,
          },
        },
      },
    })
  }
}
