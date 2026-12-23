import { describe, it, expect } from 'vitest'
import {
  localInstant,
  periods,
  hour,
  duration,
  validSpan,
  minutes,
  participation,
  workingDays,
  totals,
  type Entry,
  type TimeData,
} from '../packages/shared/time.js'
const zone = 'America/Denver'
const at = (x: string) => localInstant(x, zone)
const start = at('2024-02-01T00:00')
const { month } = periods(start, zone)
const now = start + hour * 504
const entry = (hours: number, userId = 'a', extra: Partial<Entry> = {}) =>
  ({
    userId,
    start,
    end: start + hours * hour,
    state: 'Accepted',
    pauses: [],
    disputes: [],
    ...extra,
  }) as Entry
function shares(...entries: Entry[]) {
  return participation(
    { members: ['a', 'b'].map((id, i) => ({ id, role: i ? 'MANAGER' : 'OWNER' })), entries } as TimeData,
    month,
    now,
  )
}
describe('Calendar and participation', () => {
  it.each([
    ['2024-03-10', 1],
    ['2024-11-03', 3],
    ['2024-02-29', 2],
  ])('counts actual elapsed hours on %s', (day, n) => {
    const s = at(day + 'T00:30'),
      e = at(day + 'T03:30')
    expect(duration({ start: s, end: e, pauses: [] }, now).net).toBe((Number(n) + 1) * hour)
  })
  it('requires a choice on repeated times and rejects skipped wall times', () => {
    const repeat = '2024-11-03T01:30'
    expect(() => at(repeat)).toThrow()
    expect(localInstant(repeat, zone, 'later') - localInstant(repeat, zone, 'earlier')).toBe(hour)
    expect(() => localInstant('2024-03-10T02:30', zone, 'earlier')).toThrow()
  })
  it.each([
    ['2023-12-31', '2024-01-01'],
    ['2024-02-29', '2024-03-01'],
  ])('splits pauses and work across %s', (a, b) => {
    const r = entry(0, 'a', {
      start: at(a + 'T22:00'),
      end: at(b + 'T02:00'),
      pauses: [{ start: at(a + 'T23:30'), end: at(b + 'T01:00') }],
    })
    expect(duration(r, now, periods(r.start, zone).month).net).toBe(1.5 * hour)
    expect(duration(r, now, periods(r.end!, zone).month).net).toBe(hour)
    expect(workingDays([r, r], { from: 0, until: Infinity }, zone)).toBe(2)
  })
  it('uses Monday through Sunday in business time', () => {
    const w = periods(at('2024-03-10T23:30'), zone).week
    expect(w).toEqual({ from: at('2024-03-04T00:00'), until: at('2024-03-11T00:00') })
  })
  it('excludes multiple pauses and rejects reverse and overlapping intervals', () => {
    const r = entry(8, 'a', { pauses: [{ start: start + 3 * hour, end: start + 4.5 * hour }] })
    expect(duration(r, now).net).toBe(6.5 * hour)
    r.pauses.push({ start: start + 7 * hour, end: start + 8 * hour })
    expect(validSpan(r, now)).toBe(true)
    expect(duration(r, now).net).toBe(5.5 * hour)
    r.pauses[1].start = start + 4 * hour
    expect(validSpan(r, now)).toBe(false)
    expect(validSpan(entry(-1), now)).toBe(false)
  })
  it('rounds once per person after adding exact milliseconds', () => {
    expect([29999, 30000, 89999, 90000].map(minutes)).toEqual([0, 1, 1, 2])
    expect(
      shares(
        entry(0, 'a', { end: start + 15000 }),
        entry(0, 'a', { start: start + 40000, end: start + 55000 }),
      )[0].confirmed,
    ).toBe(1)
  })
  it('handles empty, sole, equal, unequal, owner and manager time', () => {
    expect(shares()[0].share).toBeNull()
    expect(shares(entry(1))[0].share).toBe(100)
    expect(shares(entry(1), entry(1, 'b')).map((p) => p.share)).toEqual([50, 50])
    expect(shares(entry(1), entry(4, 'b')).map((p) => p.share)).toEqual([20, 80])
  })
  it('excludes pending, rejected, voided and abandoned hours and counts active partners once', () => {
    const extra = (id: string, h: number) =>
      entry(0, id, { start: now - h * hour, state: 'Open', end: null })
    const rows = [
      entry(100),
      entry(400, 'b'),
      extra('a', 4),
      ...['Rejected', 'Voided', 'Needs review'].map((state) =>
        entry(1, 'a', { state, start: start + 110 * hour, end: start + 111 * hour }),
      ),
    ]
    expect(shares(...rows)[0].projection).toBeCloseTo(20.63)
    expect(shares(...rows, { ...extra('b', 6), flag: 'Reconcile' })[0].projection).toBeCloseTo(20.63)
    expect(
      shares(...rows, { ...extra('b', 8), pauses: [{ start: now - 2 * hour, end: null }] })[0]
        .projection,
    ).toBeCloseTo(10400 / 510)
    expect(totals(rows, month, now).pending).toBe(hour)
    expect(totals([...rows, entry(1, 'a', { state: 'Needs review' })], month, now).pending).toBe(hour)
  })
})
describe('Pending work, exact interval reconciliation', () => {
  const span = (a: number, b: number, waiting = false, pauses: number[][] = []) =>
    entry(b, 'a', {
      id: String(a) + (waiting ? 'p' : 'a'),
      start: start + a * hour,
      state: waiting ? 'Needs review' : 'Accepted',
      pauses: pauses.map(([a, b]) => ({ start: start + a * hour, end: start + b * hour })),
    })
  it.each([
    ['full', 8, 9, 0, 1],
    ['partial', 8.5, 10, 1, 0.5],
    ['nested', 7, 10, 2, 1],
    ['adjacent', 9, 10, 1, 0],
  ] as const)('%s', (_, a, b, p, c) => {
    const original = span(a, b, true),
      copy = structuredClone(original)
    const t = totals([original, span(8, 9)], month, now)
    expect([t.accepted, t.pending, t.conflicting]).toEqual([hour, p * hour, c * hour])
    expect(original).toEqual(copy)
    if (c)
      expect(t.conflicts.get(original.id)).toEqual([
        { from: start + Math.max(8, a) * hour, until: start + 9 * hour },
      ])
  })
  it('splits several conflicts around pauses on either side', () => {
    const t = totals(
      [span(8, 11, false, [[9, 10]]), span(12, 13), span(7, 14, true, [[10.5, 11.5]])],
      month,
      now,
    )
    expect([t.accepted, t.pending, t.conflicting]).toEqual([3 * hour, 3.5 * hour, 2.5 * hour])
    expect(t.conflicts.get('7p')).toHaveLength(3)
  })
  it('unions triple conflicts once and clips at midnight', () => {
    const rows = [span(23, 25), span(22, 26, true), span(23.5, 24.5, true)]
    for (const date of [23, 25]) {
      const t = totals(rows, periods(start + date * hour, zone).day, now)
      expect([t.accepted, t.pending, t.conflicting]).toEqual([hour, hour, hour])
    }
  })
})
