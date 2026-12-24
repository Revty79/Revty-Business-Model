export const reactions = ['👍', '❤️', '😂', '❓', '✅', '🙏'] as const
export const categories = [
  'Harassment',
  'Inappropriate content',
  'Spam',
  'Confidential information',
  'Misleading operational information',
  'Other',
] as const
export const priorities = ['General information', 'Important', 'Urgent operational notice'] as const
export type Person = { id: string; name: string; admin: boolean }
export type Preferences = { pinned: boolean; archived: boolean; alerts: string }
export type Quiet = { quietStart: number | null; quietEnd: number | null; announcements: boolean }
export type Room = Preferences & {
  idea?: string
  id: string
  title: string
  kind: string
  description: string
  members: Person[]
  creator: string
  admin: boolean
  boundary: number
  version: number
  latest: number
  readThrough: number
  unread: number
  preview: string
  at: number
  shift: {
    id: string
    start: number
    end: number
    location: string
    cancelled: boolean
    partners: string[]
  } | null
}
export type Inbox = {
  me: string
  manager: boolean
  zone: string
  limit: number
  rooms: Room[]
  people: Person[]
  quiet: Quiet
  revision: string
  unread: number
  now: number
}
export type Bulletin = {
  title: string
  priority: string
  requiresAck: boolean
  expiresAt: number | null
  link: string
}
export type Post = {
  task?: { id: string; title: string }
  id: string
  seq: number
  roomId: string
  name: string
  authorId: string
  kind: string
  body: string
  version: number
  at: number
  edited: boolean
  removed: boolean
  pinned: boolean
  reply: null | { seq: number; name: string; preview: string } | false
  mentions: string[]
  reactions: { emoji: string; count: number; mine: boolean }[]
  announcement:
    | null
    | (Bulletin & {
        acknowledged: boolean
        receipts: null | { name: string; at: number | null }[]
        history: { title: string; body: string; version: number }[]
      })
}
export type Page = { posts: Post[]; pins: Post[]; older: boolean; newer: boolean }
export type Report = {
  id: string
  version: number
  at: number
  category: string
  name: string
  status: string
  explanation: string
  evidence: string
  reviewer: boolean
  waiting: boolean
  privateRoom: boolean
  steps: { action: string; text: string; at: number }[]
}
export const quietNow = (q: Quiet, time: number) => {
  const a = q.quietStart,
    b = q.quietEnd
  return a !== null && b !== null && (a < b ? time >= a && time < b : time >= a || time < b)
}
export const isClosed = (s: string) => ['Dismissed', 'Resolved', 'Removed'].includes(s)
export function webAddress(value: string) {
  if (!/^https?:\/\//i.test(value)) return null
  try {
    const url = new URL(value)
    return ['https:', 'http:'].includes(url.protocol) && !url.username && !url.password ? url.href : null
  } catch {
    return null
  }
}
