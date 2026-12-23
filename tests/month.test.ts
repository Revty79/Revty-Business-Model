import { it, expect } from 'vitest'
import { exceedsMonth, monthHours } from '../packages/shared/month.js'
import { examples } from '../packages/shared/examples.js'
import { calculate } from '../packages/shared/finance.js'
it.each([
  ['2023-02', 672],
  ['2024-02', 696],
  ['1900-02', 672],
  ['2000-02', 696],
  ['2100-02', 672],
  ['2026-04', 720],
  ['2026-12', 744],
])('checks strict individual minute boundaries in %s', (month, limit) => {
  expect(monthHours(month)).toBe(limit)
  expect(exceedsMonth(month, limit * 60 - 1)).toBe(false)
  expect(exceedsMonth(month, limit * 60)).toBe(false)
  expect(exceedsMonth(month, limit * 60 + 1)).toBe(true)
})
it('ignores combined hours and keeps financial output independent of the month', () => {
  const s = structuredClone(examples[7])
  const flags = () => s.participants.map((p) => exceedsMonth(s.month, p.minutes))
  expect(flags()).toEqual([false, false, false, false])
  s.participants[0].minutes = 700 * 60
  s.participants[2].minutes = 673 * 60
  const result = calculate(s)
  s.month = '2023-02'
  expect(flags()).toEqual([true, false, true, false])
  s.month = '2024-02'
  expect(flags()).toEqual([true, false, false, false])
  expect(calculate(s)).toEqual(result)
  expect(monthHours('')).toBeNull()
})
