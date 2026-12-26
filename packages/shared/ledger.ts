import { Temporal } from '@js-temporal/polyfill'
import { z } from 'zod'
import { allocate, allocation, monthlyVersion, positive, reference, sum } from './allocation.js'
import { cents } from './finance.js'

export const sales = [
  'Product sales',
  'Service revenue',
  'Contract revenue',
  'Online sales',
  'Licensing revenue',
  'Business subscriptions',
  'Delivery revenue',
  'Other operating revenue',
]
export const costs = [
  'Materials',
  'Supplies',
  'Business travel',
  'Fuel',
  'Shipping',
  'Utilities',
  'Rent',
  'Insurance',
  'Maintenance',
  'Software',
  'Business services',
  'Advertising',
  'Communication',
  'Operating fees',
  'Taxes and government fees',
  'Professional services',
  'Equipment-related costs',
  'Training expenditures',
  'Other',
]
export const baseAccounts: Record<string, string> = {
  Operating: 'Operating cash',
  Growth: 'Growth reserve',
  Protected: 'Protected reserve',
  Revenue: 'Revenue',
  Expenses: 'Operating costs',
  'Growth spending': 'Growth costs',
  'Emergency spending': 'Emergency costs',
  Equipment: 'Asset',
  Capital: 'Owner equity',
  'Owner debt': 'Liability',
  Borrowing: 'Liability',
  Reimbursements: 'Liability',
  Opening: 'Opening equity',
  Adjustments: 'Cash variance',
  Commitments: 'Memo only',
  'Undistributed workers': 'Inactive designation',
  'Annual surplus': 'Inactive designation',
}
export const questions = [
  'Unclear purpose',
  'Incorrect amount',
  'Duplicate expense',
  'Missing evidence',
  'Possible personal expenditure',
  'Incorrect classification',
  'Reserve withdrawal',
  'Reimbursement discrepancy',
  'Other',
]
export const periods = ['Weekly', 'Every other week', 'Monthly', 'Quarterly', 'Annual', 'Custom days']
export const operations = {
  Receipt: 'Record receipt',
  Expected: 'Expected revenue',
  Invoiced: 'Invoiced revenue',
  Receive: 'Confirm receipt',
  Expense: 'Company expense',
  'Asset purchase': 'Asset purchase',
  Draft: 'Save expense draft',
  Claim: 'Submit expense',
  Submit: 'Submit draft',
  Clarify: 'Request clarification',
  Reply: 'Reply and resubmit',
  Approve: 'Approve expense',
  Reject: 'Reject expense',
  'Post claim': 'Post approved expense',
  Reimburse: 'Record reimbursement',
  Opening: 'Opening balance',
  Transfer: 'Transfer funds',
  Protect: 'Designate protection',
  Release: 'Release protection',
  Growth: 'Growth expenditure',
  Emergency: 'Emergency expenditure',
  Plan: 'Plan commitment',
  Authorize: 'Approve commitment',
  Settle: 'Record settlement',
  Cancel: 'Cancel remainder',
  'Startup capital': 'Startup capital',
  Investment: 'Permanent investment',
  'Owner loan': 'Owner loan',
  Borrow: 'External borrowing or overdraft',
  Repay: 'Principal repayment',
  Convert: 'Convert debt to capital',
  'Owner expense': 'Owner-funded expense',
  'Owner growth': 'Owner-funded growth',
  'Customer refund': 'Customer refund',
  'Supplier refund': 'Supplier refund or credit',
  Reverse: 'Reverse posting',
  'Increase cash': 'Increase cash',
  'Decrease cash': 'Decrease cash',
  'Recurring revenue': 'Recurring revenue',
  'Recurring expense': 'Recurring expense',
  Pay: 'Confirm expense',
  Skip: 'Skip occurrence',
  Trip: 'Business travel',
  Question: 'Raise a concern',
  Respond: 'Review concern',
  Resolve: 'Resolve concern',
  Evidence: 'Attach private evidence',
  Redaction: 'Publish redacted copy',
  Withdraw: 'Restrict shared copy',
  Account: 'Add account',
  Category: 'Add category',
  Mileage: 'Illustrative mileage rate',
  Target: 'Protection target',
  Preview: 'Set preview reference',
} as const
export type Kind = keyof typeof operations
export const choices: Record<string, string[]> = {
  designation: ['Fund preliminary growth'],
  classification: ['Permanent investment', 'Owner loan', 'Interest-free owner loan'],
  terms: ['Repayable', 'Interest-free'],
  funding: ['Personal', 'Company'],
  purposeType: ['Operating', 'Growth', 'Emergency', 'Asset purchase'],
  group: ['Revenue', 'Expense'],
  pool: ['Operating cash', 'Growth reserve'],
  topic: questions,
  cadence: periods,
  response: [
    'Clarification',
    'Request documentation',
    'Confirm record',
    'Initiate correction',
    'Request independent review',
    'Provide evidence',
  ],
  method: ['Cash', 'Card', 'Transfer', 'Check', 'Other'],
  reminder: ['On due date', 'One week before', 'Off'],
}
const fields = {
  amount: z.string().regex(/^\d{1,15}(\.\d{1,2})?$/),
  category: z.string().trim().min(1).max(64),
  account: z.string().trim().min(1).max(64),
  destination: z.string().trim().min(1).max(64),
  proposal: z.uuid(),
  responsible: z.uuid(),
  travel: z.uuid(),
  due: z.iso.date(),
  end: z.iso.date(),
  interval: z.string().regex(/^[1-9]\d{0,2}$/),
  distance: z.string().regex(/^\d{1,7}(\.\d{1,2})?$/),
  startMeter: z.string().regex(/^\d{1,8}(\.\d{1,2})?$/),
  endMeter: z.string().regex(/^\d{1,8}(\.\d{1,2})?$/),
  owner: z.string().max(6),
  growth: z.string().max(6),
}
const note = z.string().trim().min(1).max(500)
const notes = [
  'purpose',
  'vendor',
  'source',
  'customer',
  'invoice',
  'project',
  'notes',
  'task',
  'shift',
  'evidence',
  'repayment',
  'origin',
  'destinationPlace',
  'transport',
  'attribution',
  'reference',
  'override',
  'name',
] as const
type Extra =
  | (typeof notes)[number]
  | 'classification'
  | 'designation'
  | 'terms'
  | 'funding'
  | 'purposeType'
  | 'group'
  | 'pool'
  | 'topic'
  | 'cadence'
  | 'response'
  | 'method'
  | 'reminder'
