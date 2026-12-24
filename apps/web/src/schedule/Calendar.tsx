import { independent, eligibility } from '../../../../packages/shared/schedule'
import { Temporal } from '@js-temporal/polyfill'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { dayOf, periods, range, totals, zoned, type Window } from '../../../../packages/shared/time'
import {
  attendance,
  available,
  claimed,
  coverage,
  msIn,
  scheduled,
  type Shift,
} from '../../../../packages/shared/schedule'
import { lengthOf, Measures } from '../time/state'
import { Cards, useSchedule, fmt } from './base'
import { Availability } from './Requests'

function Filters({
  rows,
  manage = false,
  all = rows,
}: {
  rows: Shift[]
  manage?: boolean
  all?: Shift[]
}) {
  const { zone, now, data, people } = useSchedule()
  const [partner, select] = useState(''),
    [category, pick] = useState(''),
    [place, locate] = useState(''),
    [status, filter] = useState(''),
    [first, from] = useState(''),
    [last, to] = useState(''),
    [open, only] = useState(false)
  const w = first || last ? range(first || '1900-01-01', last || '2100-01-01', zone) : null
  const list = (w ? all : rows).filter(
    (s) =>
      (!partner || claimed(s).some((a) => a.userId === partner)) &&
      (!category || s.categories.includes(category)) &&
      (!place || (s.mode + ' ' + s.location).toLowerCase().includes(place.toLowerCase())) &&
      (!status ||
        status === coverage(s) ||
        status === s.state ||
        (status === 'Shortages' && s.state === 'Published' && independent(s) < s.minimum)) &&
      (!open || available(s, now)) &&
      (!w || msIn(s, w)),
  )
  return (
    <>
      <details className="panel">
        <summary>Filter shifts · {list.length} results</summary>
        <div className="time-grid">
          <label>
            From
            <input type="date" value={first} onChange={(e) => from(e.target.value)} />
          </label>
          <label>
            Through
            <input type="date" value={last} onChange={(e) => to(e.target.value)} />
          </label>
          <label>
            Partner
            <select value={partner} onChange={(e) => select(e.target.value)}>
              <option value="">Everyone</option>
              {people.map((m) => (
                <option value={m.id} key={m.id}>
                  {m.name}
                </option>
              ))}
            </select>
          </label>
          <label>
            Work category
            <select value={category} onChange={(e) => pick(e.target.value)}>
              <option value="">All categories</option>
              {data.categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </label>
          <label>
            Location
            <input type="search" value={place} onChange={(e) => locate(e.target.value)} />
          </label>
          <label>
            Shift status
            <select value={status} onChange={(e) => filter(e.target.value)}>
              <option value="">Any status</option>
              {[
                'Published',
                'Available',
                'Partially staffed',
                'Fully staffed',
                'Shortages',
                'Cancelled',
                ...(manage ? ['Draft'] : []),
              ].map((v) => (
                <option key={v}>{v}</option>
              ))}
            </select>
          </label>
          <label className="tick">
            <input type="checkbox" checked={open} onChange={() => only(!open)} />
            Open positions only
          </label>
        </div>
        {w && <p>The custom range replaces the calendar period for these results.</p>}
        {first && last && first > last && <p>Check date order.</p>}
        <button
          className="secondary"
          onClick={() => {
            from('')
            to('')
            pick('')
            filter('')
            locate('')
            select('')
            only(false)
          }}
        >
          Clear filters
        </button>
      </details>
      <Cards rows={list} manage={manage} />
    </>
  )
}

export function Calendar({ team = false, manage = false }: { team?: boolean; manage?: boolean }) {
  const { zone, now, shifts, own, me } = useSchedule()
  const [mode, switchTo] = useState('Agenda'),
    [date, pick] = useState(dayOf(now, zone)),
    [group, choose] = useState('Upcoming')
  const anchor = Temporal.PlainDate.from(date)
  const period = periods(anchor.toZonedDateTime(zone).epochMilliseconds, zone)
  const window: Window =
    mode === 'Daily'
      ? period.day
      : mode === 'Weekly'
        ? period.week
        : mode === 'Monthly'
          ? period.month
          : { from: period.day.from, until: Infinity }
  const step = (n: number) =>
    pick(
      String(
        anchor.add(mode === 'Monthly' ? { months: n } : mode === 'Weekly' ? { weeks: n } : { days: n }),
      ),
    )
  const base =
    team || manage
      ? shifts.filter((s) => manage || s.state !== 'Draft')
      : group === 'History'
        ? shifts.filter((s) =>
            s.assignments.some((a) => a.userId === me.id && (a.state !== 'Claimed' || s.end <= now)),
          )
        : own
  const rows = base.filter((s) => (mode === 'Agenda' && group === 'History' ? true : !!msIn(s, window)))
  const start = zoned(window.from, zone).toPlainDate()
  const cells = Array.from({ length: mode === 'Weekly' ? 7 : start.daysInMonth }, (_, i) =>
    start.add({ days: i }),
  )
  return (
    <>
      <div className="panel time-stack">
        <div className="clock-row spread">
          <div className="clock-row">
            {['Agenda', 'Daily', 'Weekly', 'Monthly'].map((v) => (
              <button
                key={v}
                className={v === mode ? 'primary' : 'secondary'}
                aria-pressed={v === mode}
                onClick={() => {
                  switchTo(v)
                  choose('Upcoming')
                }}
              >
                {v}
              </button>
            ))}
          </div>
          {!team && !manage && (
            <button
              className="secondary"
              onClick={() => {
                switchTo('Agenda')
                choose(group === 'History' ? 'Upcoming' : 'History')
              }}
            >
              {group === 'History' ? 'Upcoming shifts' : 'Completed, released & cancelled'}
            </button>
          )}
        </div>
        {group !== 'History' ? (
          <div className="clock-row">
            <button className="secondary" aria-label="Previous period" onClick={() => step(-1)}>
              <ChevronLeft />
            </button>
            <input
              aria-label="Selected date"
              type="date"
              value={date}
              onChange={(e) => {
                if (e.target.value) pick(e.target.value)
              }}
            />
            <button className="secondary" aria-label="Next period" onClick={() => step(1)}>
              <ChevronRight />
            </button>
            <button className="secondary" onClick={() => pick(dayOf(now, zone))}>
              Today
            </button>
          </div>
        ) : (
          <h3>Shift history</h3>
        )}
        {(mode === 'Monthly' || mode === 'Weekly') && (
          <>
            <h3>{start.toLocaleString('en-US', { month: 'long', year: 'numeric' })}</h3>
            <div className="shift-calendar">
              {['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((label, i) => (
                <b key={i}>{label}</b>
              ))}
              {Array.from({ length: start.dayOfWeek - 1 }, (_, i) => (
                <span key={i} />
              ))}
              {cells.map((day) => {
                const date = String(day),
                  w = range(date, date, zone)
                const matches = rows.filter((s) => msIn(s, w))
                return (
                  <button
                    key={date}
                    aria-label={date + ' · ' + matches.length + ' shifts'}
                    className={matches.length ? 'filled' : ''}
                    onClick={() => {
                      pick(date)
                      switchTo('Daily')
                    }}
                  >
                    <b>{day.day}</b>
                    {matches.length > 0 && <small>{matches.length}</small>}
                  </button>
                )
              })}
            </div>
            <small>Counts show shifts on each date. Choose a date to see its agenda.</small>
          </>
        )}
      </div>
      {team || manage ? (
        <Filters rows={group === 'History' ? rows.reverse() : rows} all={base} manage={manage} />
      ) : (
        <Cards rows={group === 'History' ? rows.reverse() : rows} />
      )}
    </>
  )
}
export function Browse() {
  const { shifts, now, me, data, own, policy } = useSchedule()
  const [filter, choose] = useState('')
  const matches = (s: Shift) => {
    const gates = data.training.gates[s.id]?.filter((g) => g.open)
    if (!filter) return true
    if (filter === 'Eligible')
      return !eligibility(s, me.id, own, policy, now).length && (!gates || gates.some((g) => g.allowed))
    return gates?.some((g) =>
      filter === 'Supervised'
        ? g.mode !== 'Independent'
        : filter === 'Renewal'
          ? g.messages.some((m) => /expir|renew/i.test(m))
          : g.missing.length > 0,
    )
  }
  return (
    <>
      <h2>Available Shifts</h2>
      <label>
        Eligibility
        <select value={filter} onChange={(e) => choose(e.target.value)}>
          <option value="">All available shifts</option>
          <option value="Eligible">Currently eligible</option>
          <option value="Required">Outstanding requirements</option>
          <option value="Renewal">Renewal or expiration</option>
          <option value="Supervised">Supervised positions</option>
        </select>
      </label>
      <p>Choose any opening that fits. There is no minimum commitment.</p>
      <Filters
        rows={shifts.filter(
          (s) =>
            s.state === 'Published' &&
            s.end > now &&
            matches(s) &&
            claimed(s).length < s.capacity &&
            (s.deadline ?? s.end) > now,
        )}
      />
    </>
  )
}
export function Personal() {
  const { me, zone, now, own, shifts, policy, mine, exchanges, proposals } = useSchedule()
  const { month, week, day } = periods(now, zone)
  const t = totals(mine, month, now)
  const history = shifts.flatMap((s) => s.assignments.filter((a) => a.userId === me.id))
  const completed = history
    .filter((a) => a.end <= now && a.state === 'Claimed')
    .map((a) => attendance(a, mine, now, policy.late).status)
  const next = own.find((s) => s.start > now),
    current = own.find((s) => s.start <= now && s.end > now)
  const pending = exchanges.filter(
    (e) =>
      ['Offered', 'Review'].includes(e.state) &&
      (e.receiver === me.id || history.some((a) => a.id === e.offeredId)),
  )
  return (
    <>
      <section className="panel time-stack">
        <div className="clock-row spread">
          <h2>My Schedule</h2>
          <Link className="primary" to="/schedule/available">
            Find a shift
          </Link>
        </div>
        {[current, next].map((s, i) =>
          s ? (
            <Link className="time-tip" key={s.id} to={'/schedule/shift/' + s.id}>
              <b>
                {i ? 'Next' : 'Now'} · {s.title}
              </b>
              {fmt(s.start, zone)} – {fmt(s.end, zone)} · {s.location || s.mode}
            </Link>
          ) : null,
        )}
        <p>
          {own.filter((s) => s.end > now && s.start < day.until).length} remaining today · Scheduled
          hours never count as accepted work.
        </p>
        <Measures
          items={[
            ['Scheduled this week', lengthOf(scheduled(own, week))],
            ['Scheduled this month', lengthOf(scheduled(own, month))],
            ['Remaining this month', lengthOf(scheduled(own, { ...month, from: now }))],
            ['Accepted this month', lengthOf(t.accepted)],
            ['Pending this month', lengthOf(t.pending)],
            ['Recorded this month', lengthOf(t.active + t.accepted + t.pending)],
            ['Claimed', own.filter((s) => s.end > now).length],
            ['Completed', completed.filter((s) => s === 'Completed').length],
            ['Released', history.filter((a) => a.state === 'Released').length],
            ['Awaiting attendance review', completed.filter((s) => s === 'Needs review').length],
            ['Missed after review', completed.filter((s) => s === 'Missed').length],
          ]}
        />
        <div className="clock-row">
          <Link className="text-btn" to="/schedule/exchanges">
            {pending.length} pending exchanges
          </Link>
          <Link className="text-btn" to="/schedule/requests">
            {proposals.filter((p) => p.userId === me.id && !p.shiftId && p.state !== 'Rejected').length}{' '}
            open requests
          </Link>
          <Link className="text-btn" to="/">
            Open clock
          </Link>
        </div>
      </section>
      <Availability />
      <Calendar />
    </>
  )
}
