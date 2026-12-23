import { existsSync, mkdirSync, writeFileSync, unlinkSync } from 'node:fs'
import { resolve, join } from 'node:path'
import { execFileSync, spawnSync } from 'node:child_process'
import { config } from 'dotenv'
config({ quiet: true })
const { PG_BIN, DB_PORT, POSTGRES_PASSWORD, NODE_ENV } = process.env
const windows = process.platform === 'win32'
const bin = PG_BIN ?? (windows ? 'C:/Program Files/PostgreSQL/18/bin' : '/usr/lib/postgresql/18/bin')
const exe = (name) => (existsSync(bin) ? join(bin, name + (windows ? '.exe' : '')) : name)
const run = (name, args) => execFileSync(exe(name), args, { stdio: 'inherit', windowsHide: true })
const dir = resolve('.local/pg18')
const ctl = ['-D', dir]
const action = process.argv[2]
if (!['start', 'stop'].includes(action)) throw Error('Use db:start or db:stop')
if (
  !/^\d{4,5}$/.test(DB_PORT) ||
  !/^[a-zA-Z0-9_-]{24,}$/.test(POSTGRES_PASSWORD) ||
  NODE_ENV !== 'development'
)
  throw Error('Native helper requires local .env settings. See README.')
mkdirSync('.local', { recursive: true, mode: 0o700 })
if (!existsSync(join(dir, 'PG_VERSION')) && action === 'start') {
  const pw = resolve('.local/init-password')
  writeFileSync(pw, POSTGRES_PASSWORD + '\n', { mode: 0o600, flag: 'wx' })
  try {
    run('initdb', [
      ...ctl,
      '-U',
      'revty',
      '-A',
      'scram-sha-256',
      '--pwfile=' + pw,
      '-E',
      'UTF8',
      '--locale=C',
    ])
  } finally {
    unlinkSync(pw)
  }
}
const running = spawnSync(exe('pg_ctl'), [...ctl, 'status'], { windowsHide: true }).status === 0
if (action === 'stop') {
  if (running) run('pg_ctl', [...ctl, '-w', 'stop', '-m', 'fast'])
} else {
  if (!running)
    run('pg_ctl', [
      ...ctl,
      '-w',
      '-l',
      resolve('.local/postgres.log'),
      '-o',
      '-h 127.0.0.1 -p ' + DB_PORT,
      'start',
    ])
  const { Client } = (await import('pg')).default
  const client = new Client({
    user: 'revty',
    password: POSTGRES_PASSWORD,
    database: 'postgres',
    host: '127.0.0.1',
    port: Number(DB_PORT),
  })
  await client.connect()
  try {
    const { rows } = await client.query("SELECT current_setting('data_directory') AS dir")
    if (resolve(rows[0].dir) !== dir) throw Error('Unexpected PostgreSQL data directory')
    console.log('Local Revty cluster ready at 127.0.0.1:' + DB_PORT)
  } finally {
    await client.end()
  }
}
