import type { Role } from '../generated/client.js'
import { examples } from '../../../packages/shared/examples.js'
import { calculate, engineVersion } from '../../../packages/shared/finance.js'
import { hashPassword, digest, token, type Tx, Problem } from './security.js'

// All identifiers, domain fields, ordering and timeline instants are fixed.
// Authentication material is intentionally independent of the scenario.
const id = (n: number) => '0f4c58ef-e01c-4f3c-931a-' + String(n).padStart(12, '0')
const instant = (minutes: number) => new Date(Date.UTC(2025, 0, 6, 16, minutes))
const businessId = id(1)
const names = [
  'Maya Brooks',
  'Noah Chen',
  'Zara Patel',
  'Avery Quinn',
  'Iris James',
  'Rafa Soto',
  'Kai Reid',
  'June Park',
  'Amari Wells',
  'Eliza Reed',
]
export const roster = names.map((name, i) => {
  const role: Role = i === 0 ? 'OWNER' : i < 3 ? 'MANAGER' : 'PARTNER'
  const alias = i === 0 ? 'owner' : i < 3 ? 'manager' + i : 'partner' + (i - 2)
  return {
    id: id(10 + i),
    name,
    email: alias + '@example.test',
    role,
    status: i === 9 ? ('INACTIVE' as const) : ('ACTIVE' as const),
  }
})

export async function seedFoundation(tx: Tx) {
  const existing = await tx.business.findFirst()
  if (existing?.id === businessId) {
    const accounts = await tx.user.count({ where: { id: { in: roster.map((r) => r.id) } } })
    if (accounts === roster.length) return []
    throw new Problem(409, 'Incomplete fixture. Existing records were left untouched.')
  }
  if (
    existing ||
    (await tx.user.count()) ||
    (await tx.setupGrant.count()) ||
    (await tx.auditEvent.count())
  )
    throw new Problem(
      409,
      'Seed requires an empty workspace without an owner setup key. No changes made.',
    )
  await tx.business.create({
    data: {
      id: businessId,
      name: 'Summit Studio',
      createdAt: instant(0),
      settings: { create: { updatedAt: instant(0) } },
    },
  })
  const credentials = []
  const owner = roster[0].id
  let seq = 0
  async function event(
    actorId: string | null,
    action: string,
    targetType: string,
    targetId: string,
    changes: Record<string, string> = {},
  ) {
    seq++
    await tx.auditEvent.create({
      data: {
        id: id(100 + seq),
        businessId,
        occurredAt: instant(seq),
        actorId,
        action,
        targetType,
        targetId,
        changes,
      },
    })
  }
  for (const [i, person] of roster.entries()) {
    const { role, ...data } = person
    const password = token().slice(0, 24)
    const membershipId = id(30 + i)
    const joinedAt = instant(seq + 1)
    await tx.user.create({
      data: {
        ...data,
        createdAt: joinedAt,
        passwordHash: await hashPassword(password),
        membership: { create: { id: membershipId, businessId, role, joinedAt } },
      },
    })
    credentials.push({ email: data.email, password, status: data.status })
    await event(owner, 'ACCOUNT_CREATED', 'User', person.id, { role: i === 0 ? 'OWNER' : 'PARTNER' })
    if (i === 0) await event(owner, 'BUSINESS_CREATED', 'Business', businessId)
    if (role === 'MANAGER')
      await event(owner, 'ROLE_CHANGED', 'Membership', membershipId, { from: 'PARTNER', to: 'MANAGER' })
    if (data.status === 'INACTIVE')
      await event(owner, 'ACCOUNT_DEACTIVATED', 'User', data.id, { from: 'ACTIVE', to: 'INACTIVE' })
    if (i === 2) {
      for (const [index, email] of [roster[3].email, 'expired@example.test'].entries()) {
        const invitationId = id(50 + index)
        const createdAt = instant(seq + 1)
        const expiresAt = new Date(createdAt.getTime() + 48 * 3600_000)
        await tx.invitation.create({
          data: {
            id: invitationId,
            email,
            businessId,
            invitedBy: owner,
            digest: digest(token()),
            createdAt,
            expiresAt,
            acceptedAt: index === 0 ? instant(seq + 4) : null,
          },
        })
        await event(owner, 'INVITATION_CREATED', 'Invitation', invitationId, {
          expiresAt: expiresAt.toISOString(),
        })
      }
    }
    if (i === 3) await event(data.id, 'INVITATION_ACCEPTED', 'Invitation', id(50))
  }
  await event(null, 'LOGIN_FAILED', 'User', roster[4].id)
  await event(roster[4].id, 'LOGIN_SUCCEEDED', 'Session', id(60))
  await event(roster[4].id, 'LOGOUT', 'Session', id(60))
  for (const [i, input] of examples.entries()) {
    const createdAt = instant(60 + i)
    await tx.simulation.create({
      data: {
        id: id(200 + i),
        businessId,
        creatorId: owner,
        name: input.name,
        createdAt,
        updatedAt: createdAt,
        revisions: {
          create: {
            number: 1,
            creatorId: owner,
            input,
            engineVersion,
            results: calculate(input),
            createdAt,
          },
        },
      },
    })
  }
  return credentials
}
