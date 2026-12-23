import type { FastifyInstance, FastifyReply } from 'fastify'
import { z } from 'zod'
import { db } from './config.js'
import {
  write,
  audit,
  token,
  digest,
  email,
  name,
  code,
  password,
  addUser,
  Problem,
  type Tx,
} from './security.js'
import { type Guard, admins, idOf, denied, acknowledgment, recordReview } from './partners.js'
import { pendingReview, manages } from '../../../packages/shared/partners.js'

const limited = { config: { rateLimit: { max: 10, timeWindow: '1 minute' } } }
const invalid = () =>
  new Problem(
    400,
    'Check the invitation and email. Ask the sender for a new link if it expired or was replaced.',
  )
const windowForInvite = () => new Date(Date.now() + 48 * 3600_000)
const valid = (invitation: string) => ({
  digest: digest(invitation),
  expiresAt: { gt: new Date() },
  acceptedAt: null,
  revokedAt: null,
})
const create = z.strictObject({
  email,
  name,
  role: z.enum(['MANAGER', 'PARTNER']).default('PARTNER'),
  message: z.string().trim().max(600).default(''),
  recommendationId: z.uuid().optional(),
})
type SignIn = (tx: Tx, userId: string, businessId: string, raw: string) => Promise<void>
export function invitationRoutes(
  app: FastifyInstance,
  guard: Guard,
  signIn: SignIn,
  setCookie: (reply: FastifyReply, raw: string) => void,
) {
  app.get('/api/invitations', async (req) => {
    const { viewer, businessId } = await guard(db, req, admins)
    const list = await db.invitation.findMany({
      where: { businessId, ...(viewer.role === 'MANAGER' ? { role: 'PARTNER' } : {}) },
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        createdAt: true,
        expiresAt: true,
        revokedAt: true,
        acceptedAt: true,
        actor: { select: { name: true } },
      },
      orderBy: { createdAt: 'desc' },
    })
    return list.map(({ email, actor, ...r }) => ({
      ...r,
      inviter: actor.name,
      ...(r.acceptedAt ? {} : { email }),
      status: r.acceptedAt
        ? 'Accepted'
        : r.revokedAt
          ? 'Revoked'
          : r.expiresAt <= new Date()
            ? 'Expired'
            : 'Pending',
    }))
  })
  app.post('/api/invitations', limited, async (req) =>
    write(async (tx) => {
      const { viewer, businessId } = await guard(tx, req, admins)
      const { recommendationId, ...fields } = create.parse(req.body)
      if (!manages(viewer.role, fields.role)) throw denied()
      if (await tx.user.findUnique({ where: { email: fields.email } }))
        throw new Problem(409, 'That email is already registered.')
      const existing = await tx.invitation.findUnique({ where: { email: fields.email } })
      if (existing)
        throw new Problem(
          409,
          'An invitation already exists. Find it under Invitations to renew or replace the link.',
        )
      const raw = token()
      const row = await tx.invitation.create({
        data: {
          ...fields,
          businessId,
          invitedBy: viewer.id,
          expiresAt: windowForInvite(),
          digest: digest(raw),
        },
      })
      if (recommendationId) {
        const candidate = await tx.recommendation.findFirst({
          where: { id: recommendationId, businessId },
        })
        if (!candidate || !pendingReview(candidate.status))
          throw new Problem(409, 'This recommendation is no longer available.')
        await tx.recommendation.update({
          where: { id: candidate.id },
          data: { status: 'INVITED', invitationId: row.id },
        })
        await audit(
          tx,
          businessId,
          viewer.id,
          'RECOMMENDATION_CHANGED',
          'Recommendation',
          candidate.id,
          { from: candidate.status, to: 'INVITED' },
        )
      }
      await audit(tx, businessId, viewer.id, 'INVITATION_CREATED', 'Invitation', row.id, {
        role: row.role,
        expiresAt: row.expiresAt.toISOString(),
      })
      return { id: row.id, code: raw, expiresAt: row.expiresAt }
    }),
  )
  app.post('/api/invitations/:id/change', limited, async (req) =>
    write(async (tx) => {
      const { businessId, viewer } = await guard(tx, req, admins)
      const id = idOf(req)
      const { action } = z.strictObject({ action: z.enum(['renew', 'revoke']) }).parse(req.body)
      const row = await tx.invitation.findFirst({ where: { id, businessId } })
      if (!row || !manages(viewer.role, row.role)) throw denied()
      if (row.acceptedAt) throw new Problem(409, 'An accepted invitation cannot be changed.')
      if (action === 'revoke') {
        if (row.revokedAt) throw new Problem(409, 'This invitation was already revoked.')
        await tx.invitation.update({ where: { id }, data: { revokedAt: new Date() } })
        await audit(tx, businessId, viewer.id, 'INVITATION_REVOKED', 'Invitation', id)
        return { ok: true }
      }
      if (await tx.user.findUnique({ where: { email: row.email } }))
        throw new Problem(409, 'That email is already registered.')
      const raw = token(),
        expiresAt = windowForInvite()
      await tx.invitation.update({
        where: { id },
        data: { invitedBy: viewer.id, expiresAt, digest: digest(raw), revokedAt: null },
      })
      await audit(tx, businessId, viewer.id, 'INVITATION_RENEWED', 'Invitation', id, {
        expiresAt: expiresAt.toISOString(),
      })
      return { id, code: raw, expiresAt }
    }),
  )
  app.post('/api/invitation-preview', limited, async (req) => {
    const { invitation } = z.strictObject({ invitation: code }).parse(req.body)
    const row = await db.invitation.findFirst({
      where: valid(invitation),
      select: { name: true, message: true, role: true, business: { select: { name: true } } },
    })
    if (!row) throw invalid()
    return { ...row, business: row.business.name }
  })
  app.post('/api/accept', limited, async (req, reply) => {
    const { invitation, firstName, lastName, review, ...person } = z
      .strictObject({
        invitation: code,
        firstName: name,
        lastName: name,
        name,
        email,
        password,
        review: acknowledgment,
      })
      .parse(req.body)
    const raw = token()
    await write(async (tx) => {
      const row = await tx.invitation.findFirst({ where: { ...valid(invitation), email: person.email } })
      if (!row || row.role === 'OWNER' || (await tx.user.findUnique({ where: { email: person.email } })))
        throw invalid()
      const { businessId } = row
      const userId = await addUser(tx, businessId, person, row.role)
      await tx.partnerProfile.create({ data: { userId, firstName, lastName } })
      await tx.invitation.update({ where: { id: row.id }, data: { acceptedAt: new Date() } })
      await audit(tx, businessId, userId, 'INVITATION_ACCEPTED', 'Invitation', row.id)
      await recordReview(tx, businessId, userId)
      await tx.membership.update({ where: { userId }, data: { onboardedAt: new Date() } })
      await audit(tx, businessId, userId, 'ONBOARDING_COMPLETED', 'User', userId, {
        modelVersion: review.modelVersion,
        explanationVersion: review.explanationVersion,
      })
      await signIn(tx, userId, businessId, raw)
    })
    setCookie(reply, raw)
    return { ok: true }
  })
}
