import { access } from './learning.js'
import { z } from 'zod'
import { duration, hour, localInstant, zoned, totals, type Entry, type Window } from './time.js'

const short = z.string().trim().max(120),
  text = z.string().trim().max(1000)
const limit = z.int().min(0).max(10000),
  instant = z.int().min(0).max(4102444800000)
const categories = z.array(z.uuid()).max(30)
const weekdays = z.array(z.int().min(1).max(7)).max(7)
export const modes = ['On-site', 'Remote', 'Hybrid'] as const
export const definition = z.strictObject({
  access: access.optional(),
  procedure: z.uuid().optional(),
  title: short.min(1),
  description: text,
  location: short,
  mode: z.enum(modes),
  categories: categories.min(1),
  responsibilities: text.min(1),
  instructions: text,
  equipment: text,
  notes: text,
  flexible: z.boolean(),
  start: instant,
  end: instant,
  opens: instant.nullable(),
  deadline: instant.nullable(),
  minimum: z.int().min(0),
  capacity: z.int().min(1).max(500),
})
export type Definition = z.infer<typeof definition>
export const recurrence = z.strictObject({
  frequency: z.enum(['Daily', 'Weekly', 'Selected weekdays', 'Every other week', 'Monthly']),
  interval: z.int().min(1).max(52),
  days: weekdays,
  count: z.int().min(1).max(1000).nullable(),
  until: z.iso.date().nullable(),
})
export type Rule = z.infer<typeof recurrence>
export const settings = z.strictObject({
  hours: limit,
  consecutive: limit,
  claims: limit,
  period: z.int().min(1).max(366),
  advance: limit,
  rest: limit,
  initial: limit,
  window: z.int().min(1).max(720),
  review: z.boolean(),
  notice: limit,
  early: limit,
  late: limit,
  extended: limit,
  reminder: limit,
})
export type Policy = z.infer<typeof settings>
export const standard: Policy = {
  hours: 0,
  consecutive: 0,
  claims: 0,
  period: 7,
  advance: 0,
  rest: 0,
  initial: 0,
  window: 24,
  review: false,
  notice: 24,
  early: 15,
  late: 15,
  extended: 15,
  reminder: 15,
}
const dates = z.array(z.iso.date()).max(100)
export const preferences = z.strictObject({
  days: weekdays,
  windows: short,
  available: dates,
  unavailable: dates,
  categories,
  mode: z.enum([...modes, 'Any']),
  news: z.boolean(),
  offers: z.boolean(),
  upcoming: z.boolean(),
})
export type Preferences = z.infer<typeof preferences>
export const initialPreferences: Preferences = {
  days: [],
  windows: '',
  available: [],
  unavailable: [],
  categories: [],
  mode: 'Any',
  news: true,
  offers: true,
  upcoming: true,
}
export type Assignment = {
  id: string
  shiftId: string
  userId: string
  name: string
  slot: number
  start: number
  end: number
  state: string
  version: number
  resolution: string
  decision: string
  explanation: string
  closedAt: number | null
  late: boolean
  remaining: number | null
  noticeMs: number | null
  claimedAt: number
  reviews: { action: string; at: number; name: string; text: string }[]
}
export type Shift = Definition & {
  id: string
  version: number
  creator: string
  labels: string[]
  priority: string | null
  state: string
  seriesId: string | null
  ordinal: number | null
  publishedAt: number | null
  assignments: Assignment[]
}
export type Association = {
  assignmentId: string | null
  variance: string
  marker: number | null
  continuedAt: number | null
  extension: string
  reportedEnd: number | null
}
export type ScheduleData = {
  policy: Policy
  version: number
  shifts: Shift[]
  availability: { userId: string; data: Preferences }[]
  templates: { id: string; data: Definition }[]
  series: { id: string; rule: Rule; anchor: Definition; zone: string; cursor: number }[]
  proposals: {
    id: string
    version: number
    userId: string
    data: Definition
    benefit: string
    response: string
    state: string
    shiftId: string | null
    history: { action: string; at: number; text: string }[]
  }[]
  exchanges: {
    id: string
    offeredId: string
    receiver: string | null
    swapId: string | null
    state: string
    issue: string
    createdAt: number
    decidedAt: number | null
  }[]
}

