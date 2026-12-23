import pg from 'pg'
import { spawnSync } from 'node:child_process'
import { createInterface } from 'node:readline/promises'
import { identitySQL, localProfile, verifyIdentity, type Profile } from './local-db.js'

const [target, action, mode] = process.argv.slice(2)
if (target !== 'test' && target !== 'development') throw Error('Invalid database target')
if (
  !['init', 'migrate', 'reset', 'seed', 'run'].includes(action) ||
  (action === 'run' && target !== 'test')
)
  throw Error('Invalid action')
const p = localProfile(target)
const { host, port, database, user, marker } = p
const env = { ...process.env, DATABASE_URL: p.url, NODE_ENV: target }
const connect = async (admin = false, db = database) => {
  const client = new pg.Client({
    host,
    port,
    database: db,
    user: admin ? 'revty' : user,
    password: admin ? process.env.POSTGRES_PASSWORD : p.password,
    connectionTimeoutMillis: 4000,
  })
  await client.connect()
  return client
}
async function provision() {
  const { POSTGRES_PASSWORD, INSPECT_PASSWORD, EDITOR_PASSWORD } = process.env
  if (
    ![POSTGRES_PASSWORD, INSPECT_PASSWORD, EDITOR_PASSWORD].every((v) => v && /^[a-f0-9]{64}$/.test(v))
  )
    throw Error('Missing local credentials')
  const bootstrap = await connect(true, 'postgres')
  try {
    await bootstrap.query('SELECT pg_advisory_lock(431702)')
    const { rows } = await bootstrap.query(
      "SELECT shobj_description(oid,'pg_database') AS marker,pg_get_userbyid(datdba) AS owner FROM pg_database WHERE datname=$1",
      [database],
    )
    if (rows.length && (rows[0].marker !== marker || rows[0].owner !== 'revty'))
      throw Error('Refusing to adopt an existing unmarked database.')
    const roles = [
      [user, p.password],
      ['revty_inspect', INSPECT_PASSWORD],
    ]
    if (target === 'development') roles.push(['revty_editor', EDITOR_PASSWORD])
    for (const [role, secret] of roles) {
      const current = await bootstrap.query(
        "SELECT shobj_description(oid,'pg_authid') AS marker FROM pg_roles WHERE rolname=$1",
        [role],
      )
      const tag = 'revty-local:' + process.env.LOCAL_INSTANCE
      if (current.rows.length) {
        if (current.rows[0].marker !== tag) throw Error('Refusing to adopt an existing role.')
      } else {
        // All SQL identifiers come from the closed list above and credentials are validated hex.
        await bootstrap.query(
          `CREATE ROLE ${role} LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT PASSWORD '${secret}'; COMMENT ON ROLE ${role} IS '${tag}'`,
        )
      }
    }
    if (!rows.length) {
      await bootstrap.query('CREATE DATABASE ' + database)
      await bootstrap.query(`COMMENT ON DATABASE ${database} IS '${marker}'`)
    }
    await bootstrap.query(`REVOKE ALL ON DATABASE ${database} FROM PUBLIC;
     GRANT CONNECT,CREATE ON DATABASE ${database} TO ${user};
     GRANT CONNECT ON DATABASE ${database} TO revty_inspect`)
    if (target === 'development')
      await bootstrap.query('GRANT CONNECT ON DATABASE revty_development TO revty_editor')
    const setup = await connect(true)
    try {
      await setup.query(`REVOKE ALL ON SCHEMA public FROM PUBLIC; ALTER SCHEMA public OWNER TO ${user}`)
    } finally {
      await setup.end()
    }
  } finally {
    await bootstrap.end()
  }
}
async function grantInspection(client: pg.Client) {
  const viewers = target === 'development' ? 'revty_inspect,revty_editor' : 'revty_inspect'
  await client.query(`CREATE SCHEMA IF NOT EXISTS inspection;
 CREATE OR REPLACE VIEW inspection."Partners" AS
   SELECT u.id,u.name,u.status,m.role,m."businessId",m."joinedAt" FROM "User" u JOIN "Membership" m ON m."userId"=u.id;
 CREATE OR REPLACE VIEW inspection."Invitations" AS
   SELECT id,"businessId","invitedBy","createdAt","expiresAt","acceptedAt" FROM "Invitation";
 GRANT USAGE ON SCHEMA public,inspection TO ${viewers};
 CREATE OR REPLACE VIEW inspection."SimulatedParticipants" AS
   SELECT r."simulationId",r.number,p.* FROM "SimulationRevision" r CROSS JOIN LATERAL
   jsonb_to_recordset(r.input->'participants') AS p(id text, name text, role text, minutes integer);
 CREATE OR REPLACE VIEW inspection."SimulatedRevenue" AS
   SELECT r."simulationId",r.number,e.* FROM "SimulationRevision" r CROSS JOIN LATERAL
   jsonb_to_recordset(r.input->'revenue') AS e(id text, description text, amount numeric);
 CREATE OR REPLACE VIEW inspection."SimulatedExpenses" AS
   SELECT r."simulationId",r.number,e.* FROM "SimulationRevision" r CROSS JOIN LATERAL
   jsonb_to_recordset(r.input->'expenses') AS e(id text, category text, description text, amount numeric);
 CREATE OR REPLACE VIEW inspection."SimulatedDistributions" AS
   SELECT r."simulationId",r.number, p.id,p.name,p.role,p.minutes,p.labor AS labor_cents,
     p.ownership AS ownership_cents,p.combined AS combined_cents,p.participation AS participation_bps
   FROM "SimulationRevision" r CROSS JOIN LATERAL jsonb_to_recordset(r.results->'participants')
   AS p(id text,name text,role text,minutes integer,labor numeric,ownership numeric,combined numeric,participation numeric);
 GRANT SELECT ON "Business","BusinessSettings","Membership","AuditEvent",inspection."Partners",inspection."Invitations",
   "Simulation","SimulationRevision",inspection."SimulatedParticipants",inspection."SimulatedRevenue",
   inspection."SimulatedExpenses",inspection."SimulatedDistributions" TO ${viewers};`)
  if (target === 'development') {
    await client.query(`GRANT UPDATE(name) ON "Business" TO revty_editor;
  CREATE OR REPLACE FUNCTION inspection.log_editor() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
    BEGIN
      INSERT INTO public."AuditEvent" (id,"businessId",action,"targetType","targetId",changes)
      VALUES(gen_random_uuid(),NEW.id,'SETTINGS_CHANGED','Business',NEW.id,
       jsonb_build_object('databaseRole',session_user,'from',OLD.name,'to',NEW.name));
      RETURN NEW;
    END; $$;
    CREATE OR REPLACE TRIGGER editor_change AFTER UPDATE OF name ON "Business"
    FOR EACH ROW WHEN (current_user = 'revty_editor' AND OLD.name IS DISTINCT FROM NEW.name)
    EXECUTE FUNCTION inspection.log_editor();`)
  }
}
function run(args: string[], variables: NodeJS.ProcessEnv = env) {
  const result = spawnSync(process.execPath, args, {
    env: variables,
    stdio: 'inherit',
    windowsHide: true,
  })
  if (result.error) throw result.error
  if (result.status !== 0) throw Error(args[0] + ' exited with ' + (result.status ?? result.signal))
}
async function verify(client: pg.Client, profile: Profile) {
  verifyIdentity(profile, (await client.query(identitySQL)).rows[0])
}
async function reset(client: pg.Client) {
  if (p.target === 'development') {
    const prompt = createInterface({ input: process.stdin, output: process.stdout })
    try {
      const answer = await prompt.question(
        'This erases ALL development data. Type RESET revty_development to confirm: ',
      )
      if (answer !== 'RESET revty_development') throw Error('Reset cancelled. No data was changed.')
    } finally {
      prompt.close()
    }
  }
  await verify(client, p)
  await client.query(
    'BEGIN; DROP SCHEMA IF EXISTS inspection CASCADE; DROP SCHEMA public CASCADE; CREATE SCHEMA public; REVOKE ALL ON SCHEMA public FROM PUBLIC; COMMIT',
  )
}
async function migrate(client: pg.Client) {
  run(['node_modules/prisma/build/index.js', 'migrate', 'deploy'])
  await grantInspection(client)
}
async function execute() {
  if (action === 'init') await provision()
  const client = await connect()
  try {
    await verify(client, p)
    if (!(await client.query('SELECT pg_try_advisory_lock(431703) AS acquired')).rows[0].acquired)
      throw Error('Database management already in progress.')
    if (action === 'run') {
      if (!['all', 'api', 'browser'].includes(mode)) throw Error('Invalid test suite')
      const testPort = process.env.TEST_PORT ?? '4397'
      const testEnv = {
        ...env,
        APP_PORT: testPort,
        APP_ORIGIN: 'http://127.0.0.1:' + testPort,
        BIND_HOST: '127.0.0.1',
      }
      for (const suite of mode === 'all' ? ['api', 'browser'] : [mode]) {
        await reset(client)
        await migrate(client)
        run(
          suite === 'api'
            ? ['node_modules/vitest/vitest.mjs', 'run']
            : ['node_modules/@playwright/test/cli.js', 'test'],
          testEnv,
        )
      }
    } else if (action === 'seed') {
      run(['--import', 'tsx', 'apps/api/src/seed.ts'])
    } else {
      if (action === 'reset') await reset(client)
      await migrate(client)
    }
    console.log(database + ' ' + action + ' complete.')
  } finally {
    await client.end()
  }
}
execute().catch((e) => {
  // Never print connection URLs, SQL strings or authentication parameters.
  console.error(
    e instanceof Error &&
      ['Refus', 'Reset', 'Database management', 'node_modules', '--import'].some((v) =>
        e.message.startsWith(v),
      )
      ? e.message
      : 'Local database operation failed. Check the database service, configuration and migrations. ' +
          (e.code ?? ''),
  )
  process.exitCode = 1
})
