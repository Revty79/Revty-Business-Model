import { randomBytes } from 'node:crypto'
import { readFileSync, writeFileSync, existsSync } from 'node:fs'

if (existsSync('.env')) {
  console.log('Keeping the existing .env')
} else {
  let contents = readFileSync('.env.example', 'utf8')
  for (const key of [
    'POSTGRES_PASSWORD',
    'LOCAL_INSTANCE',
    'DEV_PASSWORD',
    'TEST_PASSWORD',
    'INSPECT_PASSWORD',
    'EDITOR_PASSWORD',
    'PGADMIN_DEFAULT_PASSWORD',
  ]) {
    const value = randomBytes(32).toString('hex')
    contents = contents
      .replace(new RegExp('^' + key + '=$', 'm'), key + '=' + value)
      .replace('REPLACE_' + key, value)
  }
  writeFileSync('.env', contents, { flag: 'wx', mode: 0o600 })
  console.log('Created .env with private local credentials.')
}
