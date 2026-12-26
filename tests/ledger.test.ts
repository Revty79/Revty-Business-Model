import { describe, it, expect } from 'vitest'
import { statement, validBalances } from '../packages/shared/statement.js'
import {
  decimal,
  net,
  indexBook,
  type Entry,
  type Book,
  type Kind,
  type Command,
} from '../packages/shared/ledger.js'
import { prepare } from '../apps/api/src/ledger/post.js'
const day = '2026-12-25',
  purpose = 'Studio',
  account = 'Operating'
const receipt = { account, category: 'Product sales', method: 'Cash', source: 'Counter' }
const cost = { account, category: 'Materials', purpose, evidence: 'Receipt' }
const people = ['OWNER', 'MANAGER', 'PARTNER'].map((role, i) => ({
  name: role,
  id: String(i),
  role,
  active: true,
}))
function journal() {
  const book: Book = {
    rows: [],
    people: structuredClone(people),
    proposals: [],
    openConcerns: 0,
    today: day,
    limit: 1000,
  }
  let i = 0
  function post(
    kind: Kind,
    dollars: string,
    fields: Command['fields'] = {},
    source?: Entry,
    id = '0',
    date = day,
    request = String(++i),
  ) {
    const x: Command = {
      kind,
      description: kind,
      fields: { ...fields, ...(dollars ? { amount: dollars } : {}) },
      day: date,
      request,
      ...(source ? { sourceId: source.id, version: indexBook(book.rows).status(source).version } : {}),
    }
    const entries = prepare(book, id, x)
    book.rows.push(...entries)
    return entries.at(-1)!
  }
  return { book, post, read: () => statement(book.rows, day, day) }
}
describe('Operational examples', () => {
  it('A. keeps opening cash and preview separate from current activity', () => {
    const { post, read, book } = journal()
    post('Opening', '10000', { account, purpose }, undefined, '0', '2026-12-01')
    post('Receipt', '50000', receipt)
    post('Expense', '20000', cost)
    expect(read()).toMatchObject({
      profit: 3000000n,
      allocation: { owner: 300000n, reserve: 600000n, workers: 2100000n },
      op: { opening: 1000000n, closing: 4000000n },
      warnings: [],
      failures: [],
    })
    expect(book.rows).toHaveLength(3)
  })
  it('B. excludes owner funding', () => {
    const { post, read } = journal()
    post('Investment', '15000', { account, purpose })
    post('Receipt', '10000', receipt)
    post('Expense', '8000', cost)
    expect(read()).toMatchObject({ profit: 200000n, funding: 1500000n })
  })
  it('C. internal transfers cancel', () => {
    const { post, read } = journal()
    post('Receipt', '5000', receipt)
    post('Transfer', '5000', { account, purpose, destination: 'Growth' })
    expect(read()).toMatchObject({
      profit: 500000n,
      reserve: 500000n,
      op: { closing: 0n },
      consolidated: { closing: 500000n, transfers: 0n },
    })
  })
  it('D. reimburses the approved cost only once, including after correction', () => {
    const { post, read } = journal()
    post('Investment', '500', { account, purpose })
    const claim = post(
      'Claim',
      '250',
      { category: 'Materials', purpose, funding: 'Personal' },
      undefined,
      '2',
    )
    const obligation = post('Approve', '', {}, claim, '1')
    expect(read().outstanding).toBe(25000n)
    const first = post('Reimburse', '50', { account }, obligation)
    post('Reimburse', '200', { account }, obligation)
    expect(read()).toMatchObject({ outstanding: 0n, expenses: 25000n })
    expect(() => post('Reimburse', '1', { account }, obligation)).toThrow()
    post('Reverse', '', {}, first)
    expect(read()).toMatchObject({ outstanding: 5000n, expenses: 25000n, failures: [] })
  })
  it('E. releases only settled commitments and reopens reversed payments', () => {
    const { post, read } = journal()
    post('Receipt', '6000', receipt)
    const plan = post('Plan', '6000', {
      account,
      purpose,
      due: day,
      responsible: '1',
      purposeType: 'Operating',
      category: 'Materials',
    })
    expect(read().committed).toBe(0n)
    post('Authorize', '', {}, plan)
    const paid = post('Settle', '2000', {}, plan)
    expect(read()).toMatchObject({ committed: 400000n, expenses: 200000n, available: 0n })
    post('Reverse', '', {}, paid)
    expect(read()).toMatchObject({ committed: 600000n, expenses: 0n })
  })
  it('F. keeps designated resources inside consolidated cash', () => {
    const { post, read } = journal()
    const account = 'Growth'
    post('Opening', '50000', { account, purpose })
    post('Protect', '20000', { account, purpose })
    const p = post(
      'Plan',
      '10000',
      { account, purpose, purposeType: 'Growth', due: day, responsible: '1' },
      undefined,
      '1',
    )
    expect(() => post('Authorize', '', {}, p, '1')).toThrow()
    post('Authorize', '', {}, p)
    expect(read()).toMatchObject({
      availableGrowth: 2000000n,
      protectedBalance: 2000000n,
      consolidated: { closing: 5000000n },
    })
    expect(() => post('Emergency', '30001', { account, purpose })).toThrow()
    post('Release', '500', { account, purpose })
    post('Emergency', '500', { account, purpose })
    post('Growth', '1000', { account, purpose })
    expect(read()).toMatchObject({ profit: 0n, protectedBalance: 1950000n, availableGrowth: 1900000n })
  })
  it('G. applies the existing configurable engine only to aggregate pools', () => {
    const { post, read } = journal()
    post('Receipt', '100000', receipt)
    post('Expense', '40000', cost)
    post('Preview', '', { owner: '25', growth: '25' })
    expect(read().allocation).toMatchObject({ owner: 1500000n, reserve: 1500000n, workers: 3000000n })
    expect(read().allocation).not.toHaveProperty('participants')
    expect(() => post('Preview', '', { owner: '25.01', growth: '25' })).toThrow()
  })
  it('distinguishes loss with cash from shortage without payment', () => {
    for (const rich of [true, false]) {
      const { post, read } = journal()
      post('Opening', rich ? '20000' : '1000', { account, purpose })
      post('Receipt', '8000', receipt)
      if (rich) {
        post('Expense', '12000', cost)
        expect(read()).toMatchObject({ profit: -400000n, gap: 0n, op: { closing: 1600000n } })
      } else {
        expect(() => post('Expense', '12000', cost)).toThrow()
        const plan = post('Plan', '12000', {
          account,
          purpose,
          due: day,
          responsible: '1',
          purposeType: 'Operating',
          category: 'Rent',
        })
        post('Authorize', '', {}, plan)
        expect(read()).toMatchObject({ gap: 300000n, expenses: 0n, op: { closing: 900000n } })
      }
    }
  })
  it('preserves debt, capital conversion, owner costs and repayments', () => {
    const { post, read } = journal()
    const loan = post('Owner loan', '100', {
      account,
      purpose,
      terms: 'Interest-free',
      repayment: 'Next month',
    })
    post('Repay', '50', { account }, loan)
    post('Convert', '50', { purpose }, loan)
    expect(() => post('Repay', '1', { account }, loan)).toThrow()
    post('Owner expense', '5', { classification: 'Permanent investment', category: 'Supplies', purpose })
    post('Owner growth', '7', { classification: 'Owner loan', repayment: 'Next month', purpose })
    expect(read()).toMatchObject({
      profit: -500n,
      funding: 11200n,
      op: { closing: 5000n },
      failures: [],
    })
  })
  it('requires independent review or a justified sole owner, including reimbursement', () => {
    const { post, book } = journal()
    const c = post('Claim', '5', { funding: 'Personal', category: 'Supplies', purpose })
    expect(() => post('Approve', '', { override: 'No reviewer' }, c)).toThrow()
    book.people[1].active = false
    expect(() => post('Approve', '', {}, c)).toThrow()
    const p = post('Approve', '', { override: 'No reviewer' }, c)
    expect(() => post('Reimburse', '5', { account }, p)).toThrow()
    book.people[1].active = true
    post('Receipt', '10', receipt)
    post('Reimburse', '5', { account }, p, '1')
  })
  it('confirms only one occurrence per step and preserves month ends', () => {
    const { post, book, read } = journal()
    const data = { ...receipt, due: '2026-01-31', cadence: 'Monthly', reminder: 'Off' }
    const r = post('Recurring revenue', '100', data)
    expect(() => post('Recurring revenue', '100', data)).toThrow()
    expect(read().sales).toBe(0n)
    post('Receive', '110', {}, r)
    expect(indexBook(book.rows).status(r).due).toBe('2026-02-28')
    post('Skip', '', {}, r)
    expect(indexBook(book.rows).status(r).due).toBe('2026-03-31')
    expect(read().sales).toBe(11000n)
  })
  it('checks intermediate balances and linked dates', () => {
    const { post } = journal()
    post('Receipt', '100', receipt)
    expect(() => post('Expense', '10', cost, undefined, '0', '2026-12-01')).toThrow()
  })
})
it('10,000 deterministic balanced ledger sequences', () => {
  let seed = 0x07261225
  function rand() {
    seed ^= seed << 13
    seed ^= seed >>> 17
    seed ^= seed << 5
    return BigInt(seed >>> 0) + 1n
  }
  for (let i = 0; i < 10000; i++) {
    const { book, post } = journal(),
      a = rand(),
      b = rand(),
      n = rand(),
      m = rand(),
      refund = 1n + (rand() % b)
    post('Opening', decimal(a + b + n), { account, purpose })
    const rev = post('Receipt', decimal(b), receipt)
    const transfer = post('Transfer', decimal(n), { account, purpose, destination: 'Growth' })
    const expense = post('Expense', decimal(a), cost)
    post('Customer refund', decimal(refund), {}, rev)
    post('Reverse', '', {}, expense)
    post('Reverse', '', {}, transfer)
    let duplicate = false
    try {
      post('Receipt', decimal(m), receipt, undefined, '0', day, rev.id)
    } catch {
      duplicate = true
    }
    const r = book.rows
    if (
      !duplicate ||
      !validBalances(r) ||
      r.length !== 7 ||
      r.some((e) => !e.debit || !e.credit || e.debit === e.credit) ||
      net(r, 'Operating') !== a + b + n + b - refund ||
      net(r, 'Growth') !== 0n ||
      net(r, 'Expenses') !== 0n ||
      -net(r, 'Revenue') !== b - refund ||
      !indexBook(r).reversed(expense) ||
      expense.cents !== String(a)
    )
      throw Error('0x07261225 case ' + i)
  }
}, 60000)

