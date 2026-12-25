import { config } from 'dotenv'
import { z } from 'zod'
import { PrismaPg } from '@prisma/adapter-pg'
import { PrismaClient } from '../generated/client.js'

config({ quiet: true })
const port = z.coerce.number().int().min(1024).max(65535)
const env = z
  .object({
    NODE_ENV: z.enum(['development', 'production', 'test']),
    APP_ORIGIN: z.url(),
    DATABASE_URL: z.url({ protocol: /^postgres(ql)?$/ }),
    APP_PORT: port.default(4317),
    API_PORT: port.default(4318),
    BIND_HOST: z.enum(['127.0.0.1', '0.0.0.0']).default('127.0.0.1'),
  })
  .parse(process.env)
const url = new URL(env.APP_ORIGIN)
if (
  url.origin !== env.APP_ORIGIN ||
  !['http:', 'https:'].includes(url.protocol) ||
  (url.protocol !== 'https:' && !['127.0.0.1', 'localhost'].includes(url.hostname))
) {
  throw Error('APP_ORIGIN must be a bare HTTPS origin or a local loopback HTTP origin.')
}
export const secure = url.protocol === 'https:'
export const settings = env
// Prisma may issue sibling relation queries concurrently within an interactive
// transaction. pg requires a single in-flight query per checked-out connection.
// Keep unrelated transactions and pool clients independent.
class TransactionAdapter extends PrismaPg {
  override async connect() {
    const adapter = await super.connect()
    const start = adapter.startTransaction.bind(adapter)
    adapter.startTransaction = async (level) => {
      const tx = await start(level)
      let tail = Promise.resolve()
      const queue = <T>(call: () => Promise<T>) => {
        const result = tail.then(call)
        tail = result.then(
          () => undefined,
          () => undefined,
        )
        return result
      }
      const read = tx.queryRaw.bind(tx),
        write = tx.executeRaw.bind(tx)
      tx.queryRaw = (query) => queue(() => read(query))
      tx.executeRaw = (query) => queue(() => write(query))
      return tx
    }
    return adapter
  }
}
export const db = new PrismaClient({
  adapter: new TransactionAdapter({ connectionString: env.DATABASE_URL }),
})
