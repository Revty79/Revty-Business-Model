import type { FastifyInstance, FastifyRequest } from 'fastify'
import { z } from 'zod'
import {
  calculate,
  engineVersion,
  scenarioSchema,
  type Scenario,
} from '../../../packages/shared/finance.js'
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
const save = z.union([
  z.strictObject({ input: scenarioSchema }),
  z.strictObject({ id: z.uuid(), expectedRevision: number, input: scenarioSchema }),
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
  return { scenario, ...snapshot }
}

async function store(
  tx: Tx,
  { businessId, viewer }: Identity,
  input: Scenario,
  existing?: { id: string; expectedRevision: number },
  source?: string,
) {
  const creatorId = viewer.id
  const results = calculate(input)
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
    data: { simulationId: id, creatorId, number: revision, engineVersion, input, results },
  })
  await audit(
    tx,
    businessId,
    creatorId,
    source ? 'SIMULATION_DUPLICATED' : existing ? 'SIMULATION_REVISED' : 'SIMULATION_CREATED',
    'Simulation',
    id,
    { revision, engineVersion, ...(source ? { source } : {}) },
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
      return store(tx, actor, body.input, 'id' in body ? body : undefined)
    }),
  )
  app.post('/api/simulations/:id/copy', async (req) =>
    write(async (tx) => {
      const actor = await owner(tx, req)
      const { revision, name } = z
        .strictObject({ revision: number, name: scenarioSchema.shape.name })
        .parse(req.body)
      const id = idOf(req)
      const snapshot = await read(tx, actor.businessId, id, revision)
      const input = scenarioSchema.parse(snapshot.input)
      return store(tx, actor, { ...input, name }, undefined, id)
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
