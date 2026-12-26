import { randomUUID } from 'node:crypto'
import { Problem } from '../security.js'
import { monthlyVersion, allocation, parseRate } from '../../../../packages/shared/allocation.js'
import {
  amount,
  baseAccounts,
  catalog,
  evidenceKinds,
  indexBook,
  net,
  revenueKinds,
  seriesKinds,
  type Entry,
  type Command,
  type Book,
  type Detail,
  type Kind,
} from '../../../../packages/shared/ledger.js'
import {
  allowedRole,
  actions,
  inputs,
  needed,
  validChoice,
  fieldLabel,
} from '../../../../packages/shared/ledger-fields.js'
import { validBalances } from '../../../../packages/shared/statement.js'

function check(ok: unknown, message = 'The source changed. Refresh before trying again.'): asserts ok {
  if (!ok) throw new Problem(409, message)
}
function allow(ok: unknown): asserts ok {
  if (!ok) throw new Problem(403, 'This financial action is unavailable.')
}
const linked: Kind[] = [
  'Receive',
  'Pay',
  'Skip',
  'Settle',
  'Authorize',
  'Cancel',
  'Clarify',
  'Reject',
  'Reply',
  'Submit',
  'Approve',
  'Reimburse',
  'Repay',
  'Convert',
  'Reverse',
  'Customer refund',
  'Supplier refund',
  'Question',
  'Resolve',
  'Respond',
  'Evidence',
  'Redaction',
  'Withdraw',
  'Increase cash',
  'Decrease cash',
]
export function canReview(book: Book, id: string, q: Entry) {
  const byId = indexBook(book.rows).byId
  let item = byId.get(q.sourceId!)
  if (q.actorId === id) return false
  while (item) {
    if (item.actorId === id || item.detail.beneficiary === id) return false
    item = item.sourceId ? byId.get(item.sourceId) : undefined
  }
  return true
}
export function prepare(book: Book, id: string, x: Command, hasFile = false) {
  const { rows, today } = book,
    me = book.people.find((p) => p.id === id && p.active)
  const { kind: k, day, description, fields: f } = x
  allow(me && allowedRole(k, me.role) && k !== 'Post claim')
  const owner = me.role === 'OWNER'
  const { byId, status, children, reversed } = indexBook(rows),
    source = x.sourceId ? byId.get(x.sourceId) : undefined
  const { accounts, revenue, expense } = catalog(rows)
  check(day <= today, 'Use an actual business date. Set a due date for future expectations.')
  check(!rows.some((e) => e.id === x.request), 'This request was already recorded.')
  const actual = inputs(k)
  for (const [name, v] of Object.entries(f))
    check(
      actual.includes(name as keyof typeof f) && validChoice(name, v),
      'Unexpected field or selection.',
    )
  for (const field of actual)
    if (needed(k, field, f)) check(f[field], fieldLabel(k, field) + ' is required.')
  for (const text of [
    description,
    f.purpose,
    f.name,
    f.reference,
    f.override,
    f.attribution,
    f.source,
  ]) {
    if (text)
      check(
        !/(?:\d[ -]?){8,}|@|https?:|password|routing number/i.test(text),
        'Remove sensitive identifiers and links. Use an alias.',
      )
  }
  if (f.reference)
    check(
      /^[\p{L} ._-]{1,40}\d{0,4}$/u.test(f.reference),
      'Use a short alias with at most four trailing digits.',
    )
  if (f.name)
    check(
      f.name.length <= 64 &&
        /^[\p{L}\p{N}][\p{L}\p{N} .()&/-]*$/u.test(f.name) &&
        !(f.name in Object.prototype),
      'Use a short, distinct name.',
    )
  if (f.proposal)
    check(
      book.proposals.some((p) => p.id === f.proposal),
      'Select an approved proposal.',
    )
  if (f.responsible)
    check(
      book.people.some((p) => p.id === f.responsible && p.active),
      'Choose an active partner.',
    )
  if (f.category)
    check(
      (revenueKinds.includes(k) ? revenue : expense).includes(f.category),
      'Choose an existing category.',
    )
  if (f.proposal) allow(me.role !== 'PARTNER')
  if (f.override) allow(k === 'Approve' && source?.actorId === id && owner)
  if (f.due && seriesKinds.includes(k)) {
    check(!f.end || f.end >= f.due, 'End date precedes the first occurrence.')
    check(
      !rows.some(
        (e) =>
          e.kind === k &&
          e.detail.due === f.due &&
          e.detail.account === f.account &&
          e.description.toLowerCase() === description.toLowerCase() &&
          status(e).state !== 'Cancelled',
      ),
      'This recurring item already exists.',
    )
  }
  if (f.travel) {
    const trip = byId.get(f.travel)
    allow(trip?.kind === 'Trip' && trip.actorId === id && trip.day <= day)
    check(
      !rows.some(
        (e) => e.detail.travel === f.travel && !['Rejected', 'Reversed'].includes(status(e).state),
      ),
      'This trip already has a claim or purchase.',
    )
  }
  const operating = (a?: string) => !!a && accounts[a] === 'Operating cash'
  const growth = (a?: string) => !!a && accounts[a] === 'Growth reserve'
  const cash = (a?: string) => operating(a) || growth(a)
  const account = f.account!
  if (account)
    check(
      k === 'Opening' || k === 'Transfer'
        ? cash(account)
        : ['Protect', 'Release', 'Growth', 'Emergency'].includes(k) ||
            (k === 'Plan' && ['Growth', 'Emergency'].includes(f.purposeType!))
          ? growth(account)
          : operating(account),
      'Choose an eligible funding account.',
    )
  const replacement =
    source?.kind === 'Reverse' &&
    ['Expense', 'Receipt', 'Asset purchase', 'Growth', 'Emergency'].includes(k)
  if (replacement) {
    allow(owner)
    check(day === today, 'Record corrections on the current business date.')
  }
  if (linked.includes(k) || replacement) {
    allow(source && source.day <= day)
    if (!['Increase cash', 'Decrease cash'].includes(k))
      allow(actions(book, source, id, me.role).includes(k))
    else allow(source.debit)
    if (k !== 'Question' && !evidenceKinds.includes(k)) {
      check(x.version === status(source).version)
      check(!status(source).steps.some((e) => e.day > day), 'Choose a date on or after the last change.')
    }
    if (k === 'Question') allow(source.debit)
    if (k === 'Evidence' || k === 'Redaction')
      check(hasFile || f.evidence, 'Attach evidence or supply a private reference.')
    if (k === 'Redaction') check(hasFile, 'Attach a reviewed redacted image.')
    if (k === 'Withdraw') allow(source.kind === 'Redaction')
  } else check(!x.sourceId && x.version === undefined, 'Unexpected source.')
  if (
    [
      'Reverse',
      'Increase cash',
      'Decrease cash',
      'Supplier refund',
      'Customer refund',
      'Preview',
      'Mileage',
      'Target',
      'Resolve',
      'Respond',
      'Question',
      'Withdraw',
      'Redaction',
    ].includes(k)
  )
    check(day === today, 'Record this change on the current business date.')
  const parent = source!,
    s = source ? status(source) : undefined
  const detail: Detail = { ...f }
  if (f.proposal)
    detail.proposalVersion = String(book.proposals.find((p) => p.id === f.proposal)!.number)
  else if (source && !replacement) detail.proposalVersion = source.detail.proposalVersion
  let value = amount(f.amount),
    category = f.category ?? (replacement ? k : (source?.category ?? k))
  if (actual.includes('amount') && !['Target', 'Mileage'].includes(k))
    check(value > 0n, 'Enter a positive amount.')
  const result: Entry[] = []
  function add(
    debit: string | null = null,
    credit: string | null = null,
    kind: Kind = k,
    extra: Detail = detail,
  ) {
    const n = result.length
    result.push({
      id: n ? randomUUID() : x.request,
      sequence: (rows.at(-1)?.sequence ?? 0) + n + 1,
      actorId: id,
      sourceId: x.sourceId ?? null,
      proposalId: f.proposal ?? (replacement ? null : (source?.proposalId ?? null)),
      day,
      at: new Date().toISOString(),
      kind,
      description,
      category,
      cents: String(value),
      debit,
      credit,
      detail: extra,
    })
  }
  function limited() {
    check(value <= s!.remaining, 'Amount exceeds the outstanding balance.')
  }
  switch (k) {
    case 'Receipt':
      add(account, 'Revenue')
      break
    case 'Expense':
      add('Expenses', account)
      break
    case 'Asset purchase':
      add('Equipment', account)
      break
    case 'Draft':
    case 'Claim':
      check(f.funding === 'Company' || !account, 'A personal purchase creates a liability on approval.')
      add()
      break
    case 'Approve':
    case 'Reject':
    case 'Clarify': {
      if (parent.actorId === id) {
        allow(owner && !book.people.some((p) => p.role === 'MANAGER' && p.active))
        check(
          f.override && k === 'Approve',
          'Independent review required unless an owner documents the sole-reviewer exception.',
        )
      }
      value = BigInt(parent.cents)
      add()
      if (k === 'Approve')
        add(
          'Expenses',
          parent.detail.funding === 'Personal' ? 'Reimbursements' : parent.detail.account!,
          'Post claim',
          { reviewer: id, beneficiary: parent.actorId, purpose: parent.detail.purpose },
        )
      break
    }
    case 'Reimburse':
      allow(parent.credit === 'Reimbursements' && parent.detail.beneficiary !== id)
      limited()
      add('Reimbursements', account)
      break
    case 'Startup capital':
    case 'Investment':
      add(account, 'Capital')
      break
    case 'Owner loan':
      add(account, 'Owner debt')
      break
    case 'Borrow':
      add(account, 'Borrowing')
      break
    case 'Owner expense':
    case 'Owner growth':
      add(
        k === 'Owner expense' ? 'Expenses' : 'Growth spending',
        f.classification === 'Permanent investment' ? 'Capital' : 'Owner debt',
      )
      break
    case 'Repay':
    case 'Convert':
      limited()
      add(parent.credit, k === 'Convert' ? 'Capital' : account)
      break
    case 'Opening':
      check(
        !rows.some(
          (e) =>
            (e.debit === account && e.kind === 'Opening' && !reversed(e)) ||
            (e.debit && e.day < day && [e.debit, e.credit].includes(account)),
        ),
        'Use one opening per account before activity.',
      )
      add(account, 'Opening')
      break
    case 'Growth':
    case 'Emergency':
      add(k + ' spending', account)
      break
    case 'Transfer':
      if (f.designation)
        check(
          owner && operating(account) && growth(f.destination),
          'Only the owner can designate operating cash moved to growth.',
        )
      check(
        cash(f.destination) && account !== f.destination,
        'Choose two different unrestricted accounts.',
      )
      add(f.destination, account)
      break
    case 'Protect':
      add('Protected', account)
      break
    case 'Release':
      add(account, 'Protected')
      break
    case 'Plan':
      if (f.purposeType === 'Asset purchase') allow(owner)
      add()
      break
    case 'Settle': {
      limited()
      const use = parent.detail.purposeType
      if (use !== 'Operating') allow(owner)
      add(
        use === 'Operating' ? 'Expenses' : use === 'Asset purchase' ? 'Equipment' : use + ' spending',
        parent.detail.account,
      )
      break
    }
    case 'Skip':
    case 'Receive':
    case 'Pay':
      if (seriesKinds.includes(parent.kind)) detail.occurrence = s!.due
      else limited()
      if (k === 'Skip') add()
      else if (k === 'Receive') add(parent.detail.account, 'Revenue')
      else add('Expenses', parent.detail.account)
      break
    case 'Customer refund':
    case 'Supplier refund':
      limited()
      add(parent.credit, parent.debit)
      break
    case 'Reverse':
      check(
        !children(parent).some(
          (e) => e.debit && !['Increase cash', 'Decrease cash'].includes(e.kind) && !reversed(e),
        ),
        'Reverse linked settlements first.',
      )
      value = BigInt(parent.cents)
      add(parent.credit, parent.debit)
      break
    case 'Increase cash':
      add(account, 'Adjustments')
      break
    case 'Decrease cash':
      add('Adjustments', account)
      break
    case 'Account':
    case 'Category': {
      const list = k === 'Account' ? Object.keys(accounts) : f.group === 'Revenue' ? revenue : expense
      check(!list.some((a) => a.toLowerCase() === f.name!.toLowerCase()), 'Choose a distinct name.')
      add()
      break
    }
    case 'Preview': {
      const rate = allocation.parse({ owner: parseRate(f.owner!), growth: parseRate(f.growth!) })
      detail.rateOwner = String(rate.owner)
      detail.rateGrowth = String(rate.growth)
      detail.engine = monthlyVersion
      add()
      break
    }
    case 'Trip':
      check(
        amount(f.distance) > 0n &&
          (!f.startMeter || !f.endMeter || amount(f.endMeter) >= amount(f.startMeter)),
        'Check distance and odometer readings.',
      )
      detail.mileageRate = rows.findLast((e) => e.kind === 'Mileage' && e.day <= day)?.cents
      add()
      break
    case 'Respond':
    case 'Resolve':
      if (k === 'Resolve' || parent.actorId !== id)
        allow(me.role !== 'PARTNER' && canReview(book, id, parent))
      else allow(f.response === 'Provide evidence')
      add()
      break
    default:
      add()
  }
  for (const e of result) {
    if (e.debit === 'Protected' || e.credit === 'Protected') {
      check(
        !rows.some((a) => (a.debit === 'Protected' || a.credit === 'Protected') && a.day > day),
        'Protection already changed after this date. Record a current correction.',
      )
      allow(owner)
      const prior = net(rows, 'Protected')
      e.detail.prior = String(prior)
      e.detail.revised = String(prior + (e.debit === 'Protected' ? value : -value))
    }
    if (e.debit) {
      check(
        e.credit && e.debit !== e.credit && accounts[e.debit] && accounts[e.credit] && value > 0n,
        'Invalid journal accounts.',
      )
      if (
        [e.debit, e.credit].some(
          (key) =>
            ['Growth reserve', 'Protected reserve'].includes(accounts[key]) ||
            baseAccounts[key] === 'Owner equity',
        )
      )
        allow(owner)
    }
  }
  check(
    validBalances([...rows, ...result]),
    'Insufficient funds or unsupported liability. Record an obligation or explicit funding instead.',
  )
  return result
}
