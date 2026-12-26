import { positive, sum, lesser } from './allocation.js'
import {
  amount,
  baseAccounts,
  cashTypes,
  catalog,
  claimKinds,
  delta,
  fundingKinds,
  indexBook,
  loanKinds,
  net,
  preview,
  type Entry,
} from './ledger.js'

export function statement(
  history: Entry[],
  start: string,
  end: string,
  openConcerns = 0,
  pendingTotal?: number,
) {
  const rows = history.filter((e) => e.day <= end),
    period = rows.filter((e) => e.day >= start),
    prior = rows.filter((e) => e.day < start)
  const { byId, status, reversed, children } = indexBook(rows),
    { accounts } = catalog(rows)
  const operating = Object.keys(accounts).filter((a) => accounts[a] === 'Operating cash')
  const growth = Object.keys(accounts).filter((a) => accounts[a] === 'Growth reserve')
  const cash = [...operating, ...growth, 'Protected']
  const balance = (keys: string[], items = rows) => sum(keys.map((k) => net(items, k)))
  const posted = period.filter((e) => e.debit)
  const account = (keys: string[]) => {
    const flow = (e: Entry) => sum(keys.map((k) => delta(e, k)))
    const deltas = posted.map(flow)
    const opening = balance(keys, prior),
      inflow = sum(deltas.map(positive)),
      outflow = sum(deltas.map((x) => positive(-x))),
      closing = balance(keys)
    const internal = posted.filter((e) => cash.includes(e.debit!) && cash.includes(e.credit!))
    const corrections = posted.filter(
      (e) => ['Reverse', 'Increase cash', 'Decrease cash'].includes(e.kind) && !internal.includes(e),
    )
    const external = posted.filter((e) => !internal.includes(e) && !corrections.includes(e))
    const received = sum(external.map((e) => positive(flow(e)))),
      spent = sum(external.map((e) => positive(-flow(e)))),
      transfers = sum(internal.map(flow)),
      adjusted = sum(corrections.map(flow))
    return {
      opening,
      inflow,
      outflow,
      closing,
      received,
      spent,
      transfers,
      adjusted,
      difference: opening + received - spent + transfers + adjusted - closing,
    }
  }
  const plans = rows.filter(
    (e) => e.kind === 'Plan' && ['Approved', 'Partially settled'].includes(status(e).state),
  )
  const pending = rows.filter(
    (e) =>
      claimKinds.includes(e.kind) &&
      ['Submitted', 'Approved', 'Needs clarification'].includes(status(e).state),
  )
  const obligations = rows.filter(
    (e) =>
      e.kind === 'Post claim' &&
      e.credit === 'Reimbursements' &&
      !reversed(e) &&
      status(e).remaining > 0n,
  )
  const held = (keys: string[]) =>
    sum(plans.filter((e) => keys.includes(e.detail.account!)).map((e) => status(e).remaining))
  const committed = held(operating),
    reserved = held(growth)
  const outstanding = -net(rows, 'Reimbursements')
  const op = account(operating),
    reserve = balance(growth),
    protectedBalance = net(rows, 'Protected')
  const target = amount(rows.findLast((e) => e.kind === 'Target')?.detail.amount)
  const protectionGap = positive(target - protectedBalance)
  const free = op.closing - committed - outstanding,
    unused = reserve - reserved
  const accountGaps = [...operating, ...growth].filter((k) => held([k]) > net(rows, k))
  const sales = -net(period, 'Revenue'),
    expenses = net(period, 'Expenses'),
    profit = sales - expenses
  const funding = sum(
    posted.map((e) => {
      const original = e.kind === 'Reverse' ? byId.get(e.sourceId!) : e
      return original && fundingKinds.includes(original.kind)
        ? BigInt(e.cents) * (original === e ? 1n : -1n)
        : 0n
    }),
  )
  const failures: string[] = [],
    warnings: string[] = []
  const reconciliation = Object.keys(accounts).map((name) => ({ name, ...account([name]) }))
  const consolidated = account(cash)
  if (
    consolidated.difference ||
    consolidated.transfers ||
    sum(reconciliation.map((a) => a.closing)) ||
    reconciliation.some((a) => a.difference)
  )
    failures.push('Account reconciliation difference')
  if (outstanding !== sum(obligations.map((e) => status(e).remaining)))
    failures.push('Reimbursement discrepancy')
  if (
    cash.some((k) => net(rows, k) < 0n) ||
    ['Owner debt', 'Borrowing', 'Reimbursements'].some((k) => net(rows, k) > 0n)
  )
    failures.push('Unsupported balance or protected fund violation')
  const seen = new Set<string>(),
    duplicates: Entry[] = [],
    missing: Entry[] = []
  for (const e of rows) {
    if (
      !e.category ||
      !!e.debit !== !!e.credit ||
      (e.debit &&
        (e.debit === e.credit || !accounts[e.debit] || !accounts[e.credit!] || BigInt(e.cents) <= 0n))
    )
      failures.push('Unclassified or invalid journal ' + e.id)
    if (!e.kind.startsWith('Recurring') && status(e).remaining < 0n)
      failures.push('Excess settlement ' + e.id)
    if (e.debit && !reversed(e) && e.kind !== 'Reverse') {
      const key = [e.day, e.cents, e.debit, e.credit, e.description.toLowerCase()].join('|')
      if (seen.has(key)) duplicates.push(e)
      seen.add(key)
      const source = e.sourceId ? byId.get(e.sourceId) : undefined
      const hasProof = (item: Entry) =>
        item.file ||
        item.restricted ||
        item.detail.evidence ||
        children(item).some((x) => x.kind === 'Evidence' || x.kind === 'Redaction')
      if (
        ['Expenses', 'Equipment', 'Growth spending', 'Emergency spending'].includes(e.debit) &&
        !hasProof(e) &&
        !(source && hasProof(source))
      )
        missing.push(e)
    }
  }
  const loans = rows.filter(
    (e) => loanKinds.includes(e.kind) && ['Owner debt', 'Borrowing'].includes(e.credit!) && !reversed(e),
  )
  for (const key of ['Owner debt', 'Borrowing'])
    if (sum(loans.filter((e) => e.credit === key).map((e) => status(e).remaining)) !== -net(rows, key))
      failures.push('Debt discrepancy')
  for (const [n, label] of [
    [duplicates.length, 'possible duplicate postings'],
    [missing.length, 'purchases without evidence'],
    [plans.length, 'outstanding commitments'],
    [obligations.length, 'unsettled reimbursements'],
    [pendingTotal ?? pending.length, 'pending expense requests'],
    [openConcerns, 'open financial concerns'],
  ] as const)
    if (n) warnings.push(n + ' ' + (n === 1 ? label.slice(0, -1) : label))
  if (free < 0n || unused < 0n) warnings.push('Unfunded obligations')
  for (const key of accountGaps.filter((k) => (operating.includes(k) ? free >= 0n : unused >= 0n)))
    warnings.push(key + ' has insufficient funds for its commitments')
  if (protectionGap) warnings.push('Protection target gap')
  const distribution = new Map<string, bigint>()
  for (const e of posted)
    if (delta(e, 'Expenses'))
      distribution.set(e.category, (distribution.get(e.category) ?? 0n) + delta(e, 'Expenses'))
  // Illustrative coverage only. Debt principal and reimbursements are distinct accounts.
  const allocation = preview(profit, rows)
  const debt = positive(-net(rows, 'Owner debt') - net(rows, 'Borrowing'))
  const marked = sum(
    posted
      .filter((e) => e.kind === 'Transfer' && e.detail.designation && !reversed(e))
      .map((e) => BigInt(e.cents)),
  )
  const funded = lesser(allocation.reserve, marked)
  const spendable = positive(free - debt)
  const distributionGap = positive(allocation.distributable - funded - spendable)
  return {
    rows,
    period,
    posted,
    prior,
    operating,
    growth,
    cash,
    op,
    sales,
    expenses,
    profit,
    allocation,
    distributionGap,
    spendable,
    debt,
    funded,
    funding,
    reserve,
    protectedBalance,
    target,
    protectionGap,
    committed,
    reserved,
    outstanding,
    obligations,
    pending,
    pendingTotal: pendingTotal ?? pending.length,
    plans,
    available: positive(free),
    gap: positive(-free),
    availableGrowth: positive(unused),
    reserveGap: positive(-unused),
    potential: positive(unused - protectionGap),
    failures,
    warnings,
    missing,
    duplicates,
    reconciliation,
    consolidated,
    distribution,
  }
}
export type Statement = ReturnType<typeof statement>
// Check every affected business day, including later activity when backdating.
export function validBalances(rows: Entry[]) {
  const { accounts } = catalog(rows)
  const funds = Object.keys(accounts).filter(
    (k) => cashTypes.includes(accounts[k]) || baseAccounts[k] === 'Liability',
  )
  const total = new Map<string, bigint>()
  for (const e of [...rows].sort((a, b) => a.day.localeCompare(b.day) || a.sequence - b.sequence)) {
    for (const k of [e.debit, e.credit]) {
      if (!k || !funds.includes(k)) continue
      const value = (total.get(k) ?? 0n) + delta(e, k)
      if (baseAccounts[k] === 'Liability' ? value > 0n : value < 0n) return false
      total.set(k, value)
    }
  }
  return true
}
