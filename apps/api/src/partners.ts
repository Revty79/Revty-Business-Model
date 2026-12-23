import { memberChanged } from './time/core.js'
import type { FastifyInstance, FastifyRequest } from 'fastify'
import { z } from 'zod'
import type { Role } from '../../../packages/shared/index.js'
import { manages, model, pendingReview } from '../../../packages/shared/partners.js'
import { audit, write, name, Problem, type Tx, type Identity } from './security.js'
import { db } from './config.js'

export type Guard = (tx: Tx, req: FastifyRequest, roles?: Role[]) => Promise<Identity>
export const admins: Role[] = ['OWNER', 'MANAGER']
export const idOf = (req: FastifyRequest) => z.object({ id: z.uuid() }).parse(req.params).id
export const denied = () => new Problem(403, 'You do not have access to this action.')
const short = z.string().trim().max(240)
export const acknowledgment = z.strictObject({
  agreed: z.literal(true),
  modelVersion: z.literal(model.modelVersion),
  explanationVersion: z.literal(model.explanationVersion),
})
export async function recordReview(tx: Tx, businessId: string, userId: string) {
  if (await tx.modelAcknowledgment.findFirst({ where: { userId, ...model } })) return
  await tx.modelAcknowledgment.create({ data: { userId, ...model } })
  await audit(tx, businessId, userId, 'MODEL_ACKNOWLEDGED', 'User', userId, model)
}

const change = z.union([
  z.strictObject({ role: z.enum(['PARTNER', 'MANAGER']) }),
  z.strictObject({ title: z.string().trim().max(80) }),
  z.strictObject({
    status: z.enum(['ACTIVE', 'INACTIVE', 'FORMER']),
    reason: z.string().trim().max(500).optional(),
  }),
])
async function editMember(tx: Tx, user: Identity, id: string, body: unknown) {
  const { businessId, viewer } = user
  const input = change.parse(body)
  const target = await tx.membership.findFirst({
    where: { businessId, userId: id },
    include: { user: { select: { status: true } } },
  })
  if (!target || !manages(viewer.role, target.role)) throw denied()
  const current = target.user.status
  if ('title' in input) {
    if (target.title === input.title) return
    await tx.membership.update({ where: { id: target.id }, data: input })
    await audit(tx, businessId, viewer.id, 'RESPONSIBILITY_CHANGED', 'Membership', target.id)
    return
  }
  if (target.role === 'OWNER' || id === viewer.id) throw denied()
  let revoke = false
  if ('role' in input) {
    if (viewer.role !== 'OWNER') throw denied()
    if (current === 'FORMER') throw new Problem(409, 'Restore the partner before changing their role.')
    if (target.role === input.role) return
    await tx.membership.update({ where: { id: target.id }, data: input })
    await audit(tx, businessId, viewer.id, 'ROLE_CHANGED', 'Membership', target.id, {
      from: target.role,
      to: input.role,
    })
    revoke = input.role === 'PARTNER'
  } else {
    const { status, reason } = input
    if ((status === 'FORMER' || current === 'FORMER') && viewer.role !== 'OWNER') throw denied()
    if (current === status) return
    if (current === 'FORMER' && status !== 'ACTIVE')
      throw new Problem(409, 'Restore the former partner first.')
    const action =
      status === 'FORMER'
        ? 'PARTNER_DEPARTED'
        : current === 'FORMER'
          ? 'PARTNER_RESTORED'
          : status === 'ACTIVE'
            ? 'ACCOUNT_ACTIVATED'
            : 'ACCOUNT_DEACTIVATED'
    await tx.user.update({ where: { id }, data: { status } })
    if (status === 'FORMER' || current === 'FORMER')
      await tx.membership.update({
        where: { id: target.id },
        data: { departedAt: status === 'FORMER' ? new Date() : null },
      })
    revoke = status !== 'ACTIVE'
    if (revoke) await tx.session.deleteMany({ where: { userId: id } })
    const event = await audit(tx, businessId, viewer.id, action, 'User', id, {
      from: current,
      to: status,
    })
    if (reason) await tx.statusReason.create({ data: { eventId: event.id, reason } })
  }
  if (revoke) {
    const open = await tx.invitation.findMany({
      where: {
        businessId,
        invitedBy: id,
        acceptedAt: null,
        revokedAt: null,
        expiresAt: { gt: new Date() },
      },
      select: { id: true },
    })
    for (const invite of open) {
      await tx.invitation.update({ where: { id: invite.id }, data: { revokedAt: new Date() } })
      await audit(tx, businessId, viewer.id, 'INVITATION_REVOKED', 'Invitation', invite.id)
    }
  }
  if (revoke || 'role' in input) {
    await tx.$executeRawUnsafe("SET LOCAL TIME ZONE 'UTC'")
    if (revoke && target.role === 'MANAGER' && current === 'ACTIVE')
      await audit(tx, businessId, viewer.id, 'TIME_MANAGER_UNAVAILABLE', 'Membership', target.id)
    await memberChanged(tx, user, id, 'status' in input && revoke)
  }
}
const roster = {
  role: true,
  joinedAt: true,
  title: true,
  user: { select: { id: true, name: true, status: true } },
} as const
const profile = z.strictObject({
  name,
  firstName: name.or(z.literal('')),
  lastName: name.or(z.literal('')),
  skills: short,
  bio: z.string().trim().max(600),
  contactPreference: short,
  shareWithManagement: z.boolean(),
})