export function validate(s: Definition) {
  if (s.end <= s.start) return 'End must follow start. Advance the end date for overnight work.'
  if (s.minimum > s.capacity || s.capacity < 1)
    return 'Minimum staffing cannot exceed available positions.'
  if ((s.opens ?? 0) >= (s.deadline ?? s.end) || (s.deadline ?? 0) > s.end)
    return 'Open claims before the deadline and close by the end.'
  if (!definition.safeParse(s).success)
    return 'Check title, responsibilities, category, dates and positions.'
  return ''
}
export function move(s: Definition, days: number, zone: string): Definition {
  const shift = (t: number) =>
    days ? localInstant(String(zoned(t, zone).toPlainDateTime().add({ days })), zone, 'earlier') : t
  return {
    ...s,
    start: shift(s.start),
    end: shift(s.end),
    opens: s.opens === null ? null : shift(s.opens),
    deadline: s.deadline === null ? null : shift(s.deadline),
  }
}
// Always derive from the anchor. February never moves a March 31 occurrence.
export function generate(anchor: Definition, rule: Rule, zone: string, cursor = 0) {
  const base = zoned(anchor.start, zone).toPlainDate()
  const selected = [...new Set(rule.days)].sort((a, b) => a - b)
  if (rule.frequency === 'Selected weekdays' && !selected.includes(base.dayOfWeek))
    throw Error('Include the starting weekday.')
  const offsets = selected.map((d) => (d - base.dayOfWeek + 7) % 7).sort((a, b) => a - b)
  const shifts: { data: Definition; ordinal: number }[] = []
  const skipped: string[] = []
  let i = cursor
  for (; i < cursor + 60 && i < (rule.count ?? Infinity); i++) {
    const k = i * rule.interval
    const day =
      rule.frequency === 'Monthly'
        ? base.add({ months: k })
        : base.add({
            days:
              rule.frequency === 'Selected weekdays'
                ? Math.floor(i / offsets.length) * 7 * rule.interval + offsets[i % offsets.length]
                : k * (rule.frequency === 'Daily' ? 1 : rule.frequency === 'Weekly' ? 7 : 14),
          })
    if (rule.until && String(day) > rule.until) break
    if (day.year >= 2100) break
    try {
      const data = move(anchor, base.until(day).days, zone)
      if (data.end <= data.start) throw Error()
      shifts.push({ data, ordinal: i })
    } catch {
      skipped.push(String(day))
    }
  }
  return { shifts, cursor: i, skipped }
}
export const claimed = (s: Shift) => s.assignments.filter((a) => a.state === 'Claimed')
export const independent = (s: Shift) =>
  claimed(s).filter(
    (a) => !s.access?.positions.some((p) => p.slot === a.slot && p.mode !== 'Independent'),
  ).length
export const remaining = (s: Shift) => s.capacity - claimed(s).length
export const coverage = (s: Shift) =>
  s.state !== 'Published'
    ? s.state
    : !remaining(s)
      ? 'Fully staffed'
      : remaining(s) === s.capacity
        ? 'Available'
        : 'Partially staffed'
export const available = (s: Shift, now: number) =>
  s.state === 'Published' &&
  s.end > now &&
  (s.opens ?? 0) <= now &&
  (s.deadline ?? s.end) > now &&
  remaining(s) > 0
export const assigned = (shifts: Shift[], user: string) =>
  shifts.filter((s) => claimed(s).some((a) => a.userId === user))
export const msIn = (s: { start: number; end: number }, w: Window) =>
  Math.max(0, Math.min(s.end, w.until) - Math.max(s.start, w.from))