it('links corrected classifications to the reversal and keeps the original immutable', () => {
  const { book, post, read } = journal()
  post('Receipt', '40', receipt)
  const original = post('Expense', '20', cost)
  const reversal = post('Reverse', '', {}, original)
  const replacement = post('Asset purchase', '20', { purpose, account }, reversal)
  expect(replacement.sourceId).toBe(reversal.id)
  expect(reversal.sourceId).toBe(original.id)
  expect(original.debit).toBe('Expenses')
  expect(net(book.rows, 'Equipment')).toBe(2000n)
  expect(read()).toMatchObject({ expenses: 0n, profit: 4000n, op: { closing: 2000n }, failures: [] })
  expect(() => post('Expense', '20', cost, reversal)).toThrow()
})
it('supports custom accounts, category history and protected changes without borrowing from a designation', () => {
  const { post, read } = journal()
  post('Account', '', { name: 'Drawer', pool: 'Operating cash' })
  post('Category', '', { name: 'Binding', group: 'Expense' })
  post('Opening', '100', { account: 'Drawer', purpose })
  post('Expense', '40', { ...cost, category: 'Binding', account: 'Drawer' })
  post('Transfer', '60', { account: 'Drawer', purpose, destination: 'Growth' })
  post('Protect', '60', { account: 'Growth', purpose })
  expect(() =>
    post('Transfer', '1', { account: 'Protected', purpose, destination: 'Operating' }),
  ).toThrow()
  expect(() => post('Expense', '1', { ...cost, account: 'Growth' })).toThrow()
  expect(read()).toMatchObject({ protectedBalance: 6000n, profit: -4000n, available: 0n, failures: [] })
})
it('does not count multiple recurring purchases against a single occurrence limit', () => {
  const { post, read } = journal()
  post('Receipt', '30', receipt)
  const series = post('Recurring expense', '10', {
    ...cost,
    cadence: 'Weekly',
    due: '2026-12-01',
    reminder: 'Off',
  })
  post('Pay', '11', {}, series)
  post('Pay', '10', {}, series)
  expect(read()).toMatchObject({ expenses: 2100n, failures: [] })
})
it('rejects a self-approved management claim, permits rejection and leaves related records untouched', () => {
  const { post, read } = journal()
  const claim = post('Claim', '22', { funding: 'Personal', purpose, category: 'Fuel' }, undefined, '1')
  expect(() => post('Approve', '', {}, claim, '1')).toThrow()
  post('Reject', '', {}, claim)
  expect(read()).toMatchObject({ pending: [], outstanding: 0n, profit: 0n })
})
it('reserves an explicit liability for overdraft principal', () => {
  const { post, read, book } = journal()
  const debt = post('Borrow', '500', { account, purpose, repayment: 'Principal due next month' })
  post('Expense', '350', cost)
  post('Repay', '125', { account }, debt)
  expect(net(book.rows, 'Borrowing')).toBe(-37500n)
  expect(read()).toMatchObject({ profit: -35000n, op: { closing: 2500n }, failures: [] })
})

it('7A · isolates the distribution funding gap and credits explicitly funded growth once', () => {
  const { book, post, read } = journal()
  post('Receipt', '5000', receipt)
  post('Expense', '100', cost)
  post('Asset purchase', '1200', { account, purpose, evidence: 'Proof' })
  expect(net(book.rows, 'Equipment')).toBe(120000n)
  expect(read()).toMatchObject({
    profit: 490000n,
    op: { closing: 370000n },
    distributionGap: 120000n,
    gap: 0n,
  })
  const transfer = post('Transfer', '500', {
    account,
    purpose,
    destination: 'Growth',
    designation: 'Fund preliminary growth',
  })
  expect(read()).toMatchObject({ funded: 50000n, spendable: 320000n, distributionGap: 120000n })
  post('Reverse', '', {}, transfer)
  post('Borrow', '300', { account, purpose, repayment: 'At maturity' })
  post('Transfer', '100', { account, purpose, destination: 'Growth' })
  post('Protect', '100', { account: 'Growth', purpose })
  expect(read()).toMatchObject({
    funded: 0n,
    debt: 30000n,
    distributionGap: 130000n,
    spendable: 360000n,
  })
})
