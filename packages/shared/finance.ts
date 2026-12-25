import { z } from 'zod'

// Version the rules independently of the app. Monetary inputs are decimal text.
// Results use integer strings (cents for money and basis points for percentages).
import { engineVersion, shares } from './rules.js'
export { engineVersion, shares }
export const categories = [
  'Materials',
  'Equipment',
  'Transportation',
  'Fuel',
  'Utilities',
  'Insurance',
  'Rent',
  'Maintenance',
  'Marketing',
  'Administrative expenses',
  'Taxes and fees',
  'Software and services',
  'Other',
] as const
export const maxRows = 200
export const amountSchema = z
  .string()
  .regex(/^\d{1,30}(?:\.\d{1,2})?$/, 'Enter a nonnegative amount with up to two decimal places.')
const optionalAmount = amountSchema.or(z.literal(''))
const stableId = z.string().regex(/^[a-zA-Z0-9_-]{1,64}$/)
const label = z.string().trim().min(1, 'Enter a name.').max(100)
const line = z.strictObject({
  id: stableId,
  description: z.string().trim().max(140),
  amount: amountSchema,
})
const person = z.strictObject({
  id: stableId,
  name: label,
  role: z.enum(['OWNER', 'MANAGER', 'PARTNER']),
  minutes: z.int().min(0).max(59999999),
})
const unique = (rows: { id: string }[]) => new Set(rows.map((row) => row.id)).size === rows.length
export const scenarioSchema = z.strictObject({
  name: label,
  month: z.string().regex(/^[1-9]\d{3}-(0[1-9]|1[0-2])$/, 'Choose a month and year.'),
  description: z.string().max(1000),
  notes: z.string().max(4000),
  reserve: amountSchema,
  cash: optionalAmount,
  target: optionalAmount,
  revenue: z.array(line).max(maxRows).refine(unique, 'Revenue identifiers must be unique.'),
  expenses: z
    .array(line.extend({ category: z.enum(categories) }))
    .max(maxRows)
    .refine(unique, 'Expense identifiers must be unique.'),
  participants: z
    .array(person)
    .min(1)
    .max(maxRows)
    .refine(unique, 'Participant identifiers must be unique.')
    .refine((rows) => rows.filter((p) => p.role === 'OWNER').length === 1, 'Choose exactly one owner.'),
})
export type Scenario = z.infer<typeof scenarioSchema>
export type Participant = Scenario['participants'][number]
export type Expense = Scenario['expenses'][number]

export function cents(amount: string) {
  const [whole, decimal = ''] = amountSchema.parse(amount).split('.')
  return BigInt(whole) * 100n + BigInt(decimal.padEnd(2, '0'))
}
const total = (values: bigint[]) => values.reduce((sum, v) => sum + v, 0n)
// Half away from zero, for informational ratios only.
function ratio(n: bigint, d: bigint): string | null {
  if (d === 0n) return null
  const magnitude = n < 0n ? -n : n
  const rounded = (2n * magnitude + d) / (2n * d)
  return String(n < 0n ? -rounded : rounded)
}
export function percentage(n: bigint, d: bigint) {
  return ratio(n * 10000n, d)
}
const byId = (a: { id: string }, b: { id: string }) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0)

// Hamilton apportionment. The final cent never depends on entry order or role.
function apportion(amount: bigint, rows: { id: string; weight: bigint }[]) {
  const denominator = total(rows.map((r) => r.weight))
  if (!denominator) throw Error('A positive weight is required.')
  const parts = rows.map(({ id, weight }) => {
    const scaled = amount * weight
    return { id, value: scaled / denominator, remainder: scaled % denominator }
  })
  let unassigned = amount - total(parts.map((p) => p.value))
  parts.sort((a, b) => (a.remainder === b.remainder ? byId(a, b) : a.remainder > b.remainder ? -1 : 1))
  for (const part of parts) {
    if (!unassigned) break
    part.value++
    unassigned--
  }
  if (unassigned !== 0n) throw Error('Unreconciled allocation.')
  return new Map(parts.map((p) => [p.id, p.value]))
}
const weights = Object.entries(shares).map(([id, value]) => ({ id, weight: BigInt(value) }))
function split(profit: bigint) {
  const parts = apportion(profit, weights)
  return { owner: parts.get('owner')!, reserve: parts.get('reserve')!, workers: parts.get('workers')! }
}