export const scheduled = (shifts: Shift[], w: Window) => shifts.reduce((n, s) => n + msIn(s, w), 0)
export const intersects = (a: Definition, b: Definition) => a.start < b.end && a.end > b.start
export const overlapIssue = 'Overlapping commitment'
export function restrictions(s: Shift, others: Shift[], p: Policy, now: number) {
  const issues: string[] = []
  if (others.some((o) => intersects(s, o))) issues.push(overlapIssue)
  if (p.rest && others.some((o) => Math.max(s.start - o.end, o.start - s.end) < p.rest * hour))
    issues.push('Minimum rest')
  if (p.advance && s.start - now > p.advance * 24 * hour) issues.push('Beyond booking window')
  const all = [...others, s].sort((a, b) => a.start - b.start)
  if (p.hours && scheduled(all, { from: now, until: Infinity }) > p.hours * hour)
    issues.push('Future hours limit')
  if (p.consecutive) {
    let l = all.indexOf(s),
      r = l
    while (l > 0 && all[l - 1].end === all[l].start) l--
    while (r < all.length - 1 && all[r].end === all[r + 1].start) r++
    if (r - l + 1 > p.consecutive) issues.push('Consecutive shift limit')
  }
  if (
    p.claims &&
    all.some(
      (o, i) =>
        o.start <= s.start &&
        o.start + p.period * 24 * hour > s.start &&
        all[i + p.claims]?.start < o.start + p.period * 24 * hour,
    )
  )
    issues.push('Rolling claim limit')
  const cutoff = now - p.window * hour
  if (
    p.initial &&
    (s.publishedAt ?? 0) > cutoff &&
    others.filter((o) => (o.publishedAt ?? 0) > cutoff && o.end > now).length >= p.initial
  )
    issues.push('Initial publication limit')
  return issues
}
export function eligibility(s: Shift, user: string, others: Shift[], policy: Policy, now: number) {
  if (others.some((o) => o.id === s.id)) return ['Already claimed']
  if (!available(s, now))
    return [
      s.state !== 'Published'
        ? s.state
        : !remaining(s)
          ? 'No positions left'
          : (s.opens ?? 0) > now
            ? 'Claims open later'
            : 'Claims closed',
    ]
  if (s.priority && s.priority !== user && now < s.start) return ['First offer pending']
  return restrictions(s, others, policy, now)
}
export function attendance(a: Assignment, entries: Entry[], now: number, late = standard.late) {
  const rows = entries.filter(
    (r) => r.link?.assignmentId === a.id && !['Rejected', 'Voided'].includes(r.state),
  )
  const t = totals(rows, { from: -Infinity, until: Infinity }, now)
  const pending = rows.some(
    (r) =>
      r.state !== 'Accepted' ||
      r.requests.some((q) => ['Pending', 'Clarification'].includes(q.state)) ||
      r.disputes.some((d) => d.state !== 'Resolved'),
  )
  const arrival = rows.length ? Math.min(...rows.map((r) => r.start)) - a.start : null
  const departure =
    rows.length && rows.every((r) => r.end !== null)
      ? Math.max(...rows.map((r) => r.end!)) - a.end
      : null
  const inside = rows
    .filter((r) => r.state === 'Accepted')
    .reduce((n, r) => n + duration(r, now, { from: a.start, until: a.end }).net, 0)
  const live = rows.find((r) => r.end === null)
  // A scheduled window alone is never evidence that somebody started working.
  function individualStatus() {
    if (a.state !== 'Claimed') return a.state
    if (a.resolution) return a.resolution
    if (live) {
      if (live.flag === 'Reconcile' || live.link?.marker) return 'Needs review'
      return live.pauses.at(-1)?.end === null ? 'Paused' : 'Working'
    }
    if (pending) return 'Needs review'
    if (rows.length)
      return inside >= a.end - a.start
        ? 'Completed'
        : inside > 0
          ? 'Partially completed'
          : 'Needs review'
    if (now < a.start) return 'Scheduled'
    if (now >= a.end) return 'Needs review'
    return now > a.start + late * 60000 ? 'Late — awaiting clock-in' : 'Awaiting clock-in'
  }
  const status = individualStatus()
  return {
    status,
    pending,
    arrival,
    departure,
    actual: t.accepted + t.pending + t.active,
    accepted: t.accepted,
    waiting: t.pending,
    inside,
  }
}
