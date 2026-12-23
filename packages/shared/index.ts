export const version = '0.5.1'
export type Role = 'OWNER' | 'MANAGER' | 'PARTNER'
export type Status = 'ACTIVE' | 'INACTIVE' | 'FORMER'
export const roleLabel = { OWNER: 'Owner', MANAGER: 'Manager', PARTNER: 'Partner' } as const
export interface Person {
  id: string
  name: string
  role: Role
  status: Status
  joinedAt: string
  title: string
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
  demo?: boolean
  initialized: boolean
  user: Viewer | null
}
export interface Invite {
  id: string
  code: string
  expiresAt: string
}
