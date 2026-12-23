import { db, settings } from './config.js'
import { buildApp } from './app.js'
const dev = process.argv.includes('--api-only')
const app = await buildApp(!dev)
await db.$connect()
await app.listen({ port: dev ? settings.API_PORT : settings.APP_PORT, host: settings.BIND_HOST })
console.log('Revty ready at ' + settings.APP_ORIGIN + (dev ? ' (API only)' : ''))
for (const signal of ['SIGINT', 'SIGTERM'] as const)
  process.once(signal, async () => {
    await app.close()
    await db.$disconnect()
  })
