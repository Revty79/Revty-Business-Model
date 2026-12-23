import { resolve } from 'node:path'
import Fastify, { type FastifyRequest } from 'fastify'
import cookie from '@fastify/cookie'
import helmet from '@fastify/helmet'
import rateLimit from '@fastify/rate-limit'
import serve from '@fastify/static'
import { z } from 'zod'
import { db, secure, settings } from './config.js'
import { simulationRoutes } from './simulations.js'
import {
  addUser,
  audit,
  code,
  createBusiness,
  digest,
  email,
  hashPassword,
  name,
  password,
  Problem,
  resolveSession,
  token,
  verify,
  write,
  type Identity,
  type Tx,
} from './security.js'
import type { Role, State } from '../../../packages/shared/index.js'

const cookieName = secure ? '__Host-revty' : 'revty_session'
const ttl = 12 * 3600
const cookiePolicy = { httpOnly: true, secure, sameSite: 'strict', path: '/' } as const
const profile = { name, email, password }
const limited = { config: { rateLimit: { max: 10, timeWindow: '1 minute' } } }
const denied = () => new Problem(403, 'You do not have access to this action.')
const secret = (req: FastifyRequest) => req.cookies[cookieName]
const admins: Role[] = ['OWNER', 'MANAGER']
const owners: Role[] = ['OWNER']
const zones = new Set([...Intl.supportedValuesOf('timeZone'), 'UTC'])
const currencies = new Set(Intl.supportedValuesOf('currency'))

async function requireIdentity(tx: Tx, req: FastifyRequest, roles?: Role[]) {
  const current = await resolveSession(tx, secret(req))
  if (!current) throw new Problem(401, 'Sign in again to continue.')
  if (roles && !roles.includes(current.viewer.role)) throw denied()
  return current
}
function mutate(
  req: FastifyRequest,
  roles: Role[] | undefined,
  fn: (tx: Tx, current: Identity) => Promise<void>,
) {
  return write(async (tx) => {
    await fn(tx, await requireIdentity(tx, req, roles))
    return { ok: true }
  })
}

