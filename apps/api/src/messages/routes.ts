import type { FastifyInstance } from 'fastify'
import type { Guard } from '../partners.js'
import { write } from '../security.js'
import { context } from '../time/core.js'
import { allow, defaults } from './access.js'
import { inbox, history, query, reports, signal } from './read.js'
import { action, request } from './actions.js'

export function messageRoutes(app: FastifyInstance, guard: Guard) {
  // Searches use a body to keep terms out of URL history and access logs.
  app.post(
    '/api/messages/read',
    { bodyLimit: 4096, config: { rateLimit: { max: 900, timeWindow: '1 minute' } } },
    async (req) =>
      write(async (tx) => {
        const user = await guard(tx, req)
        allow(req.headers['x-revty-viewer'] === user.viewer.id)
        const c = await context(tx, user)
        const x = query.parse(req.body)
        if (x.view === 'reports') return reports(c)
        if (x.view !== 'inbox') return history(c, x)
        if (!x.summary && !x.revision) await defaults(c)
        const revision = await signal(c, user.sessionId)
        if (x.revision === revision) return { me: c.me.id, now: +c.now, revision, unchanged: true }
        if (!x.summary && x.revision) await defaults(c)
        return inbox(c, revision, x.summary)
      }),
  )
  app.post(
    '/api/messages',
    { bodyLimit: 64 * 1024, config: { rateLimit: { max: 450, timeWindow: '1 minute' } } },
    async (req) =>
      write(async (tx) => {
        const user = await guard(tx, req)
        return action(await context(tx, user), request.parse(req.body))
      }),
  )
}
