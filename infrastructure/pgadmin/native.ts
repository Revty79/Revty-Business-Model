import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { localProfile } from '../local-db.js'

const { host, port } = localProfile('development')
const definitions = JSON.parse(readFileSync('infrastructure/pgadmin/servers.json', 'utf8'))
for (const server of Object.values<{ Host: string; Port: number }>(definitions.Servers)) {
  server.Host = host
  server.Port = port
}
mkdirSync('.local', { recursive: true })
writeFileSync('.local/pgadmin-servers.json', JSON.stringify(definitions, null, 2))
console.log('Import .local/pgadmin-servers.json in desktop pgAdmin. No passwords included.')
