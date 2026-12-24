import type { Association, ScheduleData } from './schedule.js'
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
  link?: Association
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
export type Notice = {
  idea?: string
  chat?: string
  training?: boolean
  task?: string
  schedule?: boolean
  id: string
  sessionId: string | null
  at: number
  message: string
  read: boolean
}
export type TimeData = {
  ideas: import('./ideas.js').Workspace
  training: import('./learning.js').TrainingData
  tasks: import('./tasks.js').TaskData
  schedule: ScheduleData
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
// Divide a member's timeline at every start, stop and pause edge. Each
// half-open slice has at most one contributor, even for three-way conflicts.
export function totals(rows: Entry[], w: Window, now: number) {
  let accepted = 0,
    pending = 0,
    active = 0,
    eligible = 0,
    excluded = 0,
    disputed = 0,
    conflicting = 0
  const conflicts = new Map<string, Window[]>()
  const members = new Map<string, Entry[]>()
  for (const r of rows) {
    if (!['Accepted', 'Needs review', 'Summary required'].includes(r.state) && r.end !== null) continue
    if (!members.has(r.userId)) members.set(r.userId, [])
    members.get(r.userId)!.push(r)
  }
  for (const group of members.values()) {
    const edges = new Map<number, { row: Entry; op: 'add' | 'delete' }[]>()
    const edge = (at: number, row: Entry, op: 'add' | 'delete') => {
      if (!edges.has(at)) edges.set(at, [])
      edges.get(at)!.push({ row, op })
    }
    for (const r of group) {
      const a = Math.max(w.from, r.start),
        b = Math.min(w.until, r.end ?? now)
      if (a >= b) continue
      edge(a, r, 'add')
      edge(b, r, 'delete')
      for (const p of r.pauses)
        for (const t of [p.start, p.end ?? now]) if (t > a && t < b && !edges.has(t)) edges.set(t, [])
    }
    const times = [...edges.keys()].sort((a, b) => a - b)
    const current = new Set<Entry>()
    for (const [i, from] of times.slice(0, -1).entries()) {
      for (const { op, row } of edges.get(from)!) current[op](row)
      const until = times[i + 1],
        ms = until - from
      const working = [...current]
        .filter((r) => !r.pauses.some((p) => p.start <= from && (p.end ?? now) > from))
        .sort(
          (a, b) =>
            priority(a) - priority(b) || a.start - b.start || String(a.id).localeCompare(String(b.id)),
        )
      const [r, ...others] = working
      if (!r) {
        if (current.size) excluded += ms
        continue
      }
      if (r.state === 'Accepted') accepted += ms
      else if (r.end === null) {
        active += ms
        if (r.flag !== 'Reconcile') eligible += ms
      } else pending += ms
      if (r.disputes.some((d) => d.state !== 'Resolved')) disputed += ms
      if (others.length) conflicting += ms
      for (const other of others) {
        const intervals = conflicts.get(other.id) ?? [],
          last = intervals.at(-1)
        if (last?.until === from) last.until = until
        else intervals.push({ from, until })
        conflicts.set(other.id, intervals)
      }
    }
  }
  return { accepted, pending, active, eligible, excluded, disputed, conflicting, conflicts }
}
const priority = (r: Entry) => (r.state === 'Accepted' ? 0 : r.end === null ? 1 : 2)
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
