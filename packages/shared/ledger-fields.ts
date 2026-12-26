import {
  choices,
  privileged,
  ordinary,
  seriesKinds,
  claimKinds,
  indexBook,
  type Entry,
  type Kind,
  type Book,
  type Command,
} from './ledger.js'
type Field = keyof Command['fields']
const fields = (...names: Field[]) => names
const purchase = fields(
  'amount',
  'category',
  'purpose',
  'vendor',
  'invoice',
  'method',
  'task',
  'shift',
  'project',
  'proposal',
)
const sale = fields(
  'amount',
  'category',
  'source',
  'customer',
  'invoice',
  'project',
  'proposal',
  'attribution',
)
const finance = fields('amount', 'account', 'purpose')
const cadence = fields('due', 'cadence', 'interval', 'end', 'reminder')
const required: Partial<Record<Kind, Field[]>> = {
  Receipt: [...sale, 'account', 'method'],
  Expected: [...sale, 'account', 'due'],
  Invoiced: [...sale, 'account', 'due'],
  Expense: [...purchase, 'account', 'travel'],
  'Asset purchase': finance.concat('vendor', 'proposal', 'invoice', 'project'),
  Claim: [...purchase, 'account', 'funding', 'travel'],
  Draft: [...purchase, 'account', 'funding', 'travel'],
  Approve: ['override'],
  Reimburse: ['amount', 'account', 'method'],
  Opening: finance,
  Transfer: [...finance, 'destination', 'proposal', 'designation'],
  Protect: finance,
  Release: finance,
  Growth: [...finance, 'proposal', 'vendor', 'project'],
  Emergency: [...finance, 'proposal', 'vendor', 'project'],
  Plan: [...finance, 'purposeType', 'category', 'responsible', 'due', 'proposal', 'vendor', 'project'],
  Settle: ['amount', 'method'],
  Receive: ['amount', 'method'],
  Pay: ['amount', 'method'],
  'Startup capital': finance,
  Investment: finance,
  'Owner loan': [...finance, 'terms', 'repayment'],
  Borrow: [...finance, 'repayment'],
  Repay: ['amount', 'account'],
  Convert: ['amount', 'purpose'],
  'Owner expense': [...purchase, 'classification', 'repayment'],
  'Owner growth': fields(
    'amount',
    'classification',
    'purpose',
    'repayment',
    'vendor',
    'proposal',
    'project',
  ),
  'Customer refund': ['amount'],
  'Supplier refund': ['amount'],
  'Increase cash': finance,
  'Decrease cash': finance,
  'Recurring revenue': [...sale, 'account', 'method', ...cadence],
  'Recurring expense': [...purchase, 'account', ...cadence],
  Trip: [
    'purpose',
    'origin',
    'destinationPlace',
    'distance',
    'startMeter',
    'endMeter',
    'transport',
    'task',
    'shift',
  ],
  Question: ['topic'],
  Respond: ['response'],
  Evidence: ['evidence'],
  Redaction: ['evidence'],
  Account: ['name', 'pool', 'reference'],
  Category: ['name', 'group'],
  Mileage: ['amount'],
  Target: ['amount'],
  Preview: ['owner', 'growth'],
}
const optional = fields(
  'designation',
  'method',
  'customer',
  'vendor',
  'invoice',
  'task',
  'shift',
  'travel',
  'project',
  'proposal',
  'attribution',
  'evidence',
  'startMeter',
  'endMeter',
  'reference',
  'notes',
  'override',
)
export function inputs(k: Kind): Field[] {
  const list = required[k] ?? []
  return k === 'Question' ||
    k === 'Respond' ||
    k === 'Resolve' ||
    k === 'Trip' ||
    k === 'Evidence' ||
    k === 'Redaction' ||
    k === 'Withdraw'
    ? list
    : [...list, 'notes', 'evidence']
}
export function needed(k: Kind, f: Field, d: Command['fields']) {
  if (f === 'interval') return d.cadence === 'Custom days'
  if (f === 'repayment') return d.classification !== 'Permanent investment'
  if (f === 'end') return false
  if (f === 'method' && k === 'Receipt') return true
  if (f === 'account' && claimKinds.includes(k)) return d.funding === 'Company'
  if (f === 'category' && k === 'Plan') return d.purposeType === 'Operating'
  if (f === 'attribution') return !!d.proposal
  return !optional.includes(f)
}
export const labels: Partial<Record<Field, string>> = {
  designation: 'Allocation already funded',
  amount: 'Amount (USD)',
  account: 'Funding account',
  purpose: 'Business purpose',
  source: 'Revenue source',
  customer: 'Customer reference',
  invoice: 'Invoice reference',
  proposal: 'Approved proposal',
  responsible: 'Responsible person',
  purposeType: 'Type of use',
  project: 'Project or activity',
  travel: 'Travel record',
  method: 'Payment method',
  due: 'Due or expected date',
  end: 'Last date',
  interval: 'Days between occurrences',
  funding: 'Paid by',
  repayment: 'Repayment expectations',
  origin: 'Starting point',
  destinationPlace: 'Destination',
  distance: 'Business miles',
  startMeter: 'Starting odometer',
  endMeter: 'Ending odometer',
  transport: 'Transportation',
  override: 'Sole reviewer justification',
  evidence: 'Private evidence reference',
  reference: 'Private account alias',
  attribution: 'Basis for direct attribution',
  owner: 'Owner %',
  growth: 'Growth %',
  name: 'Display name',
  pool: 'Account purpose',
  group: 'Category type',
  notes: 'Private notes',
}
export function fieldLabel(k: Kind, f: Field) {
  if (
    f === 'account' &&
    [
      'Receipt',
      'Opening',
      'Expected',
      'Invoiced',
      'Investment',
      'Startup capital',
      'Owner loan',
      'Borrow',
      'Release',
      'Recurring revenue',
    ].includes(k)
  )
    return 'Receiving account'
  if (f === 'amount' && k === 'Mileage') return 'USD per mile (illustrative)'
  return labels[f] ?? f.charAt(0).toUpperCase() + f.slice(1)
}
export function allowedRole(k: Kind, role: string) {
  return role === 'OWNER' || (!privileged.includes(k) && (role === 'MANAGER' || ordinary.includes(k)))
}
export function actions(book: Book, e: Entry, id: string, role: string) {
  const { byId, status, reversed } = indexBook(book.rows),
    { state, remaining } = status(e)
  const own = id === e.actorId,
    owner = role === 'OWNER',
    result: Kind[] = []
  if (e.debit) {
    result.push('Question')
    if (!reversed(e) && e.kind !== 'Reverse') {
      if (
        ![
          'Partly refunded',
          'Refunded',
          'Partly reimbursed',
          'Reimbursed',
          'Partially settled',
          'Settled',
        ].includes(state)
      )
        result.push('Reverse')
      if (e.credit === 'Revenue' && state !== 'Refunded') result.push('Customer refund')
      if (
        (e.debit === 'Expenses' ||
          (role === 'OWNER' &&
            ['Equipment', 'Growth spending', 'Emergency spending'].includes(e.debit) &&
            e.kind !== 'Owner growth')) &&
        e.credit !== 'Reimbursements' &&
        !['Owner expense'].includes(e.kind) &&
        state !== 'Refunded'
      )
        result.push('Supplier refund')
      if (e.credit === 'Reimbursements' && state !== 'Reimbursed') result.push('Reimburse')
      if (['Borrowing', 'Owner debt'].includes(e.credit!) && state !== 'Settled') {
        result.push('Repay')
        if (e.credit === 'Owner debt') result.push('Convert')
      }
    }
  }
  if (claimKinds.includes(e.kind)) {
    if (own && state === 'Draft') result.push('Submit')
    if (own && state === 'Needs clarification') result.push('Reply')
    if (state === 'Submitted' && !own) result.push('Approve', 'Clarify', 'Reject')
    if (
      state === 'Submitted' &&
      own &&
      owner &&
      !book.people.some((p) => p.active && p.role === 'MANAGER')
    )
      result.push('Approve')
  }
  if (owner && e.kind === 'Reverse' && !book.rows.some((c) => c.sourceId === e.id && c.debit))
    result.push('Expense', 'Receipt', 'Asset purchase', 'Growth', 'Emergency')
  if (e.kind === 'Plan' && !['Cancelled', 'Settled'].includes(state)) {
    if (e.detail.purposeType === 'Operating' || owner)
      result.push(state === 'Planned' ? 'Authorize' : 'Settle', 'Cancel')
  }
  if (
    (seriesKinds.includes(e.kind) || (['Expected', 'Invoiced'].includes(e.kind) && remaining > 0n)) &&
    !['Received', 'Ended', 'Cancelled'].includes(state)
  ) {
    result.push(e.kind === 'Recurring expense' ? 'Pay' : 'Receive', 'Cancel')
    if (seriesKinds.includes(e.kind)) result.push('Skip')
  }
  if (e.kind === 'Question' && state === 'Open') {
    result.push('Respond')
    if (!own) result.push('Resolve')
  }
  if (e.kind === 'Redaction') result.push('Withdraw')
  if (
    e.debit ||
    claimKinds.includes(e.kind) ||
    ['Expected', 'Invoiced', 'Plan', ...seriesKinds].includes(e.kind)
  ) {
    if (own || role !== 'PARTNER') result.push('Evidence')
    if (e.debit || !claimKinds.includes(e.kind) || state === 'Posted') result.push('Redaction')
  }
  if (e.kind === 'Post claim' && byId.get(e.sourceId!)?.actorId === id)
    return result.filter((k) => !['Reimburse'].includes(k) && allowedRole(k, role))
  return result.filter((k) => allowedRole(k, role))
}
export function validChoice(field: string, s: string) {
  return !Object.hasOwn(choices, field) || choices[field].includes(s)
}
