import { independent } from '../../../../packages/shared/schedule'
import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'

import { dayOf, periods, range, totals, percent, ratio } from '../../../../packages/shared/time'
import {
  claimed,
  msIn,
  remaining,
  assigned,
  scheduled,
  generate,
  attendance,
  move,
  type Policy,
} from '../../../../packages/shared/schedule'
import { useSchedule, Attendance, fmt, Cards, ref } from './base'
import { Calendar } from './Calendar'
import { Measures, lengthOf } from '../time/state'

function Settings() {
  const { policy, version, busy, send } = useSchedule()
  const [p, set] = useState(policy)
  const number = (key: Exclude<keyof Policy, 'review'>, label: string, min = 0, max = 10000) => (
    <label>
      {label}
      <input
        type="number"
        required
        min={min}
        max={max}
        value={p[key]}
        onChange={(e) => set({ ...p, [key]: +e.target.value })}
      />
    </label>
  )
  return (
    <form
      className="panel"
      onSubmit={(e) => {
        e.preventDefault()
        void send({ op: 'policy', version, data: p }, 'Policy saved')
      }}
    >
      <h2>Scheduling Settings</h2>
      <p>
        Optional limits · Zero disables each restriction. Review changes with the team before applying
        them. Existing commitments stay in place.
      </p>
      <div className="time-grid">
        {number('hours', 'Future hours')}
        {number('consecutive', 'Back-to-back shifts')}
        {number('claims', 'Shifts per period')}
        {number('period', 'Period in days', 1, 366)}
        {number('advance', 'Advance days')}
        {number('rest', 'Rest hours')}
        {number('initial', 'Newly published shifts')}
        {number('window', 'Initial window in hours', 1, 720)}
      </div>
      <label className="tick">
        <input type="checkbox" checked={p.review} onChange={() => set({ ...p, review: !p.review })} />
        Require management approval for exchanges
      </label>
      <h3>Provisional timing rules</h3>
      <div className="time-grid">
        {number('notice', 'Release notice hours')}
        {number('early', 'Early tolerance (min)')}
        {number('late', 'Late indicator (min)')}
        {number('extended', 'Extension tolerance (min)')}
        {number('reminder', 'End reminder (min)')}
      </div>
      <button className="primary" disabled={busy}>
        Save policy
      </button>
    </form>
  )
}
function Coverage() {
  const { shifts, now, people, zone, data } = useSchedule()
  const w = { from: now, until: Infinity }
  const upcoming = shifts.filter((s) => s.end > now && s.state === 'Published')
  const empty = upcoming.filter((s) => !claimed(s).length).length
  const full = upcoming.filter((s) => !remaining(s)).length
  const booked = upcoming.reduce((n, s) => n + msIn(s, w) * claimed(s).length, 0)
  const free = upcoming.reduce((n, s) => n + msIn(s, w) * remaining(s), 0)
  return (
    <section className="panel time-stack">
      <h2>Coverage Overview</h2>
      <p>
        Current and future published hours, including positions that open later. Confirmed work uses
        recorded time this month.
      </p>
      <Measures
        items={[
          ['Fully staffed', full],
          ['Partially staffed', upcoming.length - empty - full],
          ['Unclaimed', empty],
          ['Below minimum', upcoming.filter((s) => independent(s) < s.minimum).length],
          ['Scheduled', lengthOf(booked)],
          ['Unclaimed hours', lengthOf(free)],
          ['Unstaffed positions', upcoming.reduce((n, s) => n + remaining(s), 0)],
          [
            'Accepted this month',
            lengthOf(totals(data.entries, periods(now, zone).month, now).accepted),
          ],
        ]}
      />
      <h3>Share of scheduled hours</h3>
      {people.map((m) => {
        const list = assigned(upcoming, m.id),
          time = scheduled(list, w)
        return (
          <div key={m.id}>
            <div className="clock-row spread">
              <b>{m.name}</b>
              <span>
                {list.length} shifts · {lengthOf(time)} · {percent(ratio(time, booked))}
              </span>
            </div>
            <progress aria-label={m.name + ' share of hours'} max={booked || 1} value={time} />
          </div>
        )
      })}
    </section>
  )
}
function Templates() {
  const { templates, series, busy, send, zone, now, shifts } = useSchedule()
  const [date, set] = useState(dayOf(now, zone)),
    [days, choose] = useState(7),
    [week, toggle] = useState(false)
  const w = date
    ? week
      ? periods(range(date, date, zone).from, zone).week
      : range(date, date, zone)
    : null
  const rows = shifts.filter(
    (s) => w && s.start >= w.from && s.start < w.until && s.state !== 'Cancelled',
  )
  const previews = rows.map((s) => {
    try {
      return move(s, days, zone)
    } catch {
      return null
    }
  })
  return (
    <>
      <section className="panel time-stack">
        <h2>Shift Templates</h2>
        {templates.length ? (
          templates.map((t) => (
            <Link className="text-btn" key={t.id} to={'/schedule/template/' + t.id}>
              Use {t.data.title} · {t.data.mode}
            </Link>
          ))
        ) : (
          <p>Choose Save as template in Create Shift to reuse the details.</p>
        )}
        <h3>Recurring schedules</h3>
        {series.map((r) => {
          const batch = generate(r.anchor, r.rule, r.zone, r.cursor)
          return (
            <details key={r.id}>
              <summary>
                {r.anchor.title} · {r.rule.frequency} · {r.cursor} dates processed
              </summary>
              {batch.shifts.length ? (
                <>
                  <div className="occurrences">
                    {batch.shifts.map((o) => (
                      <p key={o.ordinal}>
                        {fmt(o.data.start, zone)} – {fmt(o.data.end, zone)}
                      </p>
                    ))}
                  </div>
                  <button
                    className="secondary"
                    disabled={busy}
                    onClick={() =>
                      send(
                        { op: 'generate', id: r.id, cursor: r.cursor, publish: true },
                        'Next batch published',
                      )
                    }
                  >
                    Publish next future dates
                  </button>
                </>
              ) : (
                <p>End reached</p>
              )}
            </details>
          )
        })}
      </section>
      <section className="panel time-stack">
        <h2>Duplicate a day or week</h2>
        <p>Creates drafts without copying commitments. Weeks start on Monday.</p>
        <div className="time-grid">
          <label>
            Source date
            <input type="date" value={date} onChange={(e) => set(e.target.value)} />
          </label>
          <label>
            Move forward (days)
            <input
              type="number"
              min={1}
              max={3660}
              value={days || ''}
              onChange={(e) => choose(+e.target.value)}
            />
          </label>
          <label className="tick">
            <input type="checkbox" checked={week} onChange={() => toggle(!week)} />
            Entire week
          </label>
        </div>
        {previews.map((s, i) => (
          <p key={rows[i].id}>
            {s ? s.title + ' · ' + fmt(s.start, zone) : 'Invalid time at clock change'}
          </p>
        ))}
        <button
          disabled={
            busy ||
            !rows.length ||
            rows.length > 60 ||
            days < 1 ||
            previews.some((s) => !s || s.start <= now)
          }
          className="primary"
          onClick={() =>
            send({ op: 'copy', items: rows.map(ref), days, publish: false }, 'Drafts created')
          }
        >
          Copy {rows.length} shifts to drafts
        </button>
      </section>
    </>
  )
}
function Roster() {
  const { people, availability, data } = useSchedule()
  return (
    <section className="panel time-stack">
      <h2>Partner Availability</h2>
      <p>Informational only. Open a shift to invite a partner.</p>
      {people.map((m) => {
        const p = availability.find((o) => o.userId === m.id)?.data
        return (
          <div key={m.id} className="time-block">
            <b>{m.name}</b>
            {p ? (
              <>
                <p>
                  {p.days
                    .map((d) => ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'][d - 1])
                    .join(', ')}{' '}
                  · {p.windows} · {p.mode}
                </p>
                <p>
                  {p.categories.map((id) => data.categories.find((c) => c.id === id)?.name).join(', ')}
                </p>
                <p>
                  Available · {p.available.join(', ') || '—'}
                  <br />
                  Unavailable · {p.unavailable.join(', ') || '—'}
                </p>
              </>
            ) : (
              <p>No preferences shared</p>
            )}
          </div>
        )
      })}
    </section>
  )
}
function Reviews() {
  const { shifts, data, zone, now } = useSchedule()
  const [all, toggle] = useState(false)
  const rows = shifts
    .flatMap((s) =>
      s.assignments
        .filter((a) => a.state === 'Claimed' || (a.state === 'Released' && Number(a.noticeMs) <= 0))
        .map((a) => ({ a, s })),
    )
    .filter(
      ({ a }) =>
        a.end <= now &&
        (all ||
          (!a.resolution &&
            attendance(a, data.entries, now, data.schedule.policy.late).status !== 'Completed') ||
          a.resolution === 'Needs review'),
    )
    .reverse()
  return (
    <>
      <h2>Attendance Review</h2>
      <p>Check pending time before resolving. Attendance decisions cannot grant hours.</p>
      <label className="tick">
        <input type="checkbox" checked={all} onChange={() => toggle(!all)} />
        Include reviewed and completed
      </label>
      {!rows.length && <p>No outstanding attendance reviews.</p>}
      {rows.map(({ s, a }) => (
        <section className="panel time-stack" key={a.id}>
          <h3>
            {s.title} · {fmt(s.start, zone)}
          </h3>
          <Attendance a={a} review />
        </section>
      ))}
    </>
  )
}
export function Management() {
  const { id } = useParams(),
    { shifts, now, version } = useSchedule()
  const upcoming = shifts.filter((s) => s.state === 'Published' && s.end > now)
  return (
    <>
      <div className="clock-row spread">
        <h2>Schedule Management</h2>
        <div className="clock-row">
          <Link className="primary" to="/schedule/create">
            Create Shift
          </Link>
          <Link className="secondary" to="/schedule/recurring">
            Create Recurring Shift
          </Link>
        </div>
      </div>
      <div className="clock-row">
        {Object.entries({
          coverage: 'Coverage Overview',
          calendar: 'Manage shifts',
          templates: 'Shift Templates',
          unclaimed: 'Unclaimed Shifts',
          short: 'Staffing Shortages',
          people: 'Partner Availability',
          attendance: 'Attendance Review',
          settings: 'Scheduling Settings',
        }).map(([key, label]) => (
          <Link
            key={key}
            className={(id ?? 'coverage') === key ? 'primary' : 'secondary'}
            to={'/schedule/manage/' + key}
          >
            {label}
          </Link>
        ))}
        <Link className="text-btn" to="/schedule/requests">
          Shift Requests
        </Link>
        <Link className="text-btn" to="/schedule/exchanges">
          Exchange Requests
        </Link>
      </div>
      {id === 'settings' ? (
        <Settings key={version} />
      ) : id === 'templates' ? (
        <Templates />
      ) : id === 'people' ? (
        <Roster />
      ) : id === 'attendance' ? (
        <Reviews />
      ) : id === 'calendar' ? (
        <Calendar manage />
      ) : id === 'unclaimed' || id === 'short' ? (
        <Cards
          manage
          rows={upcoming.filter((s) =>
            id === 'unclaimed' ? !claimed(s).length : independent(s) < s.minimum,
          )}
        />
      ) : (
        <>
          <Coverage />
          <Calendar manage />
        </>
      )}
    </>
  )
}