const strings = Object.fromEntries([...notes, ...Object.keys(choices)].map((k) => [k, note])) as Record<
  Extra,
  typeof note
>
export const command = z.strictObject({
  request: z.uuid(),
  kind: z.enum(Object.keys(operations) as [Kind, ...Kind[]]),
  day: z.iso.date().regex(/^[1-9]/),
  description: note,
  sourceId: z.uuid().optional(),
  version: z.int().nonnegative().optional(),
  fields: z.strictObject({ ...fields, ...strings }).partial(),
})
export type Command = z.infer<typeof command>
export type Detail = Command['fields'] & {
  occurrence?: string
  rateOwner?: string
  rateGrowth?: string
  prior?: string
  revised?: string
  zone?: string
  mileageRate?: string
  reviewer?: string
  engine?: string
  beneficiary?: string
  proposalVersion?: string
}
export type Entry = {
  id: string
  sequence: number
  actorId: string
  sourceId: string | null
  proposalId: string | null
  day: string
  at: string
  kind: Kind
  description: string
  category: string
  cents: string
  debit: string | null
  credit: string | null
  detail: Detail
  file?: { id: string; format: string } | null
  restricted?: boolean
}
export type Proposal = {
  id: string
  title: string
  initial: string
  revenue: string
  outcome: string
  number: number
}
export type Book = {
  rows: Entry[]
  today: string
  people: { id: string; name: string; role: string; active: boolean }[]
  proposals: Proposal[]
  openConcerns: number
  concernChanges?: Record<string, number>
  pendingChanges?: Record<string, number>
  limit: number
}
export const claimKinds = ['Draft', 'Claim']
export const seriesKinds = ['Recurring revenue', 'Recurring expense']
export const revenueKinds = ['Receipt', 'Expected', 'Invoiced', 'Recurring revenue']
export const loanKinds = ['Owner loan', 'Borrow', 'Owner expense', 'Owner growth']
export const fundingKinds = [
  'Startup capital',
  'Investment',
  'Owner loan',
  'Owner expense',
  'Owner growth',
]
export const reserves = ['Growth', 'Emergency', 'Protect', 'Release']
export const privileged = [
  'Opening',
  'Transfer',
  ...reserves,
  ...fundingKinds,
  'Asset purchase',
  'Borrow',
  'Repay',
  'Convert',
  'Reverse',
  'Increase cash',
  'Decrease cash',
  'Account',
  'Category',
  'Target',
  'Mileage',
  'Preview',
  'Redaction',
  'Withdraw',
]
export const ordinary = ['Draft', 'Claim', 'Submit', 'Reply', 'Question', 'Trip', 'Evidence', 'Respond']
export const cashTypes = ['Operating cash', 'Growth reserve', 'Protected reserve']
export const evidenceKinds = ['Evidence', 'Redaction', 'Withdraw']
export const privateKinds = ['Question', 'Respond', 'Resolve', 'Trip']
export function catalog(rows: Entry[]) {
  const accounts = { ...baseAccounts },
    revenue = [...sales],
    expense = [...costs]
  for (const e of rows) {
    if (e.kind === 'Account') accounts[e.detail.name!] = e.detail.pool!
    if (e.kind === 'Category') (e.detail.group === 'Revenue' ? revenue : expense).push(e.detail.name!)
  }
  return { accounts, revenue, expense }
}
export function delta(e: Entry, key: string) {
  return e.debit === key ? BigInt(e.cents) : e.credit === key ? -BigInt(e.cents) : 0n
}
export const net = (rows: Entry[], key: string) => sum(rows.map((e) => delta(e, key)))
export function nextDue(e: Entry, index: number) {
  const { due, cadence, interval, end } = e.detail
  const date = Temporal.PlainDate.from(due!)
  const day = date
    .add(
      cadence === 'Monthly'
        ? { months: index }
        : cadence === 'Quarterly'
          ? { months: 3 * index }
          : cadence === 'Annual'
            ? { years: index }
            : {
                days:
                  index *
                  (cadence === 'Weekly' ? 7 : cadence === 'Every other week' ? 14 : Number(interval)),
              },
    )
    .toString()
  return end && day > end ? '' : day
}
export function indexBook(rows: Entry[]) {
  const byId = new Map(rows.map((e) => [e.id, e])),
    links = new Map<string, Entry[]>()
  for (const e of rows)
    if (e.sourceId) {
      const a = links.get(e.sourceId) ?? []
      a.push(e)
      links.set(e.sourceId, a)
    }
  const children = (e: Entry) => links.get(e.id) ?? []
  const reversed = (e: Entry) => children(e).some((x) => x.kind === 'Reverse')
  function status(e: Entry) {
    const all = children(e),
      steps = all.filter((x) => !['Question', ...evidenceKinds].includes(x.kind))
    const last = steps.at(-1),
      paid = sum(
        steps
          .filter(
            (x) =>
              [
                'Pay',
                'Receive',
                'Settle',
                'Reimburse',
                'Repay',
                'Convert',
                'Customer refund',
                'Supplier refund',
              ].includes(x.kind) && !reversed(x),
          )
          .map((x) => BigInt(x.cents)),
      )
    const remaining = BigInt(e.cents) - paid
    let state = e.debit ? 'Posted' : (e.kind as string)
    let due = e.detail.due || ''
    if (reversed(e)) state = 'Reversed'
    else if (last?.kind === 'Cancel') state = 'Cancelled'
    else if (seriesKinds.includes(e.kind)) {
      due = nextDue(e, steps.length)
      state = due ? 'Expected' : 'Ended'
    } else if (e.kind === 'Plan')
      state = !steps.length
        ? 'Planned'
        : !remaining
          ? 'Settled'
          : paid
            ? 'Partially settled'
            : 'Approved'
    else if (e.kind === 'Expected' || e.kind === 'Invoiced') {
      const refunded = sum(
        steps
          .filter((x) => x.kind === 'Receive' && !reversed(x))
          .flatMap((x) =>
            children(x)
              .filter((r) => r.kind === 'Customer refund' && !reversed(r))
              .map((r) => BigInt(r.cents)),
          ),
      )
      state = refunded
        ? refunded === paid
          ? 'Refunded'
          : 'Partly refunded'
        : !remaining
          ? 'Received'
          : paid
            ? 'Partially received'
            : e.kind
    } else if (claimKinds.includes(e.kind)) {
      state =
        last?.kind === 'Post claim'
          ? reversed(last)
            ? 'Reversed'
            : 'Posted'
          : last?.kind === 'Approve'
            ? 'Approved'
            : last?.kind === 'Reject'
              ? 'Rejected'
              : last?.kind === 'Clarify'
                ? 'Needs clarification'
                : !last && e.kind === 'Draft'
                  ? 'Draft'
                  : 'Submitted'
    } else if (e.kind === 'Question') state = last?.kind === 'Resolve' ? 'Resolved' : 'Open'
    else if (e.kind === 'Reverse') state = 'Posted reversal'
    else if (e.credit === 'Reimbursements')
      state = !remaining ? 'Reimbursed' : paid ? 'Partly reimbursed' : 'Outstanding'
    else if (['Owner debt', 'Borrowing'].includes(e.credit || ''))
      state = !remaining ? 'Settled' : paid ? 'Partially settled' : 'Outstanding'
    else if (paid) state = remaining ? 'Partly refunded' : 'Refunded'
    return { state, due, paid, remaining, steps, version: steps.length }
  }
  return { byId, children, reversed, status }
}
export function preview(profit: bigint, rows: Entry[]) {
  const setting = rows.findLast((e) => e.kind === 'Preview')
  const rate = setting
    ? allocation.parse({
        owner: Number(setting.detail.rateOwner),
        growth: Number(setting.detail.rateGrowth),
      })
    : reference
  const distributable = positive(profit)
  return { rate, setting, engine: monthlyVersion, distributable, ...allocate(distributable, rate) }
}
export function decimal(v: bigint | string) {
  const n = BigInt(v),
    a = n < 0n ? -n : n
  return (n < 0n ? '-' : '') + a / 100n + '.' + String(a % 100n).padStart(2, '0')
}
export const money = (n: bigint | string) =>
  decimal(n).replace(
    /^(\-?)(\d+)/,
    (_, sign, digits) => sign + '$' + BigInt(digits).toLocaleString('en-US'),
  )
export const amount = (x?: string) => (x ? cents(x) : 0n)