// Each full dollar adds exactly the fixed percentage in cents to each bucket.
// Find the first cent in the relevant dollar whose actual pool reaches the target.
function requiredRevenue(rate: string, minutes: bigint, expenses: bigint) {
  if (!rate || !minutes) return null
  const required = (cents(rate) * minutes + 59n) / 60n
  if (!required) return String(expenses)
  const block = ((required - 1n) / BigInt(shares.workers)) * 100n
  for (let profit = block; profit <= block + 100n; profit++) {
    if (split(profit).workers >= required) return String(expenses + profit)
  }
  throw Error('Target could not be reconciled.')
}
export function calculate(input: Scenario) {
  const s = scenarioSchema.parse(input)
  const revenue = total(s.revenue.map((r) => cents(r.amount)))
  const expenses = total(s.expenses.map((r) => cents(r.amount)))
  const profit = revenue - expenses
  const distributable = profit > 0n ? profit : 0n
  const { owner, reserve, workers } = split(distributable)
  const minutes = total(s.participants.map((p) => BigInt(p.minutes)))
  const payments = minutes
    ? apportion(
        workers,
        s.participants.map((p) => ({ id: p.id, weight: BigInt(p.minutes) })),
      )
    : null
  const undistributed = minutes ? 0n : workers
  const participants = [...s.participants].sort(byId).map((p) => {
    const time = BigInt(p.minutes)
    const labor = payments?.get(p.id) ?? 0n
    const ownership = p.role === 'OWNER' ? owner : 0n
    return {
      ...p,
      participation: percentage(time, minutes),
      labor: String(labor),
      ownership: String(ownership),
      combined: String(labor + ownership),
      hourly: ratio(labor * 60n, time),
    }
  })
  const distributed = total(participants.map((p) => BigInt(p.labor)))
  const paid = total(participants.map((p) => BigInt(p.combined)))
  if (
    owner + reserve + workers !== distributable ||
    distributed + undistributed !== workers ||
    paid + reserve + undistributed !== distributable
  )
    throw Error('Financial totals did not reconcile.')
  const opening = cents(s.reserve)
  return {
    version: engineVersion,
    currency: 'USD',
    revenue: String(revenue),
    expenses: String(expenses),
    profit: String(profit),
    status: profit > 0n ? 'Profitable' : profit < 0n ? 'Operating loss' : 'Break-even',
    margin: percentage(profit, revenue),
    expenseRatio: percentage(expenses, revenue),
    expenseShares: [...s.expenses]
      .sort(byId)
      .map((r) => ({ id: r.id, percent: percentage(cents(r.amount), expenses) })),
    distributable: String(distributable),
    owner: String(owner),
    reserve: String(reserve),
    pool: String(workers),
    distributed: String(distributed),
    undistributed: String(undistributed),
    paid: String(paid),
    minutes: Number(minutes),
    workerCount: participants.filter((p) => p.minutes > 0).length,
    laborRate: ratio(distributed * 60n, minutes),
    revenueRate: ratio(revenue * 60n, minutes),
    expenseRate: ratio(expenses * 60n, minutes),
    profitRate: ratio(profit * 60n, minutes),
    opening: String(opening),
    closing: String(opening + reserve),
    breakEven: String(expenses),
    shortfall: String(profit < 0n ? -profit : 0n),
    targetRevenue: requiredRevenue(s.target, minutes, expenses),
    participants,
  }
}
export type Results = ReturnType<typeof calculate>
export type Summary = {
  id: string
  name: string
  revision: number
  createdAt: string
  updatedAt: string
  archivedAt: string | null
}
export type Snapshot = {
  allocation?: import('./allocation.js').Allocation
  source?: import('./allocation.js').Source
  scenario: Summary
  number: number
  engineVersion: string
  createdAt: string
  input: Scenario
  results: Results
}

// Pure allocation utilities shared with the revised engines. The 1.0.0 path is unchanged.
export { apportion, ratio }
