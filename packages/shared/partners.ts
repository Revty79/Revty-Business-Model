import type { Person, Role } from './index.js'

export const model = { modelVersion: '1.0', explanationVersion: '1.0' } as const
export const statusLabel = { ACTIVE: 'Active', INACTIVE: 'Inactive', FORMER: 'Former' }
export const reviewLabel = {
  SUBMITTED: 'Submitted',
  UNDER_REVIEW: 'Under review',
  INVITED: 'Invited',
  DECLINED: 'Declined',
  WITHDRAWN: 'Withdrawn',
}
export type ReviewStatus = keyof typeof reviewLabel
export type InvitationStatus = 'Pending' | 'Expired' | 'Accepted' | 'Revoked'
export type InviteRole = Exclude<Role, 'OWNER'>
export type Invitation = {
  id: string
  name: string
  role: InviteRole
  status: InvitationStatus
  createdAt: string
  expiresAt: string
  acceptedAt: string | null
  revokedAt: string | null
  inviter: string
  email?: string
}
export type Welcome = { business: string; role: InviteRole; name: string; message: string }
export type Recommendation = {
  id: string
  name: string
  reason: string
  notes: string
  contact: string
  skills: string
  internalNotes?: string
  status: ReviewStatus
  createdAt: string
  recommender: { name: string }
  recommenderId: string
}
export type EventRow = {
  id: string
  action: string
  actor: string | null
  occurredAt: string
  previous: string | null
  next: string | null
  reason?: string | null
}
export interface PartnerDetails extends Person {
  firstName: string
  lastName: string
  skills: string
  bio: string
  contactPreference?: string
  shareWithManagement?: boolean
  departedAt: string | null
  onboardedAt?: string | null
  acknowledgedAt?: string | null
  history?: EventRow[]
}
export const manages = (role: Role, target: Role) =>
  role === 'OWNER' || (role === 'MANAGER' && target === 'PARTNER')
export const pendingReview = (status: ReviewStatus) =>
  status === 'SUBMITTED' || status === 'UNDER_REVIEW'
