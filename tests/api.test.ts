import { inventoryTests } from './inventory-api.js'
import { ledgerTests } from './ledger-api.js'
import { financialTests } from './financial-api.js'
import { ideaTests } from './ideas-api.js'
import { trainingTests } from './learning-api.js'
import { taskTests } from './tasks-api.js'
import { seedTasks } from '../apps/api/src/tasks/fixtures.js'
import { messageTests } from './messages-api.js'
import { seedMessages } from '../apps/api/src/messages/fixtures.js'
import { scheduleTests } from './schedule-api.js'
import { seedSchedule } from '../apps/api/src/schedule/fixtures.js'
import { seedTime } from '../apps/api/src/time/fixtures.js'
import { readTime } from '../apps/api/src/time/routes.js'
import { team } from '../apps/api/src/time/core.js'
import { periods, participation, defaults } from '../packages/shared/time.js'
import { timeTests } from './time-api.js'
import { model } from '../packages/shared/partners.js'
const review = { ...model, agreed: true }
import { beforeAll, afterAll, describe, expect, it } from 'vitest'
import { buildApp } from '../apps/api/src/app.js'
import { db, settings } from '../apps/api/src/config.js'
import { localProfile, verifyIdentity, identitySQL } from '../infrastructure/local-db.js'
import { issueKey, token, digest } from '../apps/api/src/security.js'
import { seedFoundation } from '../apps/api/src/fixtures.js'
import type { Person } from '../packages/shared/index.js'
import { examples } from '../packages/shared/examples.js'
import { calculate, engineVersion } from '../packages/shared/finance.js'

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
    method: !body ? 'GET' : /^(admin|profile|recommendations\/)/.test(path) ? 'PATCH' : 'POST',
    payload: body,
    remoteAddress: ip,
    headers: { origin: settings.APP_ORIGIN, 'x-revty': '1', cookie },
  })
}
async function login(who: string) {
  const result = await request('login', input(who))
  expect(result.statusCode).toBe(200)
  expect(result.cookies[0]).toMatchObject({ httpOnly: true, sameSite: 'Strict', maxAge: 43200 })
  return result.cookies[0].name + '=' + result.cookies[0].value
}
async function invite(who: string, cookie: string) {
  const { email } = input(who)
  const response = await request('invitations', { email, name: who }, cookie)
  expect(response.statusCode).toBe(200)
  return response.json().code as string
}
async function accept(who: string, invitation: string) {
  return request('accept', {
    ...input(who),
    name: who,
    firstName: who,
    lastName: 'Example',
    review,
    invitation,
  })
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
          expect(rows.filter((x) => x.status === 'FORMER')).toHaveLength(1)
          expect(rows.filter((x) => x.status === 'ACTIVE')).toHaveLength(8)
          expect(await tx.invitation.count()).toBe(4)
          expect(await tx.auditEvent.count()).toBe(35)
          expect(await tx.recommendation.count()).toBe(5)
          expect(await tx.modelAcknowledgment.count()).toBe(1)
          const invites = await tx.$queryRaw<
            { status: string }[]
          >`SELECT status FROM inspection."Invitations"`
          expect(invites.map((r) => r.status).sort()).toEqual([
            'Accepted',
            'Expired',
            'Pending',
            'Revoked',
          ])
          expect(await tx.simulation.count()).toBe(examples.length)
          expect(await tx.simulationRevision.count()).toBe(examples.length)
          const first = await tx.user.findMany({ orderBy: { id: 'asc' } })
          expect(await seedFoundation(tx)).toEqual([])
          expect(await tx.user.findMany({ orderBy: { id: 'asc' } })).toEqual(first)
          const now = new Date('2026-03-01T08:00:00Z')
          await seedTime(tx, now)
          await seedSchedule(tx, now)
          await seedMessages(tx, now)
          await seedTasks(tx, now)
          const businessId = (await tx.business.findFirstOrThrow()).id
          const people = await team(tx, businessId)
          const data = await readTime({ tx, businessId, people, me: people[0], hours: defaults, now })
          expect(data.schedule.shifts.length).toBeGreaterThan(40)
          expect(data.schedule.exchanges).toHaveLength(4)
          expect(data.schedule.shifts.some((s) => s.start > +now + 28 * 86400000)).toBe(true)
          expect(data.entries.filter((r) => r.end === null)).toHaveLength(4)
          expect(
            data.entries.some((r) => r.requests.some((q) => q.decisions.some((d) => d.override))),
          ).toBe(true)
          const months = await tx.$queryRaw<
            { month: Date; name: string; acceptedMinutes: unknown; confirmedPercent: unknown }[]
          >`SELECT * FROM inspection."MonthlyParticipation"`
          expect(months.length).toBeGreaterThan(25)
          for (const row of months) {
            const w = periods(+now, data.zone, row.month.toISOString().slice(0, 7)).month
            const p = participation(data, w, +now).find((m) => m.name === row.name)!
            expect(Number(row.acceptedMinutes)).toBe(p.confirmed)
            if (p.share !== null) expect(Number(row.confirmedPercent)).toBeCloseTo(p.share, 8)
          }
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
    const pending = (await request('invitations', undefined, ownerCookie)).json()[0]
    expect(
      (await request('invitations', { email: input('manager').email, name: 'manager' }, ownerCookie))
        .statusCode,
    ).toBe(409)
    inviteCode = (
      await request('invitations/' + pending.id + '/change', { action: 'renew' }, ownerCookie)
    ).json().code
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
  const privateText = 'confidential review detail'
  const notes = 'manager-only contact'
  const details = (id: string, cookie: string) => request('partners/' + id, undefined, cookie)
  const admin = (id: string, fields: Record<string, string>, cookie: string) =>
    request('admin/partners/' + id, fields, cookie)
  let third = '',
    otherId = '',
    otherCookie = '',
    candidateId = ''
  it('accepts only explicit versioned acknowledgment and one concurrent owner-issued manager invitation', async () => {
    const fields = {
      ...input('other'),
      name: 'Other',
      role: 'MANAGER',
      message: 'Welcome to the studio',
    }
    const { password: _, ...data } = fields
    expect((await request('invitations', data, managerCookie)).statusCode).toBe(403)
    expect(
      (await request('invitations', { name: 'Existing', email: input('owner').email }, ownerCookie))
        .statusCode,
    ).toBe(409)
    const grant = (await request('invitations', data, ownerCookie)).json()
    third = grant.code
    expect(
      (await request('invitations/' + grant.id + '/change', { action: 'renew' }, managerCookie))
        .statusCode,
    ).toBe(403)
    const info = await request('invitation-preview', { invitation: third })
    expect(info.json()).toEqual({
      business: 'Summit Studio',
      role: 'MANAGER',
      name: 'Other',
      message: data.message,
    })
    const signup = {
      ...input('other'),
      name: 'Jordan',
      firstName: 'Jo',
      lastName: 'Gray',
      invitation: third,
    }
    for (const extra of [
      {},
      { review: { ...review, agreed: false } },
      { review: { ...review, modelVersion: 'old' } },
      { review, role: 'OWNER' },
    ])
      expect((await request('accept', { ...signup, ...extra })).statusCode).toBe(400)
    const both = await Promise.all(
      [0, 1].map(() => request('accept', { ...signup, review }, undefined, '127.0.0.6')),
    )
    expect(both.map((r) => r.statusCode).sort()).toEqual([200, 400])
    const cookie = both.find((r) => r.statusCode === 200)!.cookies[0]
    otherCookie = cookie.name + '=' + cookie.value
    const me = (await request('state', undefined, otherCookie)).json().user
    otherId = me.id
    expect(me.role).toBe('MANAGER')
    expect((await details(otherId, otherCookie)).json()).toMatchObject({
      firstName: 'Jo',
      lastName: 'Gray',
      onboardedAt: expect.any(String),
      acknowledgedAt: expect.any(String),
    })
    expect(await db.modelAcknowledgment.findFirst({ where: { userId: me.id } })).toMatchObject(model)
    expect(
      (await request('invitations/' + grant.id + '/change', { action: 'renew' }, ownerCookie))
        .statusCode,
    ).toBe(409)
  })
  it('enforces expiration, revocation and renewal while keeping invite and login details private', async () => {
    const body = { name: 'Prospect', email: 'expired@example.test' }
    const grant = (await request('invitations', body, ownerCookie)).json()
    const path = 'invitations/' + grant.id + '/change'
    await db.invitation.update({ where: { id: grant.id }, data: { expiresAt: new Date(0) } })
    expect((await request('invitation-preview', { invitation: grant.code })).statusCode).toBe(400)
    const signup = {
      ...body,
      invitation: grant.code,
      password,
      firstName: 'Anonymous',
      lastName: 'Person',
      review,
    }
    expect((await request('accept', signup, undefined, '127.0.0.7')).statusCode).toBe(400)
    expect((await request(path, { action: 'renew' }, partnerCookie)).statusCode).toBe(403)
    const renewed = (await request(path, { action: 'renew' }, managerCookie)).json()
    expect(renewed.code).not.toBe(grant.code)
    expect((await request(path, { action: 'revoke' }, managerCookie)).statusCode).toBe(200)
    expect(
      (await request('accept', { ...signup, invitation: renewed.code }, undefined, '127.0.0.7'))
        .statusCode,
    ).toBe(400)
    expect((await request('invitations', undefined, partnerCookie)).statusCode).toBe(403)
    const listing = await request('invitations', undefined, ownerCookie)
    for (const secret of [third, renewed.code, grant.code, 'digest', 'manager@example.test'])
      expect(listing.body).not.toContain(secret)
  })
  it('keeps private profile fields opt-in and separates responsibilities from personal information', async () => {
    const data = {
      name: 'Avery',
      firstName: 'Avery',
      lastName: 'Quinn',
      bio: 'Studio partner',
      skills: 'Art',
      contactPreference: notes,
      shareWithManagement: false,
    }
    expect((await request('profile', data, partnerCookie)).statusCode).toBe(200)
    expect((await details(partnerId, ownerCookie)).body).not.toContain(notes)
    expect((await details(partnerId, partnerCookie)).json()).toMatchObject(data)
    await request('profile', { ...data, shareWithManagement: true }, partnerCookie)
    expect((await details(partnerId, managerCookie)).json().contactPreference).toBe(notes)
    expect((await request('partners', undefined, partnerCookie)).body).not.toContain(notes)
    expect((await details(managerId, partnerCookie)).body).not.toMatch(
      /email|credential|history|password|contactPreference|digest/i,
    )
    expect((await admin(partnerId, { title: 'Production' }, managerCookie)).statusCode).toBe(200)
    expect((await admin(otherId, { title: 'Changed' }, managerCookie)).statusCode).toBe(403)
    expect((await admin(partnerId, { name: 'Other' }, ownerCookie)).statusCode).toBe(400)
    expect((await request('profile', { ...data, title: 'Owner' }, partnerCookie)).statusCode).toBe(400)
    expect((await details(partnerId, ownerCookie)).json().title).toBe('Production')
  })
  it('records a voluntary existing account review once with append-only protection', async () => {
    const me = (await request('state', undefined, ownerCookie)).json().user
    expect((await details(me.id, ownerCookie)).json().acknowledgedAt).toBeNull()
    for (let i = 0; i < 2; i++)
      expect((await request('acknowledge', review, ownerCookie)).statusCode).toBe(200)
    expect(await db.modelAcknowledgment.count({ where: { userId: me.id } })).toBe(1)
    await expect(db.modelAcknowledgment.deleteMany()).rejects.toThrow()
    expect((await details(me.id, ownerCookie)).json().onboardedAt).toBeNull()
  })
  const proposal = {
    name: 'Drew Hill',
    contact: 'drew@example.test',
    skills: 'Design',
    reason: 'Worked together',
  }
  it('restricts reviews, protects unrelated recommendations and lets the author withdraw', async () => {
    expect((await request('recommendations', proposal)).statusCode).toBe(401)
    const own = { ...proposal, name: 'Fin Lee', contact: 'fin@example.test' }
    const id = (await request('recommendations', own, managerCookie)).json().id
    const path = 'recommendations/' + id
    expect((await request('recommendations', undefined, partnerCookie)).json()).toEqual([])
    expect((await request(path, { status: 'WITHDRAWN' }, partnerCookie)).statusCode).toBe(403)
    expect((await request(path, { status: 'WITHDRAWN' }, managerCookie)).statusCode).toBe(200)
    expect((await request(path, { status: 'DECLINED' }, ownerCookie)).statusCode).toBe(409)
    const second = (await request('recommendations', proposal, partnerCookie)).json().id
    expect(
      (await request('recommendations/' + second, { status: 'DECLINED' }, ownerCookie)).statusCode,
    ).toBe(200)
  })
  it('converts an open recommendation once and never creates an account during review', async () => {
    const count = await db.user.count()
    candidateId = (await request('recommendations', proposal, partnerCookie)).json().id
    const path = 'recommendations/' + candidateId
    const progress = { status: 'UNDER_REVIEW', internalNotes: privateText }
    expect((await request(path, progress, partnerCookie)).statusCode).toBe(403)
    expect((await request(path, progress, managerCookie)).statusCode).toBe(200)
    expect((await request('recommendations', undefined, partnerCookie)).body).not.toContain(privateText)
    const payload = { recommendationId: candidateId, name: proposal.name, email: proposal.contact }
    const result = await request('invitations', payload, managerCookie)
    expect(result.statusCode).toBe(200)
    expect(
      (
        await request(
          'invitations',
          { ...payload, email: 'copy@example.test' },
          ownerCookie,
          '127.0.0.6',
        )
      ).statusCode,
    ).toBe(409)
    expect((await request(path, { status: 'WITHDRAWN' }, partnerCookie)).statusCode).toBe(409)
    expect(await db.user.count()).toBe(count)
    expect(await db.recommendation.findUnique({ where: { id: candidateId } })).toMatchObject({
      status: 'INVITED',
      invitationId: result.json().id,
      recommenderId: partnerId,
    })
  })
  it('limits departure and restoration to the owner, preserves identity and invalidates sessions', async () => {
    const old = await db.membership.findUniqueOrThrow({ where: { userId: partnerId } })
    expect((await admin(otherId, { status: 'INACTIVE' }, managerCookie)).statusCode).toBe(403)
    expect((await admin(partnerId, { status: 'FORMER' }, managerCookie)).statusCode).toBe(403)
    expect(
      (await admin(partnerId, { status: 'FORMER', reason: privateText }, ownerCookie)).statusCode,
    ).toBe(200)
    expect((await details(partnerId, ownerCookie)).json().departedAt).toBeTruthy()
    expect((await request('state', undefined, partnerCookie)).json().user).toBeNull()
    expect((await request('login', input('partner'), undefined, '127.0.0.5')).statusCode).toBe(401)
    expect((await admin(partnerId, { status: 'ACTIVE' }, managerCookie)).statusCode).toBe(403)
    expect((await admin(partnerId, { status: 'ACTIVE' }, ownerCookie)).statusCode).toBe(200)
    expect((await request('partners', undefined, partnerCookie)).statusCode).toBe(401)
    expect(await db.membership.findUnique({ where: { userId: partnerId } })).toMatchObject({
      id: old.id,
      joinedAt: old.joinedAt,
      departedAt: null,
    })
    const restored = await request('login', input('partner'), undefined, '127.0.0.5')
    partnerCookie = restored.cookies[0].name + '=' + restored.cookies[0].value
  })
  it('projects a scoped timeline with actors, protects reasons and redacts inspection views', async () => {
    const adminView = await details(partnerId, ownerCookie)
    const personal = await details(partnerId, partnerCookie)
    expect(adminView.body).toContain(privateText)
    expect(personal.body).not.toContain(privateText)
    const history = personal.json().history
    expect(history.map((x: { action: string }) => x.action)).toEqual(
      expect.arrayContaining([
        'ACCOUNT_CREATED',
        'INVITATION_CREATED',
        'INVITATION_ACCEPTED',
        'RESPONSIBILITY_CHANGED',
        'MODEL_ACKNOWLEDGED',
        'ONBOARDING_COMPLETED',
        'PARTNER_DEPARTED',
        'PARTNER_RESTORED',
        'RECOMMENDATION_CHANGED',
      ]),
    )
    expect(history.every((x: { actor: string; occurredAt: string }) => x.actor && x.occurredAt)).toBe(
      true,
    )
    const auditText = JSON.stringify(await db.auditEvent.findMany())
    for (const secret of [third, privateText, notes, proposal.contact])
      expect(auditText).not.toContain(secret)
    const views = await db.$queryRaw<
      { table_name: string; column_name: string }[]
    >`SELECT table_name,column_name FROM information_schema.columns WHERE table_schema='inspection'`
    expect(new Set(views.map((r) => r.table_name))).toEqual(expect.objectContaining({ size: 108 }))
    expect(views.map((r) => r.column_name).join(' ')).not.toMatch(
      /email|contact|digest|notes|password|reason|token/i,
    )
  })
  let scenarioId = ''
  it('recalculates a saved scenario server-side with no account or membership changes', async () => {
    const people = await list()
    const input = { ...examples[0], notes: 'My historical notes', cash: '150.03', target: '42' }
    const response = await request('simulations', { input }, ownerCookie)
    expect(response.statusCode).toBe(200)
    const stored = response.json()
    scenarioId = stored.scenario.id
    expect(stored).toMatchObject({ number: 1, input, engineVersion, results: calculate(input) })
    expect((await request('simulations/' + scenarioId, undefined, ownerCookie)).json()).toEqual(stored)
    expect(await list()).toEqual(people)
    expect(await db.user.count()).toBe(people.length)
  })
  it('denies every simulator operation to guests, managers and partners', async () => {
    for (const cookie of ['', managerCookie, partnerCookie]) {
      const path = 'simulations/' + scenarioId
      for (const result of await Promise.all([
        request('simulations', undefined, cookie),
        request(path, undefined, cookie),
        request('simulations', { input: examples[1] }, cookie),
        request('simulations', { input: examples[1], id: scenarioId, expectedRevision: 1 }, cookie),
        request(path + '/copy', { name: 'Copy', revision: 1 }, cookie),
        request(path + '/archive', { archive: true, expectedRevision: 1 }, cookie),
      ]))
        expect(result.statusCode).toBe(cookie ? 403 : 401)
    }
  })
  it('rejects forged allocations, invalid precision and duplicate simulated owners', async () => {
    for (const body of [
      { input: examples[0], results: { pool: '1000000' } },
      { input: { ...examples[0], ownerShare: 20 } },
      { input: { ...examples[0], reserve: '0.001' } },
      {
        input: {
          ...examples[0],
          participants: examples[0].participants.map((p) => ({ ...p, role: 'OWNER' })),
        },
      },
    ])
      expect((await request('simulations', body, ownerCookie)).statusCode).toBe(400)
    expect(await db.simulation.count()).toBe(1)
  })
  it('preserves immutable revisions on rename, rejects stale edits and reopens history', async () => {
    const input = { ...examples[2], name: 'Renamed month' }
    const body = { input, id: scenarioId, expectedRevision: 1 }
    const results = await Promise.all([
      request('simulations', body, ownerCookie),
      request('simulations', body, ownerCookie),
    ])
    expect(results.map((r) => r.statusCode).sort()).toEqual([200, 409])
    const latest = (await request('simulations/' + scenarioId, undefined, ownerCookie)).json()
    expect(latest).toMatchObject({
      scenario: { name: input.name, revision: 2 },
      number: 2,
      input,
      results: calculate(input),
    })
    const old = (
      await request('simulations/' + scenarioId + '?revision=1', undefined, ownerCookie)
    ).json()
    expect(old.input.notes).toBe('My historical notes')
    expect(old.results).toEqual(calculate(old.input))
    expect(
      (await request('simulations/' + scenarioId + '?revision=3', undefined, ownerCookie)).statusCode,
    ).toBe(404)
    await expect(
      db.simulationRevision.updateMany({ data: { engineVersion: 'edited' } }),
    ).rejects.toThrow()
    await expect(db.simulationRevision.deleteMany()).rejects.toThrow()
    await expect(db.$executeRaw`TRUNCATE "SimulationRevision"`).rejects.toThrow()
  })
  it('duplicates a selected revision independently and compares the two saved snapshots', async () => {
    const copy = (
      await request(
        'simulations/' + scenarioId + '/copy',
        { revision: 1, name: 'Alternative' },
        ownerCookie,
      )
    ).json()
    expect(copy.scenario.id).not.toBe(scenarioId)
    const [a, b] = await Promise.all(
      [scenarioId, copy.scenario.id].map(async (id) =>
        (await request('simulations/' + id, undefined, ownerCookie)).json(),
      ),
    )
    expect([a.results.profit, b.results.profit]).toEqual(['-500000', '3000000'])
    expect(b.input.name).toBe('Alternative')
    expect(b.number).toBe(1)
    expect((await request('simulations', undefined, ownerCookie)).json()).toHaveLength(2)
  })
  it('archives and restores without losing history or editing archived inputs', async () => {
    const path = 'simulations/' + scenarioId + '/archive'
    expect((await request(path, { archive: true, expectedRevision: 2 }, ownerCookie)).statusCode).toBe(
      200,
    )
    const archived = (await request('simulations/' + scenarioId, undefined, ownerCookie)).json()
    expect(archived.scenario.archivedAt).toBeTruthy()
    expect(
      (
        await request(
          'simulations',
          { input: examples[1], id: scenarioId, expectedRevision: 2 },
          ownerCookie,
        )
      ).statusCode,
    ).toBe(409)
    expect((await request(path, { archive: false, expectedRevision: 2 }, ownerCookie)).statusCode).toBe(
      200,
    )
    expect(
      (await request('simulations/' + scenarioId, undefined, ownerCookie)).json().scenario.archivedAt,
    ).toBeNull()
    expect(await db.simulationRevision.count({ where: { simulationId: scenarioId } })).toBe(2)
  })
  it('provides read-only inspection of all four detailed views', async () => {
    const [row] = await db.$queryRaw<Array<Record<string, number | boolean>>>`SELECT
       (SELECT count(*)::int FROM inspection."SimulatedParticipants") AS people,
       (SELECT count(*)::int FROM inspection."SimulatedRevenue") AS revenue,
       (SELECT count(*)::int FROM inspection."SimulatedExpenses") AS expenses,
       (SELECT count(*)::int FROM inspection."SimulatedDistributions") AS results,
       has_table_privilege('revty_inspect','"SimulationRevision"','SELECT') AS readable,
       has_table_privilege('revty_inspect','"Simulation"','UPDATE') AS writable`
    expect(row).toEqual({
      people: 12,
      revenue: 3,
      expenses: 3,
      results: 12,
      readable: true,
      writable: false,
    })
    expect(await db.auditEvent.count({ where: { action: { startsWith: 'SIMULATION_' } } })).toBe(5)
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
  it('withdraws pending links when authority ends and refreshes scoped review visibility', async () => {
    const recommendation = await db.recommendation.findUniqueOrThrow({ where: { id: candidateId } })
    const id = recommendation.invitationId!
    expect((await db.invitation.findUniqueOrThrow({ where: { id } })).revokedAt).not.toBeNull()
    expect(
      (await request('invitations/' + id + '/change', { action: 'renew' }, managerCookie)).statusCode,
    ).toBe(403)
    const visible = await request('recommendations', undefined, managerCookie)
    expect(visible.json()).toEqual([
      expect.objectContaining({
        recommenderId: managerId,
        status: 'WITHDRAWN',
        contact: 'fin@example.test',
      }),
    ])
    expect(visible.json()[0]).not.toHaveProperty('internalNotes')
    expect(visible.body).not.toContain(proposal.contact)
    expect(visible.body).not.toContain(candidateId)
    const result = (await details(managerId, managerCookie)).json()
    expect(result.history.map((h: { action: string }) => h.action)).toContain('ROLE_CHANGED')
    expect((await admin(otherId, { status: 'INACTIVE' }, ownerCookie)).statusCode).toBe(200)
    expect((await request('partners', undefined, otherCookie)).statusCode).toBe(401)
    expect((await admin(otherId, { status: 'ACTIVE' }, ownerCookie)).statusCode).toBe(200)
    expect((await request('partners', undefined, otherCookie)).statusCode).toBe(401)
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
timeTests(() => app)
scheduleTests(() => app)
messageTests(() => app)
taskTests(() => app)
trainingTests(() => app)
ideaTests(() => app)
financialTests(() => app)
ledgerTests(() => app)
inventoryTests(() => app)
