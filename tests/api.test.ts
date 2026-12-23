import { beforeAll, afterAll, describe, expect, it } from 'vitest'
import { buildApp } from '../apps/api/src/app.js'
import { db, settings } from '../apps/api/src/config.js'
import { localProfile, verifyIdentity, identitySQL } from '../infrastructure/local-db.js'
import { issueKey, token, digest } from '../apps/api/src/security.js'
import { seedFoundation } from '../apps/api/src/fixtures.js'
import type { Person } from '../packages/shared/index.js'

let app: Awaited<ReturnType<typeof buildApp>>
const password = token()
const owner = {
  email: 'owner@example.test',
  name: 'Maya Brooks',
  businessName: 'Summit Studio',
  password,
}
let ownerCookie = '',
  partnerCookie = '',
  managerCookie = '',
  key = '',
  inviteCode = '',
  managerId = '',
  partnerId = ''
const input = (who: string) => ({ email: who + '@example.test', password })
function request(path: string, body?: Record<string, unknown>, cookie = '', ip = '127.0.0.1') {
  return app.inject({
    url: '/api/' + path,
    method: !body ? 'GET' : /^(admin|profile)/.test(path) ? 'PATCH' : 'POST',
    payload: body,
    remoteAddress: ip,
    headers: { origin: settings.APP_ORIGIN, 'x-revty': '1', cookie },
  })
}
async function login(who: string) {
  const result = await request('login', input(who))
  expect(result.statusCode).toBe(200)
  expect(result.cookies[0]).toMatchObject({ httpOnly: true, sameSite: 'Strict', maxAge: 43200 })
  return 'revty_session=' + result.cookies[0].value
}
async function invite(who: string, cookie: string) {
  const { email } = input(who)
  const response = await request('invitations', { email }, cookie)
  expect(response.statusCode).toBe(200)
  return response.json().code as string
}
async function accept(who: string, invitation: string) {
  return request('accept', { ...input(who), name: who, invitation })
}
const list = async () => (await request('partners', undefined, ownerCookie)).json() as Person[]
beforeAll(async () => {
  if (settings.NODE_ENV !== 'test') throw Error('Use npm test')
  const profile = localProfile('test', true)
  verifyIdentity(profile, (await db.$queryRawUnsafe<Record<string, unknown>[]>(identitySQL))[0])
  app = await buildApp()
})
afterAll(async () => {
  await app?.close()
  await db.$disconnect()
})

