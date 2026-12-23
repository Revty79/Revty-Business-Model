import { randomBytes, createHash } from 'node:crypto'
import argon2 from 'argon2'
import { z } from 'zod'
import type { Prisma, Role } from '../generated/client.js'
import { db } from './config.js'

export const token = () => randomBytes(32).toString('base64url')
export const digest = (value: string) => createHash('sha256').update(value).digest('hex')
export const hashPassword = (value: string) =>
  argon2.hash(value, { type: argon2.argon2id, memoryCost: 65536, timeCost: 3, parallelism: 1 })
export const verify = argon2.verify
export const password = z
  .string()
  .min(12, 'Use at least 12 characters.')
  .max(128)
  .refine((value) => value.trim().length > 0, 'Choose a password with visible characters.')
export const email = z.string().trim().max(254).toLowerCase().pipe(z.email())
export const name = z
  .string()
  .trim()
  .min(1)
  .max(80)
  .regex(/^[^\p{Cc}\p{Cf}]+$/u, 'Use a plain text name.')
export const code = z.string().trim().min(1).max(128)
export type Tx = Prisma.TransactionClient
export class Problem extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message)
  }
}

// Single-business mutations recheck authorization after acquiring the transaction lock.
// This also serializes owner bootstrap, invitation redemption and session revocation.
export function write<T>(fn: (tx: Tx) => Promise<T>) {
  return db.$transaction(
    async (tx) => {
      await tx.$queryRaw`SELECT 1 FROM pg_advisory_xact_lock(431701)`
      return fn(tx)
    },
    { timeout: 10000 },
  )
}
export async function audit(
  tx: Tx,
  businessId: string | null,
  actorId: string | null,
  action: string,
  targetType: string,
  targetId: string | null,
  changes: Prisma.InputJsonObject = {},
) {
  return tx.auditEvent.create({
    data: { businessId, actorId, action, targetType, targetId, changes, occurredAt: new Date() },
    select: { id: true },
  })
}
export async function issueKey() {
  const key = token()
  const data = { digest: digest(key), expiresAt: new Date(Date.now() + 15 * 60_000) }
  await write(async (tx) => {
    if (await tx.business.findFirst()) throw new Problem(409, 'An owner already exists.')
    await tx.setupGrant.upsert({ where: { id: 1 }, create: data, update: data })
  })
  return key
}
export async function addUser(
  tx: Tx,
  businessId: string,
  profile: { email: string; name: string; password: string },
  role: Role,
  actorId?: string,
) {
  const { password, ...details } = profile
  const user = await tx.user.create({
    data: {
      ...details,
      passwordHash: await hashPassword(password),
      membership: { create: { businessId, role } },
    },
    select: { id: true },
  })
  await audit(tx, businessId, actorId ?? user.id, 'ACCOUNT_CREATED', 'User', user.id, { role })
  return user.id
}
export async function createBusiness(
  tx: Tx,
  businessName: string,
  profile: { email: string; name: string; password: string },
) {
  const business = await tx.business.create({ data: { name: businessName, settings: { create: {} } } })
  const ownerId = await addUser(tx, business.id, profile, 'OWNER')
  await audit(tx, business.id, ownerId, 'BUSINESS_CREATED', 'Business', business.id)
  return { businessId: business.id, ownerId }
}
export async function resolveSession(tx: Tx, secret?: string) {
  if (!secret) return null
  const session = await tx.session.findUnique({
    where: { digest: digest(secret) },
    select: {
      id: true,
      expiresAt: true,
      user: {
        select: {
          id: true,
          name: true,
          email: true,
          status: true,
          membership: {
            select: {
              role: true,
              joinedAt: true,
              title: true,
              businessId: true,
              business: { include: { settings: true } },
            },
          },
        },
      },
    },
  })
  if (!session || session.expiresAt <= new Date() || session.user.status !== 'ACTIVE') return null
  const { membership, ...person } = session.user
  if (!membership?.business.settings) return null
  const { timezone, currency } = membership.business.settings
  return {
    sessionId: session.id,
    businessId: membership.businessId,
    viewer: {
      ...person,
      role: membership.role,
      joinedAt: membership.joinedAt.toISOString(),
      title: membership.title,
      business: { name: membership.business.name, timezone, currency },
    },
  }
}
export type Identity = NonNullable<Awaited<ReturnType<typeof resolveSession>>>
