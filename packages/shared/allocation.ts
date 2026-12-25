import { z } from 'zod'
import {
  apportion,
  cents,
  percentage,
  ratio,
  scenarioSchema,
  type Results,
  type Scenario,
} from './finance.js'

export const monthlyVersion = 'monthly-2.0.0',
  annualVersion = 'annual-1.0.0'
export const reference = { owner: 1000, growth: 2000 }
export const bps = z.int().min(0).max(10000)
export const allocation = z
  .strictObject({ owner: bps, growth: bps, model: z.uuid().optional() })
  .refine((r) => r.owner + r.growth <= 5000, 'Ownership and growth together cannot exceed 50%.')
export type Allocation = z.infer<typeof allocation>
export const worker = (r: Allocation) => 10000 - r.owner - r.growth
export const rateText = (n: number) =>
  Math.floor(n / 100) + (n % 100 ? '.' + String(n % 100).padStart(2, '0') : '')
export const parseRate = (s: string) => (/^\d{1,3}(?:\.\d{1,2})?$/.test(s) ? Number(cents(s)) : NaN)
export const rateLabel = (r: Allocation) =>
  [r.owner, r.growth, worker(r)].map((v) => rateText(v) + '%').join(' / ')
export const sourceRef = z.strictObject({ id: z.uuid(), revision: z.int().positive().max(2147483647) })
export type Source = z.infer<typeof sourceRef>
export const modelSchema = z
  .strictObject({
    name: scenarioSchema.shape.name,
    description: z.string().trim().max(1000),
    notes: z.string().trim().max(4000),
    rate: allocation,
    existing: allocation,
    effective: scenarioSchema.shape.month.or(z.literal('')),
    explanation: z.string().trim().max(1000),
    notice: z.string().trim().max(1000),
    published: z.boolean(),
  })
  .refine(
    (v) => !v.rate.model && (!v.effective || (!!v.explanation && !!v.notice)),
    'A proposed change needs an explanation and notice information.',
  )
export type Model = z.infer<typeof modelSchema>
export const blankModel = (): Model => ({
  name: 'New model',
  description: '',
  notes: '',
  rate: { ...reference },
  existing: { ...reference },
  effective: '',
  explanation: '',
  notice: '',
  published: false,
})
export const sum = (xs: bigint[]) => xs.reduce((a, b) => a + b, 0n)
export const positive = (n: bigint) => (n > 0n ? n : 0n)
export const lesser = (a: bigint, b: bigint) => (a < b ? a : b)

// Hamilton rounding, with the worker floor taking precedence over the
// lowest-priority residual cent awarded to either non-labor bucket.
function divide(n: bigint, r: Allocation) {
  const weights = [
    { id: 'owner', weight: BigInt(r.owner) },
    { id: 'reserve', weight: BigInt(r.growth) },
    { id: 'workers', weight: BigInt(worker(r)) },
  ]
  const parts = apportion(n, weights)
  let owner = parts.get('owner')!,
    reserve = parts.get('reserve')!,
    workers = parts.get('workers')!
  if (workers * 2n < n) {
    const a = n * weights[0].weight,
      b = n * weights[1].weight
    const takeOwner = owner > a / 10000n && (reserve === b / 10000n || a % 10000n < b % 10000n)
    if (takeOwner) owner--
    else reserve--
    workers++
  }
  if (owner < 0n || reserve < 0n || workers * 2n < n || owner + reserve + workers !== n)
    throw Error('Allocation failed reconciliation.')
  return { owner, reserve, workers }
}
export function allocate(n: bigint, r: Allocation) {
  if (n < 0n) throw Error('Expected positive profit or zero')
  return divide(n, allocation.parse(r))
}

// A worker allocation never exceeds the ceiling of its exact quota.
// Start at the first possible cent, then test actual allocations. No
// monotonicity assumption about largest remainders is needed.
export function targetProfit(required: bigint, r: Allocation) {
  allocation.parse(r)
  if (!required) return 0n
  const w = BigInt(worker(r)),
    end = (required * 10000n + w - 1n) / w
  for (let n = ((required - 1n) * 10000n) / w + 1n; n <= end; n++)
    if (divide(n, r).workers >= required) return n
  throw Error('Target failed reconciliation.')
}
type Person = Scenario['participants'][number]
export function distribute(pool: bigint, ownership: bigint, people: Person[]) {
  const minutes = sum(people.map((p) => BigInt(p.minutes)))
  const labor = minutes
    ? apportion(
        pool,
        people.map((p) => ({ id: p.id, weight: BigInt(p.minutes) })),
      )
    : null
  const participants = [...people]
    .sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))
    .map((p) => {
      const t = BigInt(p.minutes),
        v = labor?.get(p.id) ?? 0n,
        own = p.role === 'OWNER' ? ownership : 0n
      return {
        ...p,
        participation: percentage(t, minutes),
        labor: String(v),
        ownership: String(own),
        combined: String(v + own),
        hourly: ratio(60n * v, t),
      }
    })
  const distributed = sum(participants.map((p) => BigInt(p.labor))),
    undistributed = minutes ? 0n : pool
  if (distributed + undistributed !== pool) throw Error('Worker distribution did not reconcile.')
  return { participants, minutes, distributed, undistributed }
}
export type Revised = Results & { allocation: Allocation }
export function monthly(input: Scenario, config: Allocation): Revised {
  const s = scenarioSchema.parse(input),
    r = allocation.parse(config)
  const revenue = sum(s.revenue.map((x) => cents(x.amount))),
    expenses = sum(s.expenses.map((x) => cents(x.amount))),
    profit = revenue - expenses
  const distributable = positive(profit),
    { owner, reserve, workers } = divide(distributable, r)
  const { minutes, distributed, undistributed, participants } = distribute(
    workers,
    owner,
    s.participants,
  )
  const opening = cents(s.reserve)
  return {
    version: monthlyVersion,
    currency: 'USD',
    allocation: r,
    revenue: String(revenue),
    expenses: String(expenses),
    profit: String(profit),
    status: profit > 0n ? 'Profitable' : profit < 0n ? 'Operating loss' : 'Break-even',
    margin: percentage(profit, revenue),
    expenseRatio: percentage(expenses, revenue),
    expenseShares: [...s.expenses]
      .sort((a, b) => (a.id < b.id ? -1 : 1))
      .map((e) => ({ id: e.id, percent: percentage(cents(e.amount), expenses) })),
    distributable: String(distributable),
    owner: String(owner),
    reserve: String(reserve),
    pool: String(workers),
    distributed: String(distributed),
    undistributed: String(undistributed),
    paid: String(owner + distributed),
    minutes: Number(minutes),
    workerCount: participants.filter((p) => p.minutes > 0).length,
    laborRate: ratio(distributed * 60n, minutes),
    revenueRate: ratio(revenue * 60n, minutes),
    expenseRate: ratio(expenses * 60n, minutes),
    profitRate: ratio(profit * 60n, minutes),
    opening: String(opening),
    closing: String(opening + reserve),
    breakEven: String(expenses),
    shortfall: String(positive(-profit)),
    targetRevenue:
      s.target && minutes
        ? String(expenses + targetProfit((cents(s.target) * minutes + 59n) / 60n, r))
        : null,
    participants,
  }
}
export function basis(r: Results) {
  return (r as Partial<Revised>).allocation ?? reference
}
