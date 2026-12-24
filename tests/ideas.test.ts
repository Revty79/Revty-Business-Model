import { describe, it, expect } from 'vitest'
import { content, decimal, estimate, tally } from '../packages/shared/ideas.js'
import { availablePosition, type Gate } from '../packages/shared/learning.js'
describe('Voluntary participation', () => {
  const d = { initial: '5000', expense: '800', revenue: '2000', savings: '300', hours: '184' }
  it('uses integer cents for the equipment example without monetizing time', () => {
    const v = estimate(d)!
    expect(v).toEqual({ monthly: 150000n, annual: 1800000n, firstYear: 1300000n, payback: 333n })
    expect(decimal(v.payback!)).toBe('3.33')
    expect(estimate({ ...d, hours: '0' })).toEqual(v)
  })
  it('preserves losses and handles zero cash flow', () => {
    expect(estimate({ ...d, revenue: '0' })).toMatchObject({ monthly: -50000n, payback: null })
    expect(estimate({ ...d, revenue: '500' })).toMatchObject({ monthly: 0n, payback: null })
    expect(estimate({ ...d, initial: '0' })).toMatchObject({ payback: 0n })
  })
  it('leaves unknowns unknown and rejects fractional cents', () => {
    expect(estimate({ ...d, savings: '' })).toBeNull()
    expect(estimate({ ...d, initial: '' })).toMatchObject({ firstYear: null, payback: null })
    expect(content.safeParse({ ...d, revenue: '1.003' }).success).toBe(false)
  })
  it('uses exact sub-dollar rounding even beyond safe integer range', () => {
    expect(
      estimate({ ...d, initial: '0.01', expense: '0', savings: '0', revenue: '0.08' })?.payback,
    ).toBe(13n)
    expect(
      estimate({ ...d, expense: '0', savings: '0', revenue: '99999999999999999999.01' })?.monthly,
    ).toBe(9999999999999999999901n)
  })
  it('separates abstention, nonparticipation and ties', () => {
    expect(tally(['Support', 'Oppose', 'Abstain'], 8, [0, 0, 1, 1, 2])).toEqual({
      counts: [2, 2, 1],
      total: 5,
      absent: 3,
      eligible: 8,
    })
    expect(() => tally(['one', 'two'], 1, [0, 1])).toThrow()
    expect(() => tally(['one', 'two'], 1, [2])).toThrow()
  })
  it('excludes restricted task and shift positions from independent alternatives', () => {
    const base = { id: 't', shiftId: 's', people: [] },
      g = { open: true, allowed: true, mode: 'Independent' } as Gate
    expect(availablePosition({ t: [g], s: [{ ...g, mine: true }] }, base, 'me')).toBe(true)
    for (const bad of [
      { open: false },
      { allowed: false },
      { mode: 'Observation' },
      { mode: 'Practical assessment' },
    ])
      expect(availablePosition({ t: [{ ...g, ...bad }] }, base, 'me')).toBe(false)
    expect(availablePosition({ s: [{ ...g, mine: true, allowed: false }] }, base, 'me')).toBe(false)
  })
})