export async function buildApp(staticWeb = false) {
  const app = Fastify({ bodyLimit: 16 * 1024, logger: false, trustProxy: false })
  await app.register(cookie)
  await app.register(helmet, {
    strictTransportSecurity: secure ? undefined : false,
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        styleSrc: ["'self'"],
        frameAncestors: ["'none'"],
        upgradeInsecureRequests: secure ? [] : null,
      },
    },
  })
  await app.register(rateLimit, { global: false })
  const dummy = await hashPassword(token())
  app.setErrorHandler((err, _, reply) => {
    if (err instanceof Problem) return reply.code(err.status).send({ error: err.message })
    if (err instanceof z.ZodError)
      return reply.code(400).send({
        error: 'Check ' + String(err.issues[0]?.path[0] ?? 'the submitted fields') + ' and try again.',
      })
    const status = (err as { statusCode?: number }).statusCode
    if (status === 429)
      return reply.code(429).send({ error: 'Too many attempts. Wait one minute and try again.' })
    if (status && status >= 400 && status < 500)
      return reply.code(status).send({ error: 'Invalid request.' })
    console.error('Request failed', err instanceof Error ? err.name : 'unknown')
    return reply.code(500).send({ error: 'Something went wrong. Please try again.' })
  })
  app.addHook('onRequest', async (req, reply) => {
    if (req.url.startsWith('/api/')) reply.header('Cache-Control', 'no-store')
    if (
      !['GET', 'HEAD'].includes(req.method) &&
      (req.headers.origin !== settings.APP_ORIGIN ||
        req.headers['x-revty'] !== '1' ||
        req.headers['content-type']?.split(';')[0] !== 'application/json')
    )
      throw denied()
  })
  app.get('/api/state', async (req): Promise<State> => {
    const session = await resolveSession(db, secret(req))
    return {
      initialized: !!session || !!(await db.business.findFirst({ select: { id: true } })),
      user: session?.viewer ?? null,
    }
  })
  app.post('/api/setup', limited, async (req) => {
    const { key, businessName, ...person } = z
      .strictObject({ ...profile, key: code, businessName: name })
      .parse(req.body)
    await write(async (tx) => {
      if (await tx.business.findFirst())
        throw new Problem(409, 'An owner already exists. Sign in instead.')
      const grant = await tx.setupGrant.deleteMany({
        where: { digest: digest(key), expiresAt: { gt: new Date() } },
      })
      if (!grant.count)
        throw new Problem(403, 'Invalid or expired setup key. Generate a new one from the terminal.')
      await createBusiness(tx, businessName, person)
    })
    return { ok: true }
  })
  app.post('/api/login', limited, async (req, reply) => {
    const input = z.strictObject({ email, password: z.string().min(1).max(128) }).parse(req.body)
    const user = await db.user.findUnique({
      where: { email: input.email },
      select: { id: true, passwordHash: true },
    })
    const valid = await verify(user?.passwordHash ?? dummy, input.password)
    const raw = token()
    const success = await write(async (tx) => {
      const latest =
        user && (await tx.user.findUnique({ where: { id: user.id }, include: { membership: true } }))
      const businessId = latest?.membership?.businessId ?? (await tx.business.findFirst())?.id ?? null
      if (
        !valid ||
        !latest?.membership ||
        latest.status !== 'ACTIVE' ||
        latest.passwordHash !== user?.passwordHash
      ) {
        await audit(tx, businessId, null, 'LOGIN_FAILED', 'User', user?.id ?? null)
        return false
      }
      await tx.session.deleteMany({ where: { expiresAt: { lte: new Date() } } })
      const session = await tx.session.create({
        data: { digest: digest(raw), userId: latest.id, expiresAt: new Date(Date.now() + ttl * 1000) },
      })
      await audit(tx, businessId, latest.id, 'LOGIN_SUCCEEDED', 'Session', session.id)
      return true
    })
    if (!success) throw new Problem(401, 'Email or password is incorrect, or the account is inactive.')
    reply.setCookie(cookieName, raw, { ...cookiePolicy, maxAge: ttl })
    return { ok: true }
  })
  app.post('/api/logout', async (req, reply) => {
    await write(async (tx) => {
      const identity = await resolveSession(tx, secret(req))
      if (!identity) return
      await tx.session.delete({ where: { id: identity.sessionId } })
      await audit(tx, identity.businessId, identity.viewer.id, 'LOGOUT', 'Session', identity.sessionId)
    })
    reply.clearCookie(cookieName, cookiePolicy)
    return { ok: true }
  })
  app.patch('/api/profile', async (req) =>
    mutate(req, undefined, async (tx, { viewer, businessId }) => {
      const data = z.strictObject({ name }).parse(req.body)
      await tx.user.update({ where: { id: viewer.id }, data })
      await audit(tx, businessId, viewer.id, 'PROFILE_CHANGED', 'User', viewer.id, { fields: ['name'] })
    }),
  )
  app.post('/api/password', limited, async (req, reply) => {
    const result = await mutate(req, undefined, async (tx, { viewer, businessId }) => {
      const input = z
        .strictObject({ currentPassword: z.string().min(1).max(128), password })
        .parse(req.body)
      const user = await tx.user.findUniqueOrThrow({ where: { id: viewer.id } })
      if (!(await verify(user.passwordHash, input.currentPassword)))
        throw new Problem(400, 'Current password is incorrect.')
      if (input.password === input.currentPassword)
        throw new Problem(400, 'Choose a different password.')
      await tx.user.update({
        where: { id: user.id },
        data: { passwordHash: await hashPassword(input.password) },
      })
      await tx.session.deleteMany({ where: { userId: user.id } })
      await audit(tx, businessId, user.id, 'PASSWORD_CHANGED', 'User', user.id)
    })
    reply.clearCookie(cookieName, cookiePolicy)
    return result
  })
  app.get('/api/partners', async (req) => {
    const { businessId, viewer } = await requireIdentity(db, req)
    const members = await db.membership.findMany({
      where: { businessId, ...(viewer.role === 'PARTNER' ? { user: { status: 'ACTIVE' } } : {}) },
      select: { role: true, user: { select: { name: true, id: true, status: true } } },
      orderBy: [{ role: 'asc' }, { joinedAt: 'asc' }],
    })
    return members.map(({ role, user }) => ({ ...user, role }))
  })
  app.patch('/api/admin/partners/:id', async (req) =>
    mutate(req, admins, async (tx, { businessId, viewer }) => {
      const { id } = z.object({ id: z.uuid() }).parse(req.params)
      const input = z
        .union([
          z.strictObject({ role: z.enum(['PARTNER', 'MANAGER']) }),
          z.strictObject({ status: z.enum(['ACTIVE', 'INACTIVE']) }),
        ])
        .parse(req.body)
      const target = await tx.membership.findFirst({
        where: { userId: id, businessId },
        include: { user: { select: { status: true } } },
      })
      if (
        !target ||
        target.role === 'OWNER' ||
        viewer.id === id ||
        (viewer.role === 'MANAGER' && (target.role !== 'PARTNER' || 'role' in input))
      )
        throw denied()
      if ('role' in input) {
        if (input.role === target.role) return
        await tx.membership.update({ where: { id: target.id }, data: input })
        await audit(tx, businessId, viewer.id, 'ROLE_CHANGED', 'Membership', target.id, {
          from: target.role,
          to: input.role,
        })
      } else {
        if (input.status === target.user.status) return
        await tx.user.update({ where: { id }, data: input })
        if (input.status === 'INACTIVE') await tx.session.deleteMany({ where: { userId: id } })
        await audit(
          tx,
          businessId,
          viewer.id,
          input.status === 'ACTIVE' ? 'ACCOUNT_ACTIVATED' : 'ACCOUNT_DEACTIVATED',
          'User',
          id,
          { from: target.user.status, to: input.status },
        )
      }
    }),
  )
  app.patch('/api/admin/settings', async (req) =>
    mutate(req, owners, async (tx, { viewer, businessId }) => {
      const input = z
        .strictObject({
          name,
          timezone: z.string().refine((v) => zones.has(v)),
          currency: z.string().refine((v) => currencies.has(v)),
        })
        .parse(req.body)
      await tx.business.update({
        where: { id: businessId },
        data: {
          name: input.name,
          settings: { update: { currency: input.currency, timezone: input.timezone } },
        },
      })
      await audit(tx, businessId, viewer.id, 'SETTINGS_CHANGED', 'Business', businessId, {
        from: { ...viewer.business },
        to: input,
      })
    }),
  )
  app.post('/api/invitations', limited, async (req) =>
    write(async (tx) => {
      const { businessId, viewer } = await requireIdentity(tx, req, admins)
      const input = z.strictObject({ email }).parse(req.body)
      if (await tx.user.findUnique({ where: input }))
        throw new Problem(409, 'That email is already registered.')
      const raw = token()
      const data = {
        businessId,
        invitedBy: viewer.id,
        digest: digest(raw),
        createdAt: new Date(),
        expiresAt: new Date(Date.now() + 48 * 3600_000),
      }
      const invite = await tx.invitation.upsert({
        where: input,
        create: { ...data, ...input },
        update: data,
      })
      await audit(tx, businessId, viewer.id, 'INVITATION_CREATED', 'Invitation', invite.id, {
        expiresAt: data.expiresAt.toISOString(),
      })
      return { code: raw, expiresAt: data.expiresAt.toISOString() }
    }),
  )
  app.post('/api/accept', limited, async (req) => {
    const { invitation, ...person } = z.strictObject({ ...profile, invitation: code }).parse(req.body)
    await write(async (tx) => {
      const invite = await tx.invitation.findFirst({
        where: {
          email: person.email,
          digest: digest(invitation),
          acceptedAt: null,
          expiresAt: { gt: new Date() },
        },
      })
      if (!invite)
        throw new Problem(400, 'Check your email and invitation code, or ask for a new invitation.')
      const userId = await addUser(tx, invite.businessId, person, 'PARTNER')
      await tx.invitation.update({ where: { id: invite.id }, data: { acceptedAt: new Date() } })
      await audit(tx, invite.businessId, userId, 'INVITATION_ACCEPTED', 'Invitation', invite.id)
    })
    return { ok: true }
  })
  simulationRoutes(app, (tx, req) => requireIdentity(tx, req, owners))
  if (staticWeb) {
    await app.register(serve, { root: resolve('apps/web/dist') })
    app.setNotFoundHandler((req, reply) => {
      if (
        req.method === 'GET' &&
        !req.url.startsWith('/api/') &&
        req.headers.accept?.includes('text/html')
      )
        return reply.sendFile('index.html')
      return reply.code(404).send({ error: 'Not found.' })
    })
  }
  return app
}
