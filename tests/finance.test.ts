import { describe, it, expect } from 'vitest'
import { calculate, cents, engineVersion, shares, type Scenario } from '../packages/shared/finance.js'
import { blank, examples } from '../packages/shared/examples.js'

function scenario(change: Partial<Scenario> = {}): Scenario {
  return { ...structuredClone(examples[0]), ...change }
}
const month = (amount: string) =>
  scenario({ revenue: [{ id: 'r', description: 'Sales', amount }], expenses: [] })
describe('Exact monthly compensation', () => {
  it('locks the versioned shares', () => {
    expect(Object.isFrozen(shares)).toBe(true)
    expect(shares).toEqual({ owner: 10, reserve: 20, workers: 70 })
    expect(() => calculate({ ...scenario(), shares: { owner: 100 } } as Scenario)).toThrow()
  })
  it('matches the complete profitable example', () => {
    const r = calculate(scenario())
    expect(r).toMatchObject({
      version: engineVersion,
      revenue: '5000000',
      expenses: '2000000',
      profit: '3000000',
      margin: '6000',
      owner: '300000',
      reserve: '600000',
      pool: '2100000',
      minutes: 30000,
      laborRate: '4200',
      workerCount: 4,
      paid: '2400000',
    })
    expect(r.participants.map((p) => p.labor)).toEqual(['672000', '504000', '504000', '420000'])
    expect(r.participants[0]).toMatchObject({
      ownership: '300000',
      combined: '972000',
      hourly: '4200',
      participation: '3200',
    })
  })
  it('keeps zero revenue ratios undefined and the loss visible', () => {
    expect(calculate(scenario({ revenue: [] }))).toMatchObject({
      profit: '-2000000',
      shortfall: '2000000',
      margin: null,
      expenseRatio: null,
      profitRate: '-4000',
      laborRate: '0',
    })
  })
  it('keeps zero expenses separate from the worker pool', () => {
    expect(calculate(month('120.35'))).toMatchObject({
      profit: '12035',
      expenses: '0',
      margin: '10000',
      expenseRatio: '0',
    })
  })
  it('does not withdraw reserves or charge losses to people', () => {
    const r = calculate({ ...examples[2], reserve: '10000', cash: '1' })
    expect(r).toMatchObject({
      profit: '-500000',
      shortfall: '500000',
      owner: '0',
      reserve: '0',
      pool: '0',
      closing: '1000000',
      margin: '-3333',
      expenseRatio: '13333',
    })
    expect(r.participants.every((p) => p.combined === '0')).toBe(true)
  })
  it('reconciles break-even without negative or invented pay', () => {
    expect(calculate(examples[1])).toMatchObject({
      status: 'Break-even',
      owner: '0',
      reserve: '0',
      pool: '0',
      profit: '0',
      margin: '0',
      breakEven: '2000000',
      laborRate: '0',
    })
  })
  it('retains a zero-time pool and still pays ownership', () => {
    const r = calculate({ ...examples[5], target: '15' })
    expect(r).toMatchObject({
      owner: '100000',
      reserve: '200000',
      pool: '700000',
      undistributed: '700000',
      distributed: '0',
      workerCount: 0,
      laborRate: null,
      targetRevenue: null,
    })
    expect(
      r.participants.every((p) => p.labor === '0' && p.participation === null && p.hourly === null),
    ).toBe(true)
  })
  it('keeps a single cent undistributed with zero time', () => {
    const r = calculate({ ...month('0.01'), participants: blank('2026-01').participants })
    expect(r.minutes).toBe(0)
    expect(r.undistributed).toBe('1')
  })
  it('gives a sole partner the whole pool and keeps the owner independent', () => {
    const r = calculate(examples[3])
    expect(r).toMatchObject({ owner: '200000', reserve: '400000', pool: '1400000', workerCount: 1 })
    expect(r.participants[0]).toMatchObject({
      labor: '0',
      combined: '200000',
      participation: '0',
      hourly: null,
    })
    expect(r.participants[1]).toMatchObject({ labor: '1400000', participation: '10000' })
  })
  it('a sole working owner receives labor plus ownership', () => {
    const s = month('100')
    s.participants = s.participants.slice(0, 1)
    expect(calculate(s).participants[0]).toMatchObject({
      labor: '7000',
      ownership: '1000',
      combined: '8000',
    })
  })
  it('the manager receives no premium over an equal-time partner', () => {
    const r = calculate(examples[0])
    expect(r.participants[1].labor).toBe(r.participants[2].labor)
  })
  it('applies no ceiling to equal hours in an extraordinary month', () => {
    const r = calculate(examples[4])
    expect(r).toMatchObject({ owner: '10000000', reserve: '20000000', pool: '70000000' })
    expect(r.participants.every((p) => p.labor === '17500000')).toBe(true)
    expect(r.participants[0].combined).toBe('27500000')
  })
  it('doubling time halves earnings per hour with unchanged individual amounts', () => {
    const a = calculate(examples[6]),
      b = calculate(examples[7])
    expect([a.minutes, b.minutes, a.laborRate, b.laborRate]).toEqual([30000, 60000, '4200', '2100'])
    expect(a.participants.map((p) => p.combined)).toEqual(b.participants.map((p) => p.combined))
  })
  it('uses exact minutes for fractional hours and one-minute participation', () => {
    const s = month('90')
    s.participants = s.participants.slice(0, 2)
    s.participants[0].minutes = 1
    s.participants[1].minutes = 89
    const r = calculate(s)
    expect(r.participants[0]).toMatchObject({ labor: '70', participation: '111', hourly: '4200' })
    expect(r.participants[1].labor).toBe('6230')
  })
  it('never uses displayed percentages to apportion pay', () => {
    const s = month('100000')
    s.participants = s.participants.slice(0, 2)
    s.participants[0].minutes = 1
    s.participants[1].minutes = 99999
    expect(calculate(s).participants[0]).toMatchObject({ participation: '0', labor: '70' })
  })
  it('assigns a top-level tie by stable allocation ID', () => {
    expect(calculate(month('0.05'))).toMatchObject({ owner: '1', reserve: '1', pool: '3' })
  })
  it('resolves tied worker remainders by stable ID, independent of order', () => {
    const s = month('0.01')
    s.participants = [
      { id: 'z', role: 'OWNER', minutes: 1, name: 'A' },
      { id: 'a', role: 'PARTNER', minutes: 1, name: 'Z' },
    ]
    const r = calculate(s)
    expect(r.participants.map((p) => p.labor)).toEqual(['1', '0'])
    s.participants.reverse()
    expect(calculate(s)).toEqual(r)
  })
  it('sums multiple line items, shows expense percentages and preserves cents', () => {
    const s = month('0.10')
    s.revenue.push({ id: 'q', amount: '0.20', description: '' })
    s.expenses = [
      { id: 'a', category: 'Rent', description: '', amount: '0.01' },
      { id: 'b', category: 'Fuel', description: '', amount: '0.02' },
    ]
    s.reserve = '1.11'
    const r = calculate(s)
    expect(r).toMatchObject({
      revenue: '30',
      expenses: '3',
      profit: '27',
      expenseRatio: '1000',
      closing: '116',
    })
    expect(r.expenseShares.map((e) => e.percent)).toEqual(['3333', '6667'])
    s.revenue.reverse()
    s.expenses.reverse()
    expect(calculate(s)).toEqual(r)
  })
  it('keeps cents above the safe integer limit', () => {
    const r = calculate(month('999999999999999999999999999999.99'))
    expect(r.revenue).toBe('99999999999999999999999999999999')
    expect(BigInt(r.reserve) + BigInt(r.paid)).toBe(BigInt(r.revenue))
  })
  it('adds no target guarantee or adjustments to pay', () => {
    const r = calculate(scenario({ target: '42' }))
    expect(r.targetRevenue).toBe('5000000')
    expect(calculate(scenario({ target: '100' }))).toEqual({ ...r, targetRevenue: '9142857' })
    expect(calculate(scenario({ target: '0' })).targetRevenue).toBe('2000000')
  })
  it('finds the first cent meeting the exact target, including cent rounding', () => {
    const s = month('0')
    s.participants = [{ id: 'a', name: 'A', role: 'OWNER', minutes: 1 }]
    for (let rate = 1; rate <= 240; rate++) {
      s.target = String(rate)
      const threshold = BigInt(calculate(s).targetRevenue!)
      for (const delta of [-1n, 0n]) {
        const v = threshold + delta
        s.revenue[0].amount = String(v / 100n) + '.' + String(v % 100n).padStart(2, '0')
        expect(BigInt(calculate(s).pool) * 60n >= BigInt(rate) * 100n).toBe(delta === 0n)
      }
    }
  })
  it('handles a blank scenario without divide-by-zero values', () => {
    expect(calculate(blank('2026-01'))).toMatchObject({
      margin: null,
      laborRate: null,
      expenseRatio: null,
      profit: '0',
      profitRate: null,
      workerCount: 0,
    })
  })
  it.each(['-1', '0.001', '23.999', 'NaN', 'Infinity', '1e6', '3,000', '', '10.', ' 12'])(
    'rejects malformed money %j',
    (amount) => {
      expect(() => calculate(month(amount))).toThrow()
      expect(() => cents(amount)).toThrow()
    },
  )
  it.each([-1, 0.1, NaN, Infinity, 60000000])('rejects invalid minutes %s', (minutes) => {
    const s = scenario()
    s.participants[0].minutes = minutes
    expect(() => calculate(s)).toThrow()
  })
  it('rejects a second owner, no owner and duplicate IDs', () => {
    const s = scenario()
    s.participants[1].role = 'OWNER'
    expect(() => calculate(s)).toThrow()
    s.participants = s.participants.slice(2)
    expect(() => calculate(s)).toThrow()
    s.participants[0].role = 'OWNER'
    s.participants[1].id = s.participants[0].id
    expect(() => calculate(s)).toThrow()
  })
  it('rejects negative reserve, cash, expenses and invalid target precision', () => {
    for (const fields of [
      { reserve: '-1' },
      { cash: '-1' },
      { target: '1.001' },
      { expenses: [{ ...examples[0].expenses[0], amount: '-1' }] },
    ])
      expect(() => calculate(scenario(fields))).toThrow()
  })
})
