import { z } from 'zod'
import { amountSchema, cents } from './finance.js'
export const categories = [
  'General improvement',
  'Working conditions',
  'Operational efficiency',
  'Customer experience',
  'Revenue opportunities',
  'Expense reduction',
  'Equipment and resources',
  'Scheduling',
  'Training and knowledge',
  'Safety',
  'Communication',
  'Business policies',
  'Financial management',
  'New products',
  'New services',
  'Other',
]
export const templates = [
  ['General business improvement', 'Describe the current process and a small test of the change.'],
  ['New product', 'Who would use it? Include materials, demand and unsold stock.'],
  ['New service', 'Describe demand, training needs and time per customer.'],
  ['Equipment purchase', 'Compare purchase, maintenance and setup costs with the current approach.'],
  ['Business expansion', 'Estimate capacity, additional space and ongoing commitments.'],
  [
    'Operating expense reduction',
    'Compare the current bill and expected savings. What could disrupt service?',
  ],
  ['Scheduling improvement', 'Describe coverage gaps, availability and voluntary alternatives.'],
  ['Training improvement', 'Which skills, teaching time and checks are needed?'],
  ['Process improvement', 'Map dependencies and bottlenecks before and after the change.'],
  ['Business policy change', 'Who is affected? Describe the current policy and exceptions.'],
  [
    'Experimental model change',
    'Describe the hypothesis and risks. Any rule change requires separate owner configuration.',
  ],
  ['Other', 'Describe the opportunity and how you would evaluate it.'],
]
export type Option = {
  id: string
  kind: string
  name: string
  prompt: string
  version: number
  archived: boolean
}
export function defaults(): Option[] {
  return [...categories.map((name) => [name, '']), ...templates].map(([name, prompt], i) => ({
    id: 'a1000000-0000-4000-8000-' + String(i + 1).padStart(12, '0'),
    kind: prompt ? 'Template' : 'Category',
    name,
    prompt,
    version: 0,
    archived: false,
  }))
}
export const fields = {
  problem: 'Problem or opportunity',
  solution: 'Proposed solution',
  benefits: 'Expected benefits',
  drawbacks: 'Potential drawbacks',
  time: 'Estimated implementation time',
  duties: 'Affected responsibilities',
  impact: 'Operational impact · staffing, scheduling, maintenance, bottlenecks and customers',
  resources: 'Resources, training and qualifications',
  equipment: 'Equipment',
  supplies: 'Materials',
  risks: 'Risks',
  assumptions: 'Assumptions',
  steps: 'Implementation steps',
  criteria: 'How to evaluate the change',
  references: 'Supporting internal references',
}
export const prices = {
  initial: 'Initial cost',
  expense: 'Monthly operating expense',
  revenue: 'Additional monthly revenue',
  savings: 'Monthly expense savings',
  hours: 'Additional partner hours',
}
const amount = amountSchema.or(z.literal('')).default(''),
  note = z.string().trim().max(3000).default(''),
  ref = z.uuid().or(z.literal('')).default(''),
  ids = z.array(z.uuid()).max(50).default([])
