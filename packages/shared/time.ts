import { Temporal } from '@js-temporal/polyfill'
import type { Role, Status } from './index.js'

export const hour = 3600000
export const defaults = [8, 12, 16, 24]
export const concerns = [
  'Incorrect working time',
  'Incorrect pause duration',
  'Duplicate entry',
  'Missing work information',
  'Questionable activity',
  'Other',
] as const
export type Pause = { start: number; end: number | null }
export type Span = { start: number; end: number | null; pauses: Pause[] }
export type Snapshot = Span & { summary: string; net: number }
export type Window = { from: number; until: number }
export type Category = { id: string; name: string; archived: boolean; builtIn: boolean }
export type Activity = {
  id: string
  categoryId: string
  label: string
  text: string
  done: boolean
  notes: string
}
export type Member = { id: string; name: string; role: Role; status: Status; reviewer: boolean }
export type Decision = {
  actor: string
  at: number
  action: string
  reason: string
  override: boolean
  change: string
}
export type Proposal = {
  id: string
  actor: string
  actorId: string
  at: number
  kind: string
  state: string
  reason: string
  adjustment: number
  original: Snapshot
  proposed: Snapshot
  decisions: Decision[]
  canDecide: boolean
  canOverride: boolean
  waiting: boolean
  overlap: boolean
}
export type Concern = {
  id: string
  reporter: string
  concern: string
  state: string
  version: number
  canResolve: boolean
  messages: { actor: string; text: string; action: string; at: number }[]
}
export type Entry = Span & {
  id: string
  userId: string
  version: number
  method: string
  author: string
  state: string
  flag: string
  summary: string
  activities: Activity[]
  requests: Proposal[]
  disputes: Concern[]
  canEdit: boolean
  canReview: boolean
  reminders: number[]
  confirmed: boolean
  events: { action: string; at: number; note: string }[]
}
export type Notice = { id: string; sessionId: string | null; at: number; message: string; read: boolean }
export type TimeData = {
  now: number
  me: string
  zone: string
  hours: number[]
  members: Member[]
  entries: Entry[]
  categories: Category[]
  notices: Notice[]
}
export const openRequest = (r: { state: string }) => r.state === 'Pending' || r.state === 'Clarification'
export const lastPause = (row: Span) => (row.pauses.at(-1)?.end === null ? row.pauses.at(-1) : undefined)
export const zoned = (at: number, zone: string) =>
  Temporal.Instant.fromEpochMilliseconds(at).toZonedDateTimeISO(zone)
export const dayOf = (at: number, zone: string) => zoned(at, zone).toPlainDate().toString()
export function localInstant(value: string, zone: string, fold?: 'earlier' | 'later') {
  const local = Temporal.PlainDateTime.from(value)
  const z = local.toZonedDateTime(zone, { disambiguation: fold ?? 'reject' })
  if (!z.toPlainDateTime().equals(local)) throw Error('This time is skipped by the clock change.')
  return z.epochMilliseconds
}
export function range(first: string, last: string, zone: string): Window {
  const start = Temporal.PlainDate.from(first),
    end = Temporal.PlainDate.from(last)
  return {
    from: start.toZonedDateTime(zone).epochMilliseconds,
    until: end.add({ days: 1 }).toZonedDateTime(zone).epochMilliseconds,
  }
}
export function periods(at: number, zone: string, month?: string) {
  const today = zoned(at, zone).toPlainDate()
  const monday = today.subtract({ days: today.dayOfWeek - 1 })
  const selected = month ? Temporal.PlainYearMonth.from(month) : today.toPlainYearMonth()
  return {
    day: range(String(today), String(today), zone),
    week: range(String(monday), String(monday.add({ days: 6 })), zone),
    month: range(String(selected) + '-01', String(selected) + '-' + selected.daysInMonth, zone),
  }
}
export function duration(row: Span, at: number, w: Window = { from: -Infinity, until: Infinity }) {
  const start = Math.max(w.from, row.start),
    end = Math.min(w.until, row.end ?? at)
  const elapsed = Math.max(0, end - start)
  const pause = row.pauses.reduce(
    (sum, p) => sum + Math.max(0, Math.min(end, p.end ?? at) - Math.max(start, p.start)),
    0,
  )
  return { elapsed, pause, net: elapsed - pause }
}
export function validSpan(row: Span, now: number) {
  if (row.end === null || row.end > now || row.start >= row.end) return false
  let edge = row.start
  for (const p of row.pauses) {
    if (p.start < edge || p.end === null || p.end <= p.start || p.end > row.end) return false
    edge = p.end
  }
  return duration(row, now).net > 0
}
export const minutes = (ms: number) => Math.floor((ms + 30000) / 60000)
export const ratio = (n: number, total: number) => (total > 0 ? (n * 100) / total : null)
export const percent = (x: number | null) => (x === null ? '—' : x.toFixed(2) + '%')
export function totals(rows: Entry[], w: Window, now: number) {
  let accepted = 0,
    pending = 0,
    active = 0,
    eligible = 0,
    excluded = 0,
    disputed = 0
  // Reserve effective intervals first. Pending overlaps are visible for resolution
  // but cannot inflate pending, excluded or disputed totals.
  const fixed = rows.filter((r) => r.state === 'Accepted' || r.end === null)
  const waiting = rows.filter((r) => r.state === 'Needs review' || r.state === 'Summary required')
  const reserved = [...fixed]
  for (const r of [...fixed, ...waiting]) {
    if (r.end !== null && r.state !== 'Accepted') {
      if (reserved.some((s) => s.userId === r.userId && s.start < r.end! && r.start < (s.end ?? now)))
        continue
      reserved.push(r)
    }
    const { net, pause } = duration(r, now, w)
    excluded += pause
    if (r.state === 'Accepted') accepted += net
    else if (r.end === null) {
      active += net
      if (r.flag !== 'Reconcile') eligible += net
    } else pending += net
    // Disputed is a label within the above buckets, never an additional duration.
    if (r.disputes.some((d) => d.state !== 'Resolved')) disputed += net
  }
  return { accepted, pending, active, eligible, excluded, disputed }
}
export function participation(data: TimeData, month: Window, now: number) {
  const people = data.members.map((m) => {
    const t = totals(
      data.entries.filter((r) => r.userId === m.id),
      month,
      now,
    )
    const confirmed = minutes(t.accepted)
    return { ...m, ...t, confirmed, estimated: confirmed * 60000 + t.eligible }
  })
  const combined = people.reduce((s, p) => s + p.confirmed, 0)
  const projected = people.reduce((s, p) => s + p.estimated, 0)
  return people.map((p) => ({
    ...p,
    combined,
    projected,
    share: ratio(p.confirmed, combined),
    projection: ratio(p.estimated, projected),
  }))
}
export function workingDays(rows: Entry[], w: Window, zone: string) {
  const days = new Set<string>()
  for (const r of rows)
    if (r.state === 'Accepted' && r.end !== null) {
      let from = Math.max(w.from, r.start)
      const end = Math.min(w.until, r.end)
      while (from < end) {
        const local = zoned(from, zone)
        const until = Math.min(end, local.startOfDay().add({ days: 1 }).startOfDay().epochMilliseconds)
        if (duration(r, end, { from, until }).net > 0) days.add(local.toPlainDate().toString())
        from = until
      }
    }
  return days.size
}
