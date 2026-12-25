import { z } from 'zod'
import { amountSchema as money, cents, percentage, ratio, scenarioSchema } from './finance.js'
import {
  allocate,
  allocation,
  annualVersion,
  bps,
  distribute,
  lesser,
  monthlyVersion,
  positive,
  reference,
  sourceRef,
  sum,
} from './allocation.js'

export const methods = [
  'Fixed balance',
  'Percent of available',
  'Monthly average',
  'Months of coverage',
  'Future requirement',
  'No additional retention',
] as const
export const reserveFields = {
  growth: 'Growth spending',
  emergency: 'Emergency spending',
  commit: 'New commitments',
  settle: 'Pay commitments',
  cancel: 'Cancel commitments',
  add: 'Reserve adjustment in',
  remove: 'Reserve adjustment out',
}
const identity = z.string().regex(/^[A-Za-z0-9_-]{1,64}$/)
const unique = (v: { id: string }[]) => new Set(v.map((p) => p.id)).size === v.length
const monthSchema = z
  .strictObject({
    sales: money,
    costs: money,
    rate: allocation,
    source: sourceRef.optional(),
    growth: money,
    emergency: money,
    commit: money,
    settle: money,
    cancel: money,
    add: money,
    remove: money,
    reason: z.string().max(1000),
    time: z
      .array(z.strictObject({ id: identity, minutes: z.int().min(0).max(59999999) }))
      .max(200)
      .refine(unique, 'Repeated worker.'),
  })
  .refine(
    (m) => !(cents(m.add) || cents(m.remove) || cents(m.cancel)) || !!m.reason.trim(),
    'Explain adjustments or cancelled commitments.',
  )
export const annualSchema = z
  .strictObject({
    name: scenarioSchema.shape.name,
    year: z.int().min(1000).max(9999),
    notes: z.string().max(4000),
    opening: money,
    protected: money,
    release: money,
    releaseReason: z.string().max(1000),
    cash: money.or(z.literal('')),
    people: z
      .array(
        z.strictObject({
          id: identity,
          name: scenarioSchema.shape.name,
          role: z.enum(['OWNER', 'MANAGER', 'PARTNER']),
        }),
      )
      .min(1)
      .max(200)
      .refine(unique, 'Repeated participant.')
      .refine((ps) => ps.filter((p) => p.role === 'OWNER').length === 1, 'Choose one owner.'),
    months: z.array(monthSchema).length(12),
    retention: z.strictObject({
      method: z.enum(methods),
      balance: money,
      percent: bps,
      months: z.int().positive().max(999999),
      assumption: z.string().max(1000),
    }),
  })
  .superRefine((s, ctx) => {
    const problem = (message: string) => ctx.addIssue({ code: 'custom', message })
    if (cents(s.release) > cents(s.protected) || (cents(s.release) && !s.releaseReason.trim()))
      problem('A release requires an explanation and cannot exceed opening protection.')
    if (s.retention.method === 'Future requirement' && !s.retention.assumption.trim())
      problem('Explain the projected requirement.')
    const ids = new Set(s.people.map((p) => p.id))
    for (const [index, m] of s.months.entries()) {
      if (m.time.length !== ids.size || m.time.some((p) => !ids.has(p.id)))
        problem('Month ' + (index + 1) + ' must include each participant once.')
    }
  })
