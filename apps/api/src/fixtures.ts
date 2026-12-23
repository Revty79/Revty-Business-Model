import { model } from '../../../packages/shared/partners.js'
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
    status: i === 8 ? ('FORMER' as const) : i === 9 ? ('INACTIVE' as const) : ('ACTIVE' as const),
  }
})

export async function seedFoundation(tx: Tx, reference?: Date) {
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
        occurredAt:
          reference && action === 'PARTNER_DEPARTED'
            ? new Date(+reference - 86400000)
            : reference && action === 'ROLE_CHANGED'
              ? new Date(+reference - (85 - seq / 100) * 86400000)
              : instant(seq),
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
        profile: {
          create: {
            firstName: person.name.split(' ')[0],
            lastName: person.name.split(' ')[1],
            skills: i % 2 ? 'Design, prototyping' : 'Planning, quality review',
          },
        },
        membership: {
          create: {
            id: membershipId,
            businessId,
            role,
            joinedAt,
            title: [
              'Studio lead',
              'Operations',
              'Creative lead',
              'Illustrator',
              'Research',
              'Production',
              'Designer',
              '',
              '',
              'Coordinator',
            ][i],
          },
        },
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
            name: index === 0 ? roster[3].name : 'Dana Moss',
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
  await tx.membership.update({
    where: { userId: roster[8].id },
    data: { departedAt: reference ? new Date(+reference - 86400000) : instant(seq + 1) },
  })
  await event(owner, 'PARTNER_DEPARTED', 'User', roster[8].id, { from: 'ACTIVE', to: 'FORMER' })
  await tx.modelAcknowledgment.create({
    data: { id: id(70), userId: roster[3].id, ...model, acknowledgedAt: instant(seq + 1) },
  })
  await event(roster[3].id, 'MODEL_ACKNOWLEDGED', 'User', roster[3].id, model)
  await tx.membership.update({
    where: { userId: roster[3].id },
    data: { onboardedAt: instant(seq + 1) },
  })
  await event(roster[3].id, 'ONBOARDING_COMPLETED', 'User', roster[3].id, model)
  for (const [i, name] of ['Milo Lake', 'Piper Hill'].entries()) {
    // Fixed expiry keeps a pending example reproducible. Replace its link for a fresh 48-hour invitation.
    const expiresAt = i ? instant(seq + 2881) : new Date('2099-01-01T00:00:00Z')
    await tx.invitation.create({
      data: {
        id: id(52 + i),
        businessId,
        name,
        email: i ? 'revoked@example.test' : 'milo@example.test',
        invitedBy: owner,
        createdAt: instant(seq + 1),
        expiresAt,
        digest: digest(token()),
        revokedAt: i ? instant(seq + 2) : null,
      },
    })
    await event(owner, 'INVITATION_CREATED', 'Invitation', id(52 + i), {
      expiresAt: expiresAt.toISOString(),
    })
    if (i) await event(owner, 'INVITATION_REVOKED', 'Invitation', id(52 + i))
  }
  for (const [i, status] of (
    ['SUBMITTED', 'UNDER_REVIEW', 'INVITED', 'DECLINED', 'WITHDRAWN'] as const
  ).entries()) {
    const user = roster[i % 2 ? 4 : 3].id
    const candidate = ['Sky Linden', 'Ren Park', 'Milo Lake', 'Lane Ford', 'Nico Dawn'][i]
    await tx.recommendation.create({
      data: {
        id: id(80 + i),
        businessId,
        recommenderId: user,
        status,
        name: candidate,
        contact: candidate.split(' ')[0].toLowerCase() + '@example.test',
        skills: 'Illustration',
        reason: 'We worked together on a community poster project.',
        notes: 'Available for a conversation.',
        internalNotes: status === 'UNDER_REVIEW' ? 'Review portfolio with studio lead.' : '',
        createdAt: instant(seq + 1),
        updatedAt: instant(seq + (i ? 2 : 1)),
        invitationId: i === 2 ? id(52) : null,
      },
    })
    await event(user, 'RECOMMENDATION_SUBMITTED', 'Recommendation', id(80 + i))
    if (i)
      await event(
        status === 'WITHDRAWN' ? user : owner,
        'RECOMMENDATION_CHANGED',
        'Recommendation',
        id(80 + i),
        { from: 'SUBMITTED', to: status },
      )
  }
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
