import { AlertTriangle } from 'lucide-react'
import { monthHours, exceedsMonth } from '../../../../packages/shared/month'
import { validTime, type Draft } from './model'

export function HoursWarning({ month, minutes }: { month: string; minutes: number }) {
  if (!exceedsMonth(month, minutes)) return null
  return (
    <p className="sim-warning excess-hours">
      <AlertTriangle size={18} />
      This participant exceeds the {monthHours(month)} hours in this month. You may continue for
      hypothetical stress testing.
    </p>
  )
}
export function HoursSummary({ draft }: { draft: Draft }) {
  const count = draft.participants.filter(
    (p) =>
      validTime(p.hours, p.extra) && exceedsMonth(draft.month, Number(p.hours) * 60 + Number(p.extra)),
  ).length
  if (!count) return null
  return (
    <p className="sim-warning" role="status">
      <AlertTriangle size={19} />
      {count} {count === 1 ? 'person exceeds' : 'people exceed'} the {monthHours(draft.month)} hours in
      this month. Calculations and saving still work.
    </p>
  )
}