describe('Revty foundation on a fresh PostgreSQL database', () => {
  it('refuses swapped targets, production mode, foreign markers and privileged logins', () => {
    const profile = localProfile('test', true)
    const original = process.env.DATABASE_URL
    try {
      for (const wrong of ['revty_development', 'revty_production', 'other']) {
        process.env.DATABASE_URL = profile.url.replace('/revty_test', '/' + wrong)
        expect(() => localProfile('test', true)).toThrow('Refused')
      }
      process.env.DATABASE_URL = original
      process.env.NODE_ENV = 'production'
      expect(() => localProfile('test', true)).toThrow('Refused')
    } finally {
      process.env.NODE_ENV = 'test'
      process.env.DATABASE_URL = original
    }
    const valid = {
      db: profile.database,
      login: profile.user,
      marker: profile.marker,
      owner: 'revty',
      privileged: false,
    }
    for (const change of [
      { marker: 'foreign' },
      { owner: 'other' },
      { db: 'revty_production' },
      { login: 'revty_dev' },
      { privileged: true },
    ]) {
      expect(() => verifyIdentity(profile, { ...valid, ...change })).toThrow('Refused')
    }
  })
  it('denies the test role access to development and removes write access from inspection', async () => {
    const [rights] = await db.$queryRaw<
      { cross_access: boolean; can_read: boolean; can_write: boolean; can_see_secrets: boolean }[]
    >`
      SELECT EXISTS (SELECT 1 FROM pg_database WHERE datname='revty_development' AND has_database_privilege(current_user,oid,'CONNECT')) AS cross_access,
        has_table_privilege('revty_inspect','inspection."Partners"','SELECT') AS can_read,
        has_table_privilege('revty_inspect','"Business"','UPDATE') AS can_write,
        has_table_privilege('revty_inspect','"Session"','SELECT') AS can_see_secrets`
    expect(rights).toEqual({
      cross_access: false,
      can_read: true,
      can_write: false,
      can_see_secrets: false,
    })
  })
  it('seeds a repeatable ten-person scenario and preserves credentials on a second call', async () => {
    const rollback = new Error('fixture transaction complete')
    await expect(
      db.$transaction(
        async (tx) => {
          const accounts = await seedFoundation(tx)
          expect(accounts).toHaveLength(10)
          const rows = await tx.$queryRaw<
            { role: string; status: string }[]
          >`SELECT role,status FROM inspection."Partners"`
          expect(
            ['OWNER', 'MANAGER', 'PARTNER'].map((role) => rows.filter((x) => x.role === role).length),
          ).toEqual([1, 2, 7])
          expect(rows.filter((x) => x.status === 'INACTIVE')).toHaveLength(1)
          expect(await tx.invitation.count()).toBe(2)
          expect(await tx.auditEvent.count()).toBe(20)
          const first = await tx.user.findMany({ orderBy: { id: 'asc' } })
          expect(await seedFoundation(tx)).toEqual([])
          expect(await tx.user.findMany({ orderBy: { id: 'asc' } })).toEqual(first)
          throw rollback
        },
        { timeout: 14000 },
      ),
    ).rejects.toBe(rollback)
    expect(await db.business.count()).toBe(0)
  })
  it('starts empty, protects reads and writes and has no public registration', async () => {
    expect((await request('state')).json()).toEqual({ initialized: false, user: null })
    expect((await request('partners')).statusCode).toBe(401)
    expect((await request('admin/settings', {})).statusCode).toBe(401)
    expect((await request('register', owner)).statusCode).toBe(404)
  })
  it('denies foreign origins and missing custom headers', async () => {
    for (const headers of [
      { origin: 'https://example.test', 'x-revty': '1' },
      { origin: settings.APP_ORIGIN },
    ]) {
      expect(
        (await app.inject({ method: 'POST', url: '/api/setup', payload: owner, headers })).statusCode,
      ).toBe(403)
    }
  })
  it('rejects invalid, expired and replaced grants', async () => {
    const expired = await issueKey()
    await db.setupGrant.update({ where: { id: 1 }, data: { expiresAt: new Date(0) } })
    expect((await request('setup', { ...owner, key: expired })).statusCode).toBe(403)
    const previous = await issueKey()
    key = await issueKey()
    expect((await request('setup', { ...owner, key: previous })).statusCode).toBe(403)
    expect((await request('setup', { ...owner, key: 'fake' })).statusCode).toBe(403)
  })
  it('creates exactly one owner under concurrent submission', async () => {
    const results = await Promise.all([
      request('setup', { ...owner, key }),
      request('setup', { ...owner, key }),
    ])
    expect(results.map((r) => r.statusCode).sort()).toEqual([200, 409])
    expect(await db.business.count()).toBe(1)
    expect(await db.membership.count({ where: { role: 'OWNER' } })).toBe(1)
    expect((await db.user.findFirstOrThrow()).passwordHash).toMatch(/^\$argon2id\$/)
    await expect(issueKey()).rejects.toThrow('already exists')
  })
  it('rejects invalid credentials without exposing account existence', async () => {
    const failed = await request('login', { ...input('owner'), password: 'incorrect' })
    expect(failed.statusCode).toBe(401)
    expect(failed.body).toBe((await request('login', input('unknown'))).body)
  })
  it('authenticates using an opaque cookie and returns minimal business defaults', async () => {
    ownerCookie = await login('owner')
    const state = await request('state', undefined, ownerCookie)
    expect(state.json().user).toMatchObject({
      role: 'OWNER',
      business: { timezone: 'America/Denver', currency: 'USD' },
    })
    expect(state.body).not.toContain('password')
    expect((await db.session.findFirstOrThrow()).digest).toEqual(digest(ownerCookie.split('=')[1]))
    expect(state.headers['cache-control']).toBe('no-store')
  })
  it('allows the owner to update settings but rejects financial fields', async () => {
    const data = { name: 'Summit Studio', timezone: 'UTC', currency: 'CAD' }
    expect((await request('admin/settings', { ...data, workerShare: 25 }, ownerCookie)).statusCode).toBe(
      400,
    )
    expect((await request('admin/settings', data, ownerCookie)).statusCode).toBe(200)
    expect((await request('state', undefined, ownerCookie)).json().user.business).toEqual(data)
  })
  it('invalidates old invitations and binds acceptance to the invited email', async () => {
    const old = await invite('manager', ownerCookie)
    inviteCode = await invite('manager', ownerCookie)
    expect((await accept('manager', old)).statusCode).toBe(400)
    expect((await accept('other', inviteCode)).statusCode).toBe(400)
    expect((await accept('manager', inviteCode)).statusCode).toBe(200)
    expect((await accept('manager', inviteCode)).statusCode).toBe(400)
  })
  it('restricts partner APIs and hides private details', async () => {
    managerCookie = await login('manager')
    const person = (await list()).find((p) => p.name === 'manager')!
    managerId = person.id
    expect(person.role).toBe('PARTNER')
    expect(JSON.stringify(await list())).not.toMatch(/email|password|digest/i)
    expect((await request('admin/settings', {}, managerCookie)).statusCode).toBe(403)
    expect((await request('invitations', { email: 'no@example.test' }, managerCookie)).statusCode).toBe(
      403,
    )
    expect(
      (await request('admin/partners/' + managerId, { role: 'MANAGER' }, managerCookie)).statusCode,
    ).toBe(403)
  })
  it('enforces changed roles on the same cookie and denies owner escalation', async () => {
    expect(
      (await request('admin/partners/' + managerId, { role: 'MANAGER' }, ownerCookie)).statusCode,
    ).toBe(200)
    expect(
      (await request('admin/partners/' + managerId, { role: 'OWNER' }, managerCookie)).statusCode,
    ).toBe(400)
    expect((await request('admin/settings', {}, managerCookie)).statusCode).toBe(403)
    expect(
      (await request('invitations', { email: 'test@example.test', role: 'OWNER' }, managerCookie))
        .statusCode,
    ).toBe(400)
    expect((await accept('partner', await invite('partner', managerCookie))).statusCode).toBe(200)
    partnerCookie = await login('partner')
    partnerId = (await list()).find((p) => p.name === 'partner')!.id
    expect(
      (await request('admin/partners/' + partnerId, { role: 'MANAGER' }, managerCookie)).statusCode,
    ).toBe(403)
  })
  it('prevents self-deactivation or changes to the owner', async () => {
    const id = (await list()).find((p) => p.role === 'OWNER')!.id
    for (const cookie of [ownerCookie, managerCookie])
      expect((await request('admin/partners/' + id, { status: 'INACTIVE' }, cookie)).statusCode).toBe(
        403,
      )
  })
  it('immediately revokes all inactive sessions, including after reactivation', async () => {
    const path = 'admin/partners/' + partnerId
    expect((await request(path, { status: 'INACTIVE' }, managerCookie)).statusCode).toBe(200)
    expect((await request('partners', undefined, partnerCookie)).statusCode).toBe(401)
    expect((await request('login', input('partner'))).statusCode).toBe(401)
    expect((await request(path, { status: 'ACTIVE' }, managerCookie)).statusCode).toBe(200)
    expect((await request('partners', undefined, partnerCookie)).statusCode).toBe(401)
    partnerCookie = await login('partner')
  })
  it('enforces manager revocation immediately', async () => {
    expect(
      (await request('admin/partners/' + managerId, { role: 'PARTNER' }, ownerCookie)).statusCode,
    ).toBe(200)
    expect(
      (await request('admin/partners/' + partnerId, { status: 'INACTIVE' }, managerCookie)).statusCode,
    ).toBe(403)
  })
  it('limits profile writes and invalidates every session on password change', async () => {
    const second = await login('partner')
    expect((await request('profile', { name: 'Avery', role: 'OWNER' }, partnerCookie)).statusCode).toBe(
      400,
    )
    expect((await request('profile', { name: 'Avery' }, partnerCookie)).statusCode).toBe(200)
    const next = token()
    expect(
      (await request('password', { currentPassword: 'bad', password: next }, partnerCookie)).statusCode,
    ).toBe(400)
    expect(
      (await request('password', { currentPassword: password, password: next }, partnerCookie))
        .statusCode,
    ).toBe(200)
    for (const c of [second, partnerCookie])
      expect((await request('partners', undefined, c)).statusCode).toBe(401)
    expect((await request('login', input('partner'), '', '127.0.0.3')).statusCode).toBe(401)
    expect(
      (await request('login', { ...input('partner'), password: next }, '', '127.0.0.3')).statusCode,
    ).toBe(200)
  })
  it('rejects expired sessions on the server', async () => {
    await db.session.updateMany({ where: { userId: managerId }, data: { expiresAt: new Date(0) } })
    expect((await request('partners', undefined, managerCookie)).statusCode).toBe(401)
  })
  it('retains settings and valid sessions through application restart, then logs out', async () => {
    await app.close()
    await db.$disconnect()
    app = await buildApp()
    expect((await request('state', undefined, ownerCookie)).json().user.business.currency).toBe('CAD')
    expect((await request('logout', {}, ownerCookie)).statusCode).toBe(200)
    expect((await request('partners', undefined, ownerCookie)).statusCode).toBe(401)
  })
  it('rate limits repeated login attempts', async () => {
    for (let i = 0; i < 10; i++)
      expect((await request('login', input('missing'), '', '127.0.0.2')).statusCode).toBe(401)
    expect((await request('login', input('owner'), '', '127.0.0.2')).statusCode).toBe(429)
  })
  it('keeps secret-free, append-only history', async () => {
    const rows = await db.auditEvent.findMany()
    expect(rows.map((e) => e.action)).toEqual(
      expect.arrayContaining([
        'ACCOUNT_CREATED',
        'LOGIN_SUCCEEDED',
        'LOGIN_FAILED',
        'LOGOUT',
        'ROLE_CHANGED',
        'ACCOUNT_ACTIVATED',
        'ACCOUNT_DEACTIVATED',
        'INVITATION_CREATED',
        'INVITATION_ACCEPTED',
        'SETTINGS_CHANGED',
        'PASSWORD_CHANGED',
        'PROFILE_CHANGED',
      ]),
    )
    for (const secret of [password, key, inviteCode, ownerCookie.split('=')[1], '$argon2id'])
      expect(JSON.stringify(rows)).not.toContain(secret)
    await expect(db.auditEvent.deleteMany()).rejects.toThrow()
    await expect(db.auditEvent.updateMany({ data: { action: 'edited' } })).rejects.toThrow()
    await expect(db.$executeRaw`TRUNCATE "AuditEvent"`).rejects.toThrow()
    expect(await db.auditEvent.count()).toBe(rows.length)
  })
})