export const content = z.strictObject({
  title: z.string().trim().max(160).default(''),
  summary: note,
  category: ref,
  template: ref,
  problem: note,
  solution: note,
  benefits: note,
  drawbacks: note,
  time: note,
  duties: note,
  impact: note,
  resources: note,
  equipment: note,
  supplies: note,
  risks: note,
  assumptions: note,
  steps: note,
  criteria: note,
  references: note,
  initial: amount,
  expense: amount,
  revenue: amount,
  savings: amount,
  hours: amount,
  tasks: ids,
  materials: ids,
  categories: ids,
  shifts: ids,
})
export type Content = z.infer<typeof content>
export type Details = Content & { categoryName: string; templateName: string; prompt: string }
export function estimate(d: Pick<Content, keyof typeof prices>) {
  if (!d.expense || !d.savings || !d.revenue) return null
  const monthly = cents(d.revenue) + cents(d.savings) - cents(d.expense),
    annual = monthly * 12n,
    initial = d.initial ? cents(d.initial) : null
  // Hundredths of a month, half up. No recovery period for a nonpositive monthly return.
  return {
    monthly,
    annual,
    firstYear: initial === null ? null : annual - initial,
    payback: initial === null || monthly <= 0n ? null : (initial * 200n + monthly) / (2n * monthly),
  }
}
export function decimal(v: bigint) {
  const n = v < 0n ? -v : v
  return (
    (v < 0n ? '-' : '') + (n / 100n).toLocaleString('en-US') + '.' + String(n % 100n).padStart(2, '0')
  )
}
export const formats = ['Support or oppose', 'Support, oppose or abstain', 'Alternatives'] as const
export function tally(choices: string[], eligible: number, selected: number[]) {
  const counts = choices.map(() => 0)
  if (selected.length > eligible) throw Error('Invalid electorate')
  for (const n of selected) {
    if (!Number.isInteger(n) || n < 0 || n >= counts.length) throw Error('Invalid choice')
    counts[n]++
  }
  return { counts, eligible, total: selected.length, absent: eligible - selected.length }
}
export type Ballot = {
  id: string
  number: number
  title: string
  actorId: string
  explanation: string
  supporting: string
  choices: string[]
  format: string
  opens: number
  closes: number
  ended: number | null
  state: string
  eligible: number
  included: boolean
  mine?: { choice: number; version: number }
  result: ReturnType<typeof tally> | null
}
export type Revision = {
  id: string
  number: number
  authorId: string
  at: number
  reason: string
  data: Details
}
export type Entry = {
  id: string
  kind: string
  text: string
  actorId: string
  at: number
  number: number
  state: string
  scope: string
  data: Record<string, string | string[]>
}
export type Idea = {
  id: string
  authorId: string
  kind: string
  state: string
  version: number
  submittedAt: number | null
  createdAt: number
  roomId: string | null
  history: Revision[]
  events: Entry[]
  ballots: Ballot[]
  tasks: string[]
  generated: boolean
}
export type Workspace = {
  rows: Idea[]
  names: Record<string, string>
  options: Option[]
  enabled: boolean
}
export const decisions = [
  'Approve',
  'Decline',
  'Defer',
  'Request additional research',
  'Return for revision',
  'Approve a limited evaluation',
  'Approve in stages',
] as const
export const review = [
  'Open for discussion',
  'Under review',
  'Needs clarification',
  'Ready for advisory vote',
  'Awaiting owner decision',
] as const
export const pending = [
  'Submitted',
  ...review,
  'Additional information requested',
  'Returned for revision',
  'Voting closed',
  'Deferred',
]
export const approved = ['Accepted', 'Approved', 'Implementation in progress']
export const implemented = ['Implemented', 'Outcome review']
export const outcomes = [
  'Met expectations',
  'Mixed results',
  'Unsuccessful',
  'Discontinued',
  'Further evaluation needed',
] as const
export const planLabels = {
  title: 'Implementation title',
  start: 'Proposed start',
  target: 'Target completion',
  review: 'Review date',
  steps: 'Steps in order · one task per line',
  resources: 'Estimated resources',
  duties: 'Proposed responsibilities',
  dependencies: 'Other dependencies',
  knowledge: 'Required knowledge',
  reason: 'Reason for qualification requirements',
}
export const outcomeLabels = {
  expectations: 'Original expectations',
  costs: 'Reported costs',
  benefits: 'Reported benefits',
  problems: 'Unexpected problems',
  delays: 'Delays',
  lessons: 'Lessons learned',
  stopped: 'Reason for discontinuation',
  followup: 'Further evaluation needed?',
}
export const progressLabels = {
  completed: 'Completed milestones',
  remaining: 'Remaining work',
  blocked: 'Blocked tasks and obstacles',
}
export const latest = (row: Idea, kind: string) => row.events.find((e) => e.kind === kind)
export const activeBallot = (row: Idea) =>
  row.ballots.find((b) => ['Scheduled', 'Open'].includes(b.state))
export const invitation = (row: Idea, user: string) =>
  row.events.find(
    (e) => ['Invited', 'Joined', 'Declined invitation'].includes(e.kind) && e.data.user === user,
  )?.kind
export const ongoing = (i: Idea) => pending.includes(i.state) && !activeBallot(i)
export const decided = (decision: string, kind: string) =>
  decision === 'Decline'
    ? 'Declined'
    : decision === 'Defer'
      ? 'Deferred'
      : decision === 'Return for revision'
        ? 'Returned for revision'
        : decision === 'Request additional research'
          ? kind === 'Suggestion'
            ? 'Additional information requested'
            : 'Needs clarification'
          : kind === 'Suggestion'
            ? 'Accepted'
            : 'Approved'
