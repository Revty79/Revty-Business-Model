import { it, expect, describe } from 'vitest'
import {
  generate,
  standard,
  restrictions,
  validate,
  type Rule,
  type Shift,
} from '../packages/shared/schedule.js'
import { hour, dayOf, localInstant, zoned } from '../packages/shared/time.js'
const zone = 'America/Denver'
const at = (d: string) => localInstant(d, zone)
const shift = (start: number, hours = 3) =>
  ({
    start,
    end: start + hour * hours,
    minimum: 1,
    capacity: 1,
    opens: null,
    deadline: null,
    publishedAt: start - 1000,
  }) as Shift
const rule: Rule = { frequency: 'Daily', days: [], count: 3, until: null, interval: 1 }
describe('Business-local recurrence', () => {
  it.each([
    ['2026-03-07', 23],
    ['2026-10-31', 25],
  ] as const)('keeps local hours through %s', (date, n) => {
    const { shifts } = generate(shift(at(date + 'T10:00')), rule, zone)
    expect(shifts[1].data.start - shifts[0].data.start).toBe(n * hour)
    expect(shifts.map((s) => zoned(s.data.start, zone).hour)).toEqual([10, 10, 10])
  })
  it('skips nonexistent times with explicit preview dates', () => {
    const b = generate(shift(at('2026-03-07T02:30')), rule, zone)
    expect(b.skipped).toEqual(['2026-03-08'])
    expect(b.shifts.map((o) => o.ordinal)).toEqual([0, 2])
  })
  it('anchors monthly dates, including leap February, without drifting into March', () => {
    const shifts = generate(
      shift(at('2027-12-31T23:00')),
      { ...rule, count: 4, frequency: 'Monthly' },
      zone,
    ).shifts
    expect(shifts.map((s) => dayOf(s.data.end, zone))).toEqual([
      '2028-01-01',
      '2028-02-01',
      '2028-03-01',
      '2028-04-01',
    ])
  })
  it('honors custom weekday intervals and inclusive end dates', () => {
    const shifts = generate(
      shift(at('2026-06-01T09:00')),
      {
        ...rule,
        count: null,
        frequency: 'Selected weekdays',
        days: [1, 3],
        interval: 2,
        until: '2026-06-15',
      },
      zone,
    ).shifts
    expect(shifts.map((s) => dayOf(s.data.start, zone))).toEqual([
      '2026-06-01',
      '2026-06-03',
      '2026-06-15',
    ])
  })
  it('bounds an ongoing series and resumes with no repeated ordinal', () => {
    const a = shift(at('2026-12-31T22:00'))
    const r = { ...rule, count: null, frequency: 'Every other week' } as const
    const first = generate(a, r, zone),
      next = generate(a, r, zone, first.cursor)
    expect(first.shifts).toHaveLength(60)
    expect(next.shifts[0].ordinal).toBe(60)
    expect(new Set([...first.shifts, ...next.shifts].map((o) => o.data.start)).size).toBe(120)
  })
  it('checks the time and staffing window', () => {
    const s = shift(1000)
    expect(validate({ ...s, end: 900 })).toMatch(/End/)
    expect(validate({ ...s, capacity: 0 })).toMatch(/Minimum/)
    expect(validate({ ...s, opens: s.end })).toMatch(/Open/)
  })
})
describe('Optional rules', () => {
  const now = hour * 10
  const first = shift(now + hour),
    next = shift(now + 4 * hour)
  it('starts without earning or booking caps', () => {
    expect(restrictions(next, [first], standard, now)).toEqual([])
  })
  it.each([
    ['hours', 5, 'Future'],
    ['consecutive', 1, 'Consecutive'],
    ['rest', 1, 'rest'],
    ['claims', 1, 'Rolling'],
    ['initial', 1, 'Initial'],
  ] as const)('applies %s when enabled', (name, value, label) => {
    expect(restrictions(next, [first], { ...standard, [name]: value }, now).join()).toContain(label)
  })
  it('limits advance days and disallows actual overlap even by one millisecond', () => {
    expect(restrictions(shift(now + 25 * hour), [], { ...standard, advance: 1 }, now)).toContain(
      'Beyond booking window',
    )
    expect(restrictions(shift(next.start - 1), [first], standard, now)).toContain(
      'Overlapping commitment',
    )
  })
})
