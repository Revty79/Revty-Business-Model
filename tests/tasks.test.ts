import { describe, it, expect } from 'vitest'
import { emptySpec, instances, waitMap, status, overdue, type Task } from '../packages/shared/tasks.js'
import type { Rule } from '../packages/shared/schedule.js'
import { dayOf, hour, localInstant, zoned } from '../packages/shared/time.js'

const zone = 'America/Denver'
const at = (s: string) => localInstant(s, zone)
const spec = { ...emptySpec('sample'), earliest: at('2028-01-31T23:00'), due: at('2028-02-01T06:00') }
const monthly: Rule = { frequency: 'Monthly', count: 3, interval: 1, until: null, days: [] }
const days = (rule: Partial<Rule>) =>
  instances(spec, { ...monthly, ...rule }, zone).rows.map((r) => dayOf(r.spec.earliest!, zone))
describe('Calendar task generation', () => {
  it('preserves overnight deadlines on leap day and restores the anchor day in March', () => {
    const dates = instances(spec, monthly, zone)
    expect(days({})).toEqual(['2028-01-31', '2028-02-29', '2028-03-31'])
    expect(dates.rows.map((r) => dayOf(r.spec.due!, zone))).toEqual([
      '2028-02-01',
      '2028-03-01',
      '2028-04-01',
    ])
  })
  it('matches selected weekdays, custom intervals and inclusive end dates', () => {
    expect(days({ frequency: 'Selected weekdays', days: [1, 3], interval: 2 })).toEqual([
      '2028-01-31',
      '2028-02-02',
      '2028-02-14',
    ])
    expect(days({ frequency: 'Every other week', until: '2028-02-14' })).toEqual([
      '2028-01-31',
      '2028-02-14',
    ])
    expect(days({ frequency: 'Weekly', interval: 2 })).toEqual(days({ frequency: 'Every other week' }))
    expect(() => days({ frequency: 'Selected weekdays', days: [2] })).toThrow()
  })
  it('bounds ongoing generation and resumes at the next occurrence', () => {
    const rule = { ...monthly, frequency: 'Daily' as const, count: null }
    const a = instances(spec, rule, zone),
      b = instances(spec, rule, zone, a.cursor)
    expect(a.cursor).toBe(60)
    expect(new Set([...a.rows, ...b.rows].map((v) => v.spec.earliest)).size).toBe(120)
    expect(b.rows[0].ordinal).toBe(60)
  })
  it('reports gaps in opening or deadline and preserves wall time on fallback', () => {
    const rule = { ...monthly, frequency: 'Daily' as const }
    for (const time of ['01:00', '02:15']) {
      const result = instances(
        { ...spec, earliest: at('2027-03-13T' + time), due: at('2027-03-13T02:45') },
        rule,
        zone,
      )
      expect(result.skipped).toEqual(['2027-03-14'])
      expect(result.rows.map((v) => v.ordinal)).toEqual([0, 2])
    }
    const v = instances(
      { ...spec, earliest: at('2027-11-06T01:30'), due: at('2027-11-06T03:00') },
      rule,
      zone,
    ).rows[1].spec
    expect(zoned(v.earliest!, zone).hour).toBe(1)
    expect(v.due! - v.earliest!).toBe(2.5 * hour)
  })
})
describe('Independent status dimensions', () => {
  it('blocks transitive and missing prerequisites and detects a cycle on another branch', () => {
    const n = (id: string, ...priors: string[]) => ({ id, state: 'Completed', flagged: false, priors })
    const chain = [n('a', 'b'), n('b', 'c'), n('c', 'absent')]
    expect(waitMap(chain).get('a')).toBe(true)
    expect(() => waitMap([...chain, n('d', 'absent', 'a', 'e'), n('e', 'd')])).toThrow()
    expect(waitMap([...chain, { ...n('absent'), flagged: true }]).get('b')).toBe(true)
    expect(waitMap([...chain, n('absent')]).get('a')).toBe(false)
  })
  it('keeps overdue separate from manual and automatic obstacles', () => {
    const row = {
      state: 'Open',
      due: 1,
      waitingAt: 1,
      records: [{ kind: 'Block', state: 'Open' }],
    } as Task
    expect(status(row, 2)).toBe('Blocked')
    expect(overdue(row, 2)).toBe(true)
    expect(status({ ...row, records: [] }, 2)).toBe('Waiting on dependency')
    expect(overdue({ ...row, state: 'Completed' }, 2)).toBe(false)
  })
})