export function partnerRoutes(app: FastifyInstance, guard: Guard) {
  app.get('/api/partners', async (req) => {
    const { businessId, viewer } = await guard(db, req)
    const members = await db.membership.findMany({
      where: { businessId, ...(viewer.role === 'PARTNER' ? { user: { status: 'ACTIVE' } } : {}) },
      select: roster,
      orderBy: [{ role: 'asc' }, { joinedAt: 'asc' }],
    })
    return members.map(({ user, ...m }) => ({ ...user, ...m }))
  })
  app.get('/api/partners/:id', async (req) => {
    const { businessId, viewer } = await guard(db, req)
    const id = idOf(req)
    const m = await db.membership.findFirst({
      where: { businessId, userId: id },
      select: { ...roster, departedAt: true, onboardedAt: true },
    })
    if (!m || (viewer.role === 'PARTNER' && m.user.status !== 'ACTIVE'))
      throw new Problem(404, 'Partner unavailable.')
    const self = viewer.id === id,
      management = manages(viewer.role, m.role)
    const p = await db.partnerProfile.findUnique({ where: { userId: id } })
    const details = {
      ...m.user,
      role: m.role,
      joinedAt: m.joinedAt,
      title: m.title,
      departedAt: m.departedAt,
      firstName: p?.firstName ?? '',
      lastName: p?.lastName ?? '',
      skills: p?.skills ?? '',
      bio: p?.bio ?? '',
    }
    if (!self && !management) return details
    const history = await db.$queryRaw`
    SELECT h.id,h.action,h.actor,h."occurredAt",h.previous,h.next,
      CASE WHEN ${management} THEN s.reason ELSE NULL END AS reason
    FROM "MembershipHistory" h LEFT JOIN "StatusReason" s ON s."eventId"=h.id
    WHERE h."userId"=${id}::uuid AND h."businessId"=${businessId}::uuid
    ORDER BY h."occurredAt" DESC,h.id DESC`
    const review = await db.modelAcknowledgment.findFirst({ where: { userId: id, ...model } })
    return {
      ...details,
      history,
      acknowledgedAt: review?.acknowledgedAt ?? null,
      onboardedAt: m.onboardedAt,
      ...(self ? { shareWithManagement: p?.shareWithManagement ?? false } : {}),
      ...(self || p?.shareWithManagement ? { contactPreference: p?.contactPreference ?? '' } : {}),
    }
  })
  app.patch('/api/profile', async (req) =>
    write(async (tx) => {
      const { businessId, viewer } = await guard(tx, req)
      const { name: display, ...fields } = z.union([profile, z.strictObject({ name })]).parse(req.body)
      await tx.user.update({ where: { id: viewer.id }, data: { name: display } })
      if ('firstName' in fields)
        await tx.partnerProfile.upsert({
          where: { userId: viewer.id },
          create: { userId: viewer.id, ...fields },
          update: fields,
        })
      await audit(tx, businessId, viewer.id, 'PROFILE_CHANGED', 'User', viewer.id, {
        fields: ['name', ...Object.keys(fields)],
      })
      return { ok: true }
    }),
  )
  app.post('/api/acknowledge', async (req) =>
    write(async (tx) => {
      const { businessId, viewer } = await guard(tx, req)
      acknowledgment.parse(req.body)
      await recordReview(tx, businessId, viewer.id)
      return { ok: true }
    }),
  )
  app.patch('/api/admin/partners/:id', async (req) =>
    write(async (tx) => {
      const actor = await guard(tx, req, admins)
      await editMember(tx, actor, idOf(req), req.body)
      return { ok: true }
    }),
  )

  app.get('/api/recommendations', async (req) => {
    const { businessId, viewer } = await guard(db, req)
    const management = viewer.role !== 'PARTNER'
    return db.recommendation.findMany({
      where: { businessId, ...(!management ? { recommenderId: viewer.id } : {}) },
      select: {
        id: true,
        name: true,
        contact: true,
        skills: true,
        reason: true,
        notes: true,
        status: true,
        createdAt: true,
        recommenderId: true,
        recommender: { select: { name: true } },
        internalNotes: management,
      },
      orderBy: { createdAt: 'desc' },
    })
  })
  app.post('/api/recommendations', async (req) =>
    write(async (tx) => {
      const { businessId, viewer } = await guard(tx, req)
      const input = z
        .strictObject({
          name,
          contact: z.string().trim().max(254).default(''),
          skills: short.default(''),
          reason: z.string().trim().min(1).max(600),
          notes: z.string().trim().max(600).default(''),
        })
        .parse(req.body)
      const row = await tx.recommendation.create({
        data: { ...input, businessId, recommenderId: viewer.id },
      })
      await audit(tx, businessId, viewer.id, 'RECOMMENDATION_SUBMITTED', 'Recommendation', row.id)
      return { id: row.id }
    }),
  )
  app.patch('/api/recommendations/:id', async (req) =>
    write(async (tx) => {
      const { businessId, viewer } = await guard(tx, req)
      const id = idOf(req)
      const input = z
        .strictObject({
          status: z.enum(['WITHDRAWN', 'UNDER_REVIEW', 'DECLINED']),
          internalNotes: z.string().trim().max(600).optional(),
        })
        .parse(req.body)
      const row = await tx.recommendation.findFirst({ where: { id, businessId } })
      if (
        !row ||
        (input.status === 'WITHDRAWN'
          ? row.recommenderId !== viewer.id || input.internalNotes !== undefined
          : viewer.role === 'PARTNER')
      )
        throw denied()
      if (!pendingReview(row.status))
        throw new Problem(409, 'This recommendation has already been resolved.')
      await tx.recommendation.update({ where: { id }, data: input })
      await audit(
        tx,
        businessId,
        viewer.id,
        input.status === row.status ? 'RECOMMENDATION_REVIEWED' : 'RECOMMENDATION_CHANGED',
        'Recommendation',
        id,
        { from: row.status, to: input.status },
      )
      return { ok: true }
    }),
  )
}
