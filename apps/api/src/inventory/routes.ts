import type { FastifyInstance } from 'fastify'
import { type Guard, denied } from '../partners.js'
import { write } from '../security.js'
import { context } from '../time/core.js'
import { record } from './actions.js'
import { state, publicState } from './store.js'
export function inventoryRoutes(app: FastifyInstance, guard: Guard) {
  app.get('/api/inventory', async (req) =>
    write(async (tx) => publicState((await state(await context(tx, await guard(tx, req)))).b)),
  )
  app.post(
    '/api/inventory',
    { bodyLimit: 32768, config: { rateLimit: { max: 150, timeWindow: '1 minute' } } },
    async (req) =>
      write(async (tx) => {
        const user = await guard(tx, req)
        if (req.headers['x-revty-viewer'] !== user.viewer.id) throw denied()
        const result = await record(await context(tx, user), req.body)
        return { id: result.id }
      }),
  )
}
