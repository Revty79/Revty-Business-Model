export const version = '0.1.0'
export type Role = 'OWNER' | 'MANAGER' | 'PARTNER'
export type Status = 'ACTIVE' | 'INACTIVE'
export const roleLabel = { OWNER: 'Owner', MANAGER: 'Manager', PARTNER: 'Partner' } as const
export interface Person {
  id: string
  name: string
  role: Role
  status: Status
}
export interface Business {
  name: string
  timezone: string
  currency: string
}
export interface Viewer extends Person {
  email: string
  business: Business
}
export interface State {
  initialized: boolean
  user: Viewer | null
}
export interface Invite {
  code: string
  expiresAt: string
}
