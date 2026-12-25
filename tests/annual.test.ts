import { describe, it, expect } from 'vitest'
import { annual, emptyYear, methods } from '../packages/shared/annual.js'
import { adopted, examplesAnnual } from '../packages/shared/financial-examples.js'
import {
  allocate,
  allocation,
  monthly,
  parseRate,
  reference,
  targetProfit,
  worker,
} from '../packages/shared/allocation.js'
import { blank, examples } from '../packages/shared/examples.js'

describe('Revised allocation', () => {
  for (const [a, g, w] of [
    [10, 20, 70],
    [15, 25, 60],
    [20, 20, 60],
    [25, 25, 50],
    [30, 20, 50],
    [40, 10, 50],
    [50, 0, 50],
    [0, 50, 50],
    [0, 0, 100],
    [12.5, 17.5, 70],
  ])
    it(a + ' / ' + g + ' / ' + w, () => {
      const r = allocation.parse({ owner: parseRate(String(a)), growth: parseRate(String(g)) })
      expect(worker(r)).toBe(w * 100)
      expect(allocate(10000n, r).workers).toBe(BigInt(w) * 100n)
    })
  for (const [owner, growth] of [
    [2600, 2500],
    [3500, 2000],
    [5000, 5000],
    [-1, 50],
    [10, -1],
    [1000.1, 0],
    [5000, 1],
  ])
    it('rejects ' + owner + ' and ' + growth, () =>
      expect(() => monthly(examples[0], { owner, growth })).toThrow(),
    )
  it('rejects malformed decimals, independent worker input and training weights', () => {
    for (const s of ['', '-1', '1.003', '1e2', '+2', '.5', ' 3', 'Infinity'])
      expect(Number.isNaN(parseRate(s))).toBe(true)
    expect(() => allocation.parse({ ...reference, workers: 9000 })).toThrow()
    const s = blank('2026-05')
    for (const trained of [true, false])
      expect(() =>
        monthly({ ...s, participants: [{ ...s.participants[0], ...{ trained } }] }, reference),
      ).toThrow()
    expect(() => monthly({ ...s, reserve: '1.000' }, reference)).toThrow()
  })
  it('gives the odd cent to workers even when a Hamilton tie would award it to ownership', () => {
    for (const r of [
      { owner: 2500, growth: 2500 },
      { owner: 5000, growth: 0 },
      { owner: 0, growth: 5000 },
    ]) {
      expect(allocate(1n, r)).toEqual({ workers: 1n, owner: 0n, reserve: 0n })
      for (let n = 1n; n < 100n; n++) expect(allocate(n, r).workers * 2n).toBeGreaterThanOrEqual(n)
    }
  })
  it('finds the first actual reconciled cent for each variable target', () => {
    for (const r of [
      reference,
      { owner: 3000, growth: 2000 },
      { owner: 0, growth: 0 },
      { owner: 1250, growth: 1750 },
    ])
      for (let target = 1n; target < 120n; target++) {
        let n = 0n
        while (allocate(n, r).workers < target) n++
        expect(targetProfit(target, r)).toBe(n)
      }
  })
  it('preserves idle labor funds and losses without negative distributions', () => {
    const s = blank('2026-05')
    expect(monthly(s, reference)).toMatchObject({ owner: '0', pool: '0', reserve: '0' })
    s.revenue.push({ id: 'r', description: '', amount: '100' })
    expect(monthly(s, reference)).toMatchObject({
      undistributed: '7000',
      owner: '1000',
      reserve: '2000',
    })
    s.expenses.push({ id: 'e', description: '', amount: '115', category: 'Other' })
    expect(monthly(s, reference)).toMatchObject({
      profit: '-1500',
      shortfall: '1500',
      paid: '0',
      closing: '0',
    })
  })
})
describe('Annual sources and uses', () => {
  it('reconciles the adopted twelve month example to every dollar and hour', () => {
    const r = annual(adopted())
    expect(r).toMatchObject({
      profit: '60000000',
      distributable: '60000000',
      owner: '6000000',
      reserve: '12000000',
      monthly: '42000000',
      growth: '3000000',
      remaining: '9000000',
      protectedClosing: '3000000',
      eligible: '6000000',
      surplus: '6000000',
      minutes: 480000,
      closing: '0',
    })
    expect(r.statements.map((p) => p.minutes / 60)).toEqual([1200, 2000, 1800, 1600, 1400])
    expect(r.statements.map((p) => p.surplus)).toEqual([
      '900000',
      '1500000',
      '1350000',
      '1200000',
      '1050000',
    ])
    expect(r.statements[0]).toMatchObject({ ownership: '6000000', hourly: '5250', withSurplus: '6000' })
    expect(r.effective).toMatchObject({
      ownership: '1000',
      labor: '8000',
      reinvestment: '500',
      retained: '500',
    })
  })
  for (const [i, desired] of [30000, 22500, 35000, 70000, 30000, 0].entries())
    it(methods[i], () => {
      const s = adopted()
      s.retention = {
        method: methods[i],
        balance: '30000',
        percent: 2500,
        months: 2,
        assumption: 'Forecast',
      }
      expect(annual(s).target).toBe(String(desired * 100))
    })
  it('counts zero months, scales coverage before rounding and rejects incomplete years', () => {
    const s = adopted()
    s.months[0].sales = '25000'
    s.retention.method = 'Months of coverage'
    for (const k of [1, 2, 3, 6, 7]) {
      s.retention.months = k
      expect(annual(s)).toMatchObject({
        zeroMonths: [1],
        target: String((38500000n * BigInt(k) + 6n) / 12n),
      })
    }
    s.months.pop()
    expect(() => annual(s)).toThrow()
  })
  it('uses only the gap above protected funds, never releases implicitly', () => {
    const s = adopted()
    s.protected = '20000'
    expect(annual(s)).toMatchObject({ needed: '1000000', extra: '1000000', eligible: '8000000' })
    s.retention.method = 'No additional retention'
    expect(annual(s).protectedClosing).toBe('2000000')
    s.release = '20001'
    s.releaseReason = 'test'
    expect(() => annual(s)).toThrow()
    s.release = '10000'
    expect(annual(s)).toMatchObject({
      protectedClosing: '1000000',
      surplus: '10000000',
      priorSurplus: '0',
    })
  })
  it('attributes current labor separately from opening funds and keeps idle surplus', () => {
    const s = emptyYear(2026)
    s.opening = '100'
    s.protected = '50'
    expect(annual(s)).toMatchObject({
      surplus: '0',
      eligible: '10000',
      pending: '10000',
      closing: '10000',
    })
    s.months[11].time[0].minutes = 60
    expect(annual(s)).toMatchObject({
      surplus: '10000',
      owner: '0',
      priorSurplus: '10000',
      effective: { labor: null },
    })
  })
  it('retains departed time and December work even in losses, independent of monthly earnings', () => {
    const s = adopted()
    for (const m of s.months) for (const p of m.time) p.minutes = 0
    s.months[0].sales = '0'
    s.months[0].time[1].minutes = 61
    s.months[11].time[2].minutes = 61
    const r = annual(s)
    expect(r.statements.slice(1, 3).map((p) => p.surplus)).toEqual(['2500000', '2500000'])
    expect(r.statements[0]).toMatchObject({
      surplus: '0',
      monthly: '0',
      ownership: '5500000',
      hourly: null,
    })
    expect(r.loss).toBe('2500000')
    expect(r.distributable).toBe('55000000')
    expect(r.profit).toBe('52500000')
  })
  it('handles a sole working owner, changing rates and zero-hour months', () => {
    const s = emptyYear(2026)
    s.months[0].sales = '100'
    s.months[1].sales = '100'
    s.months[1].time[0].minutes = 10
    s.months[1].rate = { owner: 0, growth: 0 }
    const a = annual(s)
    expect(a.statements[0]).toMatchObject({ monthly: '10000', ownership: '1000', surplus: '2000' })
    expect(a.undistributed).toBe('7000')
  })
  it('protects existing commitments through payment and shows unfunded spending', () => {
    const s = emptyYear(2026)
    s.opening = '100'
    s.protected = '70'
    Object.assign(s.months[0], { commit: '80', growth: '30', emergency: '40' })
    s.months[1].settle = '50'
    expect(annual(s)).toMatchObject({
      settled: '5000',
      due: '3000',
      held: '3000',
      closing: '3000',
      unfunded: '5000',
      protectedClosing: '7000',
      surplus: '0',
    })
    s.months[2].settle = '50'
    expect(() => annual(s)).toThrow()
  })
  it('never fabricates a balance for unfunded commitments, protection or operating losses', () => {
    const s = emptyYear(2026)
    s.cash = '5000'
    s.opening = '10'
    s.protected = '40'
    Object.assign(s.months[0], { commit: '30', settle: '30', costs: '80' })
    s.retention.method = 'Fixed balance'
    s.retention.balance = '70'
    expect(annual(s)).toMatchObject({
      commitmentGap: '2000',
      protectionGap: '3000',
      protectedClosing: '4000',
      settled: '1000',
      shortfall: '13000',
      eligible: '0',
    })
  })
  it('uses stable fractional-cent ties and rejects missing or duplicate identities', () => {
    const s = adopted()
    for (const m of s.months) {
      m.sales = m.costs
      m.growth = '0'
      m.time.forEach((t) => (t.minutes = 1))
    }
    s.retention.balance = '0'
    s.opening = '0.03'
    expect(annual(s).statements.map((p) => p.surplus)).toEqual(['1', '1', '1', '0', '0'])
    s.months[0].time[0].id = 'p02'
    expect(() => annual(s)).toThrow()
  })
  it('runs every demonstration through both validation and calculation', () => {
    for (const s of examplesAnnual()) expect(annual(s).months).toHaveLength(12)
  })
})