export type Year = z.infer<typeof annualSchema>
export type Period = Year['months'][number]
export function emptyPeriod(people: Year['people']): Period {
  return {
    sales: '0',
    costs: '0',
    rate: { ...reference },
    time: people.map((p) => ({ id: p.id, minutes: 0 })),
    growth: '0',
    emergency: '0',
    commit: '0',
    settle: '0',
    cancel: '0',
    add: '0',
    remove: '0',
    reason: '',
  }
}
export function emptyYear(year: number): Year {
  const people: Year['people'] = [{ id: 'p01', name: 'Owner', role: 'OWNER' }]
  return {
    name: 'Untitled year',
    year,
    opening: '0',
    protected: '0',
    release: '0',
    releaseReason: '',
    cash: '',
    people,
    notes: '',
    months: Array.from({ length: 12 }, () => emptyPeriod(people)),
    retention: {
      method: 'No additional retention',
      balance: '0',
      percent: 0,
      months: 1,
      assumption: '',
    },
  }
}
function desired(r: Year['retention'], base: bigint, compensation: bigint, prior: bigint) {
  switch (r.method) {
    case 'Fixed balance':
    case 'Future requirement':
      return cents(r.balance)
    case 'Percent of available':
      return BigInt(ratio(base * BigInt(r.percent), 10000n)!)
    case 'Monthly average':
      return BigInt(ratio(compensation, 12n)!)
    case 'Months of coverage':
      return BigInt(ratio(compensation * BigInt(r.months), 12n)!)
    case 'No additional retention':
      return prior
  }
}
function amounts<T extends Record<string, bigint>>(o: T) {
  return Object.fromEntries(Object.entries(o).map(([k, v]) => [k, String(v)])) as Record<keyof T, string>
}
export function annual(input: Year) {
  const s = annualSchema.parse(input),
    opening = cents(s.opening),
    release = cents(s.release),
    prior = cents(s.protected) - release
  // For attribution only, use the opening and adjustment dollars available
  // at each movement before using current-year growth. No source can go below zero.
  let other = opening + release,
    current = 0n,
    due = 0n
  const available = () => current + other
  function spend(request: bigint) {
    const outside = lesser(other, request),
      fromProfit = lesser(current, request - outside)
    current -= fromProfit
    other -= outside
    return { paid: outside + fromProfit, fromProfit, missing: request - outside - fromProfit }
  }
  const months = s.months.map((m, index) => {
    const time = new Map(m.time.map((p) => [p.id, p.minutes]))
    const people = s.people.map((p) => ({ ...p, minutes: time.get(p.id)! }))
    const revenue = cents(m.sales),
      expenses = cents(m.costs),
      profit = revenue - expenses,
      distributable = positive(profit)
    const { owner, reserve, workers } = allocate(distributable, m.rate)
    const { participants, minutes, distributed, undistributed } = distribute(workers, owner, people)
    const start = available(),
      added = cents(m.add),
      committed = cents(m.commit),
      cancelled = cents(m.cancel)
    current += reserve
    other += added
    due += committed
    if (cancelled + cents(m.settle) > due)
      throw Error(
        'Month ' + (index + 1) + ': payments and cancellations exceed outstanding commitments.',
      )
    due -= cancelled
    const settlement = spend(cents(m.settle))
    due -= settlement.paid
    // An unpaid settlement remains committed, never deducted as a second cost.
    const free = () => positive(available() - due)
    const pay = (value: string) => spend(lesser(cents(value), free()))
    const growth = pay(m.growth),
      emergency = pay(m.emergency),
      removed = pay(m.remove)
    const unfunded =
      cents(m.growth) -
      growth.paid +
      cents(m.emergency) -
      emergency.paid +
      cents(m.remove) -
      removed.paid
    const end = available(),
      loss = positive(-profit)
    if (start + added + reserve !== end + growth.paid + emergency.paid + removed.paid + settlement.paid)
      throw Error('Monthly reserves do not reconcile.')
    return {
      month: index + 1,
      version: monthlyVersion,
      rate: m.rate,
      participants,
      minutes: Number(minutes),
      ...amounts({
        revenue,
        expenses,
        profit,
        distributable,
        owner,
        reserve,
        pool: workers,
        distributed,
        undistributed,
        loss,
        start,
        added,
        committed,
        cancelled,
        settlement: settlement.paid,
        unpaid: settlement.missing,
        due,
        growth: growth.paid,
        emergency: emergency.paid,
        removed: removed.paid,
        unfunded,
        end,
        free: free(),
        reinvested: growth.fromProfit,
        otherUse: emergency.fromProfit + settlement.fromProfit + removed.fromProfit,
      }),
    }
  })
  type Key = Exclude<
    keyof (typeof months)[number],
    'version' | 'month' | 'rate' | 'participants' | 'minutes'
  >
  const total = (k: Key) => sum(months.map((m) => BigInt(m[k])))
  const revenue = total('revenue'),
    expenses = total('expenses'),
    profit = revenue - expenses,
    distributable = total('distributable'),
    loss = total('loss')
  const owner = total('owner'),
    reserve = total('reserve'),
    pool = total('pool'),
    monthly = total('distributed'),
    undistributed = total('undistributed')
  const growth = total('growth'),
    emergency = total('emergency'),
    removed = total('removed'),
    added = total('added'),
    settled = total('settlement')
  const remaining = available(),
    held = lesser(due, remaining),
    commitmentGap = due - held,
    base = remaining - held
  const target = desired(s.retention, base, monthly, prior),
    needed = positive(target - prior),
    extra = lesser(base, needed),
    protectionGap = needed - extra
  const retained = spend(extra),
    protectedClosing = prior + extra,
    eligible = base - extra
  const people = s.people.map((p) => ({
    ...p,
    minutes: months.reduce((a, m) => a + m.participants.find((q) => q.id === p.id)!.minutes, 0),
  }))
  const distribution = distribute(eligible, 0n, people),
    surplus = distribution.distributed,
    pending = distribution.undistributed
  const funding = spend(surplus),
    closing = available(),
    freeClosing = closing - held - pending
  const statements = distribution.participants.map((p) => {
    const history = months.map((m) => m.participants.find((r) => r.id === p.id)!)
    const work = sum(history.map((r) => BigInt(r.labor))),
      individualSurplus = BigInt(p.labor),
      ownership = sum(history.map((r) => BigInt(r.ownership))),
      time = BigInt(p.minutes)
    return {
      id: p.id,
      name: p.name,
      role: p.role,
      minutes: p.minutes,
      participation: p.participation,
      ...amounts({
        monthly: work,
        surplus: individualSurplus,
        ownership,
        labor: work + individualSurplus,
        combined: work + individualSurplus + ownership,
      }),
      hourly: ratio(60n * work, time),
      withSurplus: ratio(60n * (work + individualSurplus), time),
    }
  })
  const labor = monthly + surplus,
    combined = labor + owner,
    unfunded = total('unfunded'),
    shortfall = unfunded + commitmentGap + protectionGap + loss
  const fromProfit = funding.fromProfit,
    priorSurplus = surplus - fromProfit,
    retainedCurrent = current + retained.fromProfit
  const reinvested = total('reinvested'),
    otherUse = total('otherUse')
  if (
    owner + pool + reserve !== distributable ||
    monthly + undistributed !== pool ||
    profit !== distributable - loss ||
    opening + cents(s.protected) + reserve + added !==
      growth + emergency + removed + settled + protectedClosing + closing + surplus ||
    due !== total('committed') - total('cancelled') - settled ||
    surplus + pending !== eligible ||
    freeClosing < 0n ||
    sum(statements.map((p) => BigInt(p.combined))) !== combined ||
    retainedCurrent + reinvested + otherUse + fromProfit !== reserve
  )
    throw Error('Annual sources and uses do not reconcile.')
  const effective = (value: bigint) => (profit > 0n ? percentage(value, distributable) : null)
  return {
    version: annualVersion,
    currency: 'USD',
    months,
    statements,
    minutes: Number(distribution.minutes),
    ...amounts({
      revenue,
      expenses,
      profit,
      distributable,
      loss,
      owner,
      reserve,
      pool,
      monthly,
      undistributed,
      opening,
      prior,
      release,
      added,
      removed,
      growth,
      emergency,
      settled,
      due,
      held,
      commitmentGap,
      remaining,
      base,
      target,
      needed,
      extra,
      protectedClosing,
      protectionGap,
      eligible,
      surplus,
      pending,
      closing,
      freeClosing,
      unfunded,
      shortfall,
      labor,
      combined,
      fromProfit,
      priorSurplus,
      retainedCurrent,
      reinvested,
      otherUse,
    }),
    zeroMonths: months.filter((m) => m.distributed === '0').map((m) => m.month),
    average: ratio(monthly, 12n)!,
    hourly: ratio(60n * monthly, distribution.minutes),
    withSurplus: ratio(60n * labor, distribution.minutes),
    effective: {
      ownership: effective(owner),
      labor: effective(monthly + fromProfit),
      reinvestment: effective(reinvested),
      retained: effective(retainedCurrent),
      other: effective(otherUse),
      undistributed: effective(undistributed),
    },
  }
}
export type Annual = ReturnType<typeof annual>
