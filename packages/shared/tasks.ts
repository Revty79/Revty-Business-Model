import { access } from './learning.js'
import { z } from 'zod'
import { generate, recurrence, type Definition, type Rule } from './schedule.js'
import { localInstant, zoned } from './time.js'
export const priorities = ['Low', 'Normal', 'High', 'Urgent'] as const
export const types = ['Individual', 'Shared', 'Shift', 'Each', 'Available', 'Ongoing'] as const
export const reviews = ['Automatic', 'Management', 'Independent'] as const
export const obstacles = [
  'Waiting for another task',
  'Waiting for another partner',
  'Management approval',
  'Customer',
  'Supplier',
  'Missing materials',
  'Equipment unavailable',
  'Equipment malfunction',
  'Technical problems',
  'Missing instructions',
  'Insufficient staffing',
  'Safety concern',
  'Other',
] as const
export const reasons = [
  'Shift ended',
  'Waiting on prerequisite',
  'Insufficient materials',
  'Equipment problems',
  'Customer unavailable',
  'Reassigned by management',
  'Higher-priority work',
  'Assistance provided elsewhere',
  'Unexpected interruption',
  'Other',
]
const instant = z.int().positive().max(4102444800000).nullable()
const note = z.string().trim().max(1000),
  title = z.string().trim().min(1).max(120)
const ids = z.array(z.uuid()).max(100)
export const step = z.strictObject({ text: title, required: z.boolean() })
export const spec = z.strictObject({
  access: access.optional(),
  procedure: z.uuid().optional(),
  title,
  categoryId: z.uuid(),
  description: note,
  location: note,
  instructions: note,
  notes: note,
  priority: z.enum(priorities),
  kind: z.enum(types),
  required: z.boolean(),
  review: z.enum(reviews),
  earliest: instant,
  due: instant,
  suggested: instant,
  minutes: z.int().min(0).max(100000),
  requirements: note,
  people: ids,
  shiftId: z.uuid().nullable(),
  capacity: z.int().min(1).max(500),
  items: z.array(step).max(60),
  priors: ids,
  exclusive: z.boolean(),
})
export type Spec = z.infer<typeof spec>
export const emptySpec = (categoryId: string): Spec => ({
  categoryId,
  title: '',
  description: '',
  location: '',
  instructions: '',
  notes: '',
  priority: 'Normal',
  kind: 'Available',
  required: true,
  review: 'Automatic',
  earliest: null,
  due: null,
  suggested: null,
  minutes: 0,
  requirements: '',
  people: [],
  shiftId: null,
  capacity: 1,
  items: [],
  priors: [],
  exclusive: false,
})
export const series = z.strictObject({ rule: recurrence, parents: ids })
export type Series = z.infer<typeof series>
export type Template = {
  id: string
  version: number
  kind: string
  cursor: number
  zone: string
  spec: Spec
  series: Series | null
}
export type Fact = {
  id: string
  actorId: string
  recipientId: string | null
  resolverId: string | null
  targetId: string | null
  relatedId: string | null
  kind: string
  category: string
  text: string
  state: string
  at: number
  resolution: string
  resolvedAt: number | null
  details: Record<string, string>
  sessionId: string | null
}
export type Task = Omit<Spec, 'kind' | 'items'> & {
  id: string
  kind: string
  creatorId: string
  createdAt: number
  state: string
  version: number
  templateId: string | null
  ordinal: number | null
  completedAt: number | null
  archivedAt: number | null
  flagged: boolean
  waitingAt: number | null
  waited: number
  items: (z.infer<typeof step> & {
    id: string
    workerId: string | null
    at: number | null
    note: string
  })[]
  records: Fact[]
  edges: {
    id: string
    priorId: string
    state: string
    deciderId: string | null
    explanation: string
    decidedAt: number | null
  }[]
  history: { at: number; actorId: string; action: string; text: string }[]
}
export type TaskData = {
  rows: Task[]
  templates: Template[]
  alerts: boolean
  names: Record<string, string>
}
export const closed = (t: Task) => t.state === 'Completed' || t.state === 'Cancelled'
export const open = (t: Task, kind: string) =>
  t.records.filter((r) => r.kind === kind && ['Open', 'Clarification'].includes(r.state))
export const impeded = (t: Task) => !!(t.waitingAt || open(t, 'Block').length)
export const overdue = (t: Task, now: number) =>
  t.state !== 'Draft' && !closed(t) && !!t.due && now > t.due
export function status(t: Task, now: number) {
  if (closed(t) || t.state === 'Draft') return t.state
  if (open(t, 'Block').length) return 'Blocked'
  if (t.waitingAt) return 'Waiting on dependency'
  if (open(t, 'Handover').length) return 'Handed over'
  if (t.state !== 'Open') return t.state
  if (t.earliest && t.earliest > now) return t.people.length ? 'Assigned' : 'Upcoming'
  if (t.kind === 'Available' && t.people.length < t.capacity) return 'Available'
  return t.people.length ? 'Ready' : 'Unassigned'
}
export function progress(t: Task) {
  const req = t.items.filter((i) => i.required),
    done = req.filter((i) => i.at).length
  const optional = t.items.filter((i) => !i.required && i.at).length
  return {
    required: req.length,
    done,
    left: req.length - done,
    optional,
    percent: t.items.length
      ? Math.round((100 * (done + optional)) / t.items.length)
      : t.state === 'Completed'
        ? 100
        : 0,
  }
}
export function instances(s: Spec, rule: Rule, zone: string, cursor = 0) {
  const start = s.earliest!
  const result = generate(
    { start, end: start + 1, opens: null, deadline: null } as Definition,
    rule,
    zone,
    cursor,
  )
  const date = zoned(start, zone).toPlainDate()
  const rows = result.shifts.flatMap(({ data, ordinal }) => {
    const days = date.until(zoned(data.start, zone).toPlainDate()).days
    const move = (n: number | null) =>
      n === null
        ? null
        : localInstant(String(zoned(n, zone).toPlainDateTime().add({ days })), zone, 'earlier')
    try {
      return [
        {
          ordinal,
          spec: { ...s, earliest: data.start, due: move(s.due), suggested: move(s.suggested) },
        },
      ]
    } catch {
      result.skipped.push(String(zoned(data.start, zone).toPlainDate()))
      return []
    }
  })
  return { rows, cursor: result.cursor, skipped: result.skipped }
}
export function waitMap(rows: { id: string; priors: string[]; state: string; flagged: boolean }[]) {
  const nodes = new Map(rows.map((r) => [r.id, r]))
  const visiting = new Set<string>(),
    wait = new Map<string, boolean>()
  function visit(id: string): boolean {
    if (visiting.has(id)) throw Error('Circular dependency')
    if (wait.has(id)) return wait.get(id)!
    visiting.add(id)
    const node = nodes.get(id)
    let missing = false
    for (const key of node?.priors ?? []) {
      const prior = nodes.get(key)
      if (visit(key) || !prior || prior.state !== 'Completed' || prior.flagged) missing = true
    }
    visiting.delete(id)
    wait.set(id, missing)
    return missing
  }
  for (const row of rows) visit(row.id)
  return wait
}
