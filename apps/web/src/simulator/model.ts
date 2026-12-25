import { monthly, type Allocation } from '../../../../packages/shared/allocation'
import {
  calculate,
  scenarioSchema,
  type Participant,
  type Scenario,
  type Results,
} from '../../../../packages/shared/finance'

export type Entry = Omit<Participant, 'minutes'> & { hours: string; extra: string }
export type Draft = Omit<Scenario, 'participants'> & { participants: Entry[] }
export type Preview =
  | { input: Scenario; results: Results; error?: never }
  | { input?: never; results?: never; error: string }
export function draft(input: Scenario): Draft {
  return {
    ...input,
    participants: input.participants.map(({ minutes, ...person }) => ({
      ...person,
      hours: String(Math.floor(minutes / 60)),
      extra: String(minutes % 60),
    })),
  }
}
export const validTime = (hours: string, extra: string) =>
  /^\d{1,6}$/.test(hours) && /^\d{1,2}$/.test(extra) && Number(extra) < 60
export function preview(d: Draft, rate?: Allocation): Preview {
  const invalid = d.participants.find((p) => !validTime(p.hours, p.extra))
  if (invalid)
    return {
      error:
        'Check time for ' +
        (invalid.name || 'the unnamed participant') +
        '. Enter whole hours and 0–59 minutes.',
    }
  const parsed = scenarioSchema.safeParse({
    ...d,
    participants: d.participants.map(({ hours, extra, ...person }) => ({
      ...person,
      minutes: Number(hours) * 60 + Number(extra),
    })),
  })
  if (!parsed.success) {
    const issue = parsed.error.issues[0]
    const path = issue.path
      .map((key) => (typeof key === 'number' ? '#' + (key + 1) : String(key)))
      .join(' ')
    return { error: 'Check ' + path + '. ' + issue.message }
  }
  return { input: parsed.data, results: rate ? monthly(parsed.data, rate) : calculate(parsed.data) }
}

export const duration = (minutes: number) =>
  Math.floor(minutes / 60).toLocaleString('en-US') + 'h ' + String(minutes % 60).padStart(2, '0') + 'm'
function decimal(value: string, prefix: string, suffix: string) {
  const n = BigInt(value),
    magnitude = n < 0n ? -n : n
  return (
    (n < 0n ? '−' : '') +
    prefix +
    (magnitude / 100n).toLocaleString('en-US') +
    '.' +
    String(magnitude % 100n).padStart(2, '0') +
    suffix
  )
}
export const money = (value: string | null) => (value === null ? 'N/A' : decimal(value, '$', ''))
export const percent = (value: string | null) => (value === null ? 'N/A' : decimal(value, '', '%'))
export const labels = (r: Results) => ({
  'Gross revenue': money(r.revenue),
  'Operating expenses': money(r.expenses),
  'Operating profit / loss': money(r.profit),
  'Profit margin': percent(r.margin),
  'Distributable profit': money(r.distributable),
  Ownership: money(r.owner),
  'Reserve allocation': money(r.reserve),
  'Worker pool': money(r.pool),
  'Undistributed worker funds': money(r.undistributed),
  'Combined time': duration(r.minutes),
  'Working participants': String(r.workerCount),
  'Labor earnings / hour': money(r.laborRate),
  'Opening reserve': money(r.opening),
  'Closing reserve': money(r.closing),
})
export const health = (r: Results) => ({
  'Revenue / hour': money(r.revenueRate),
  'Expenses / hour': money(r.expenseRate),
  'Operating profit / hour': money(r.profitRate),
  'Labor earnings / hour': money(r.laborRate),
  'Profit margin': percent(r.margin),
  'Expenses / revenue': percent(r.expenseRatio),
  'Break-even revenue': money(r.breakEven),
  'Shortfall to break even': money(r.shortfall),
})
