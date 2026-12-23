import { it, expect, describe } from 'vitest'
import { attendance, type Assignment } from '../packages/shared/schedule.js'
import { hour, type Entry, participation, type TimeData } from '../packages/shared/time.js'
const start = Date.parse('2026-12-31T23:00Z'),
  end = start + 4 * hour
const a = { id: 'assignment', state: 'Claimed', start, end, resolution: '' } as Assignment
const entry = (s: number, e: number | null, state = e ? 'Accepted' : 'Open') =>
  ({
    id: String(s),
    start: s,
    end: e,
    userId: 'a',
    state,
    link: { assignmentId: a.id },
    pauses: [],
    requests: [],
    disputes: [],
  }) as unknown as Entry
describe('Individual attendance independent of shift lifecycle', () => {
  it.each([
    [-1, 'Scheduled'],
    [0, 'Awaiting clock-in'],
    [15 * 60000, 'Awaiting clock-in'],
    [15 * 60000 + 1, 'Late — awaiting clock-in'],
    [4 * hour, 'Needs review'],
  ] as const)('without a clock at %i ms', (offset, expected) => {
    expect(attendance(a, [], start + offset).status).toBe(expected)
  })
  it('respects configured lateness and ignores unrelated clocks', () => {
    expect(attendance(a, [{ ...entry(start, null), link: undefined }], start + 60001, 1).status).toBe(
      'Late — awaiting clock-in',
    )
  })
  it('early arrivals and late arrivals require an actual session', () => {
    for (const delta of [-hour, hour])
      expect(attendance(a, [entry(start + delta, null)], start + delta + 1).status).toBe('Working')
  })
  it('pauses and resumed extensions remain visible, unresolved ends need review', () => {
    const r = entry(start, null)
    expect(attendance(a, [{ ...r, pauses: [{ start, end: null }] }], start + hour).status).toBe('Paused')
    expect(attendance(a, [{ ...r, flag: 'Reconcile' }], end + hour).status).toBe('Needs review')
    expect(attendance(a, [{ ...r, link: { ...r.link!, continuedAt: end } }], end + hour).status).toBe(
      'Working',
    )
  })
  it('handles an early finish, a second session and a completed overnight assignment', () => {
    const first = entry(start, start + hour)
    expect(attendance(a, [first], start + hour).status).toBe('Partially completed')
    expect(attendance(a, [first, entry(start + hour, null)], start + 2 * hour).status).toBe('Working')
    expect(attendance(a, [first, entry(start + hour, end)], end).status).toBe('Completed')
  })
  it('does not infer absence from pending or rejected time', () => {
    for (const state of ['Needs review', 'Summary required', 'Rejected', 'Voided'])
      expect(attendance(a, [entry(start, end, state)], end).status).toBe('Needs review')
    expect(attendance({ ...a, resolution: 'Missed' }, [], end).status).toBe('Missed')
  })
  it.each(['Cancelled', 'Exchanged', 'Released'])(
    'retains the %s lifecycle and decision separately',
    (state) => {
      expect(attendance({ ...a, state, resolution: 'Completed' }, [], end).status).toBe(state)
    },
  )
  it('keeps an approved reconciliation and accepted minutes intact', () => {
    const entries = [entry(start, start + hour)]
    const data = { members: [{ id: 'a' }], entries } as TimeData
    const before = participation(data, { from: start, until: end }, end)
    expect(attendance({ ...a, resolution: 'Completed' }, entries, end).status).toBe('Completed')
    expect(participation(data, { from: start, until: end }, end)).toEqual(before)
    expect(before[0].confirmed).toBe(60)
  })
})
