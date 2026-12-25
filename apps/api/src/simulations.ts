import {
  allocation,
  sourceRef,
  monthly,
  monthlyVersion,
  type Allocation,
  type Source,
} from '../../../packages/shared/allocation.js'
import { verifyRate, verifySource } from './experiments.js'
import type { FastifyInstance, FastifyRequest } from 'fastify'
import { z } from 'zod'
import { calculate, scenarioSchema, type Scenario } from '../../../packages/shared/finance.js'
import { db } from './config.js'
import { audit, Problem, write, type Identity, type Tx } from './security.js'

const header = {
  id: true,
  name: true,
  revision: true,
  createdAt: true,
  updatedAt: true,
  archivedAt: true,
} as const
const number = z.int().positive().max(2147483647)
const settings = { allocation: allocation.optional(), source: sourceRef.optional() }
const save = z.union([
  z.strictObject({ input: scenarioSchema, ...settings }),
  z.strictObject({ id: z.uuid(), expectedRevision: number, input: scenarioSchema, ...settings }),
])
const idOf = (req: FastifyRequest) => z.object({ id: z.uuid() }).parse(req.params).id
const missing = () => new Problem(404, 'Scenario or revision not found.')
const changed = () =>
  new Problem(409, 'This scenario changed. Reopen it or save your edits as a new scenario.')

async function read(tx: Tx, businessId: string, id: string, revision?: number) {
  const scenario = await tx.simulation.findFirst({ where: { id, businessId }, select: header })
  if (!scenario) throw missing()
  const snapshot = await tx.simulationRevision.findUnique({
    where: { simulationId_number: { simulationId: id, number: revision ?? scenario.revision } },
    select: { number: true, engineVersion: true, input: true, results: true, createdAt: true },
  })
  if (!snapshot) throw missing()
  if (snapshot.engineVersion !== monthlyVersion) return { scenario, ...snapshot }
  const {
    allocation: rate,
    source,
    ...input
  } = snapshot.input as Scenario & { allocation: Allocation; source?: Source }
  return { scenario, ...snapshot, input, allocation: rate, source }
}

async function store(
  tx: Tx,
  { businessId, viewer }: Identity,
  input: Scenario,
  existing?: { id: string; expectedRevision: number },
  source?: Source,
  rate?: Allocation,
) {
  const creatorId = viewer.id
  if (rate) await verifyRate(tx, businessId, rate)
  if (source) await verifySource(tx, businessId, source)
  let origin = source
  if (existing) {
    const old = await read(tx, businessId, existing.id, existing.expectedRevision)
    if ((old.engineVersion === monthlyVersion) !== !!rate)
      throw new Problem(409, 'Duplicate a historical scenario to change engines.')
    if (old.engineVersion === monthlyVersion) {
      const prior = 'source' in old ? old.source : undefined
      if (source && (source.id !== prior?.id || source.revision !== prior?.revision)) throw changed()
      origin = prior
    }
  }
  const results = rate ? monthly(input, rate) : calculate(input),
    engineVersion = results.version
  const stored = rate ? { ...input, allocation: rate, ...(origin ? { source: origin } : {}) } : input
  let id
  if (existing) {
    id = existing.id
    const update = await tx.simulation.updateMany({
      where: { id, businessId, revision: existing.expectedRevision, archivedAt: null },
      data: { revision: { increment: 1 }, name: input.name },
    })
    if (!update.count) throw changed()
  } else {
    id = (await tx.simulation.create({ data: { businessId, creatorId, name: input.name } })).id
  }
  const revision = (existing?.expectedRevision ?? 0) + 1
  await tx.simulationRevision.create({
    data: { simulationId: id, creatorId, number: revision, engineVersion, input: stored, results },
  })
  await audit(
    tx,
    businessId,
    creatorId,
    source && !existing
      ? 'SIMULATION_DUPLICATED'
      : existing
        ? 'SIMULATION_REVISED'
        : 'SIMULATION_CREATED',
    'Simulation',
    id,
    {
      revision,
      engineVersion,
      ...(source ? { source: source.id, sourceRevision: source.revision } : {}),
    },
  )
  return read(tx, businessId, id, revision)
}

export function simulationRoutes(
  app: FastifyInstance,
  owner: (tx: Tx, req: FastifyRequest) => Promise<Identity>,
) {
  app.get('/api/simulations', async (req) => {
    const { businessId } = await owner(db, req)
    return db.simulation.findMany({
      where: { businessId },
      select: header,
      orderBy: [{ updatedAt: 'desc' }, { id: 'asc' }],
    })
  })
  app.get('/api/simulations/:id', async (req) => {
    const { businessId } = await owner(db, req)
    const { revision } = z
      .strictObject({ revision: z.coerce.number().int().positive().max(2147483647).optional() })
      .parse(req.query)
    return read(db, businessId, idOf(req), revision)
  })
  // Only this route needs to accept the bounded sets of line items and participants.
  app.post('/api/simulations', { bodyLimit: 1024 * 1024 }, async (req) =>
    write(async (tx) => {
      const actor = await owner(tx, req)
      const body = save.parse(req.body)
      if (body.source && !body.allocation) throw changed()
      return store(tx, actor, body.input, 'id' in body ? body : undefined, body.source, body.allocation)
    }),
  )
  app.post('/api/simulations/:id/copy', async (req) =>
    write(async (tx) => {
      const actor = await owner(tx, req)
      const {
        revision,
        name,
        allocation: rate,
      } = z
        .strictObject({
          revision: number,
          name: scenarioSchema.shape.name,
          allocation: allocation.optional(),
        })
        .parse(req.body)
      const id = idOf(req)
      const snapshot = await read(tx, actor.businessId, id, revision)
      const input = scenarioSchema.parse(snapshot.input)
      return store(
        tx,
        actor,
        { ...input, name },
        undefined,
        { id, revision },
        rate ?? ('allocation' in snapshot ? snapshot.allocation : undefined),
      )
    }),
  )
  app.post('/api/simulations/:id/archive', async (req) =>
    write(async (tx) => {
      const { businessId, viewer } = await owner(tx, req)
      const { archive, expectedRevision } = z
        .strictObject({ archive: z.boolean(), expectedRevision: number })
        .parse(req.body)
      const id = idOf(req)
      const update = await tx.simulation.updateMany({
        where: {
          id,
          businessId,
          revision: expectedRevision,
          archivedAt: archive ? null : { not: null },
        },
        data: { archivedAt: archive ? new Date() : null },
      })
      if (!update.count) throw changed()
      await audit(
        tx,
        businessId,
        viewer.id,
        archive ? 'SIMULATION_ARCHIVED' : 'SIMULATION_RESTORED',
        'Simulation',
        id,
        { revision: expectedRevision },
      )
      return { ok: true }
    }),
  )
}
