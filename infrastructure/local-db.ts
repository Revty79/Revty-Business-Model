import { config } from 'dotenv'
config({ quiet: true })
export type Target = 'development' | 'test'
export function localProfile(target: Target, child = false) {
  const env = process.env
  const database = target === 'development' ? 'revty_development' : 'revty_test'
  const user = target === 'development' ? 'revty_dev' : 'revty_tester'
  const password = target === 'development' ? env.DEV_PASSWORD : env.TEST_PASSWORD
  const port = Number(env.DB_PORT)
  const host = '127.0.0.1'
  const url = 'postgresql://' + user + ':' + password + '@' + host + ':' + port + '/' + database
  const dev =
    'postgresql://revty_dev:' + env.DEV_PASSWORD + '@' + host + ':' + port + '/revty_development'
  const test = 'postgresql://revty_tester:' + env.TEST_PASSWORD + '@' + host + ':' + port + '/revty_test'
  if (
    !['development', 'test'].includes(target) ||
    !Number.isInteger(port) ||
    port < 1024 ||
    port > 65535 ||
    env.NODE_ENV !== (child ? target : 'development') ||
    env.DATABASE_URL !== (child ? url : dev) ||
    env.TEST_DATABASE_URL !== test ||
    ![env.LOCAL_INSTANCE, env.DEV_PASSWORD, env.TEST_PASSWORD].every(
      (v) => v && /^[a-f0-9]{64}$/.test(v),
    ) ||
    env.DEV_PASSWORD === env.TEST_PASSWORD
  ) {
    throw Error('Refused. Use the generated local configuration and the correct named database.')
  }
  return {
    target,
    host,
    port,
    user,
    password: password!,
    database,
    url,
    marker: 'revty:' + target + ':' + env.LOCAL_INSTANCE,
  }
}
export type Profile = ReturnType<typeof localProfile>
export const identitySQL = `SELECT current_database() AS db, current_user AS login,
 shobj_description(d.oid,'pg_database') AS marker, pg_get_userbyid(d.datdba) AS owner,
 r.rolsuper OR r.rolcreatedb OR r.rolcreaterole OR r.rolreplication AS privileged
 FROM pg_database d JOIN pg_roles r ON r.rolname=current_user WHERE d.datname=current_database()`
export function verifyIdentity(p: Profile, row: Record<string, unknown>) {
  if (
    row?.db !== p.database ||
    row.login !== p.user ||
    row.marker !== p.marker ||
    row.owner !== 'revty' ||
    row.privileged !== false
  )
    throw Error('Refused. Database identity, owner, local marker or role mismatch.')
}
