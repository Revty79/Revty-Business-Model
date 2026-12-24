import { useMemo, useState } from 'react'
import { Link, NavLink, useParams, useLocation } from 'react-router-dom'
import { Temporal } from '@js-temporal/polyfill'
import { ArrowLeft, ArrowRight, Plus } from 'lucide-react'
import { roleLabel } from '../../../../packages/shared'
import {
  dayOf,
  duration,
  openRequest,
  participation,
  percent,
  periods,
  range,
  totals,
  workingDays,
  type Entry,
} from '../../../../packages/shared/time'
import { lengthOf, Measures, stamp, statusOf, useNow, useTime } from './state'
import { Clock } from './Clock'
import { RecordCard } from './Record'
import { EntryForm } from './EntryForm'
import { TimeSettings } from './TimeSettings'

function Month({ month, change }: { month: string; change: (s: string) => void }) {
  const selected = Temporal.PlainYearMonth.from(month)
  return (
    <div className="clock-row month-nav">
      <button
        className="secondary"
        aria-label="Previous month"
        onClick={() => change(String(selected.subtract({ months: 1 })))}
      >
        <ArrowLeft size={18} />
      </button>
      <input
        type="month"
        aria-label="Reporting month"
        value={month}
        onChange={(e) => {
          if (/^\d{4}-\d{2}$/.test(e.target.value)) change(e.target.value)
        }}
      />
      <button
        className="secondary"
        aria-label="Next month"
        onClick={() => change(String(selected.add({ months: 1 })))}
      >
        <ArrowRight size={18} />
      </button>
    </div>
  )
}
function Overview({ team = false }: { team?: boolean }) {
  const { data, me, mine, person } = useTime()
  const now = useNow(),
    { zone } = data
  const [selected, select] = useState('')
  const month = selected || dayOf(now, zone).slice(0, 7)
  const w = periods(now, zone, month)
  const people = participation(data, w.month, now)
  const self = people.find((m) => m.id === me.id)!
  const days = useMemo(() => workingDays(mine, w.month, zone), [data, month])
  const matches = (r: Entry) => r.start < w.month.until && (r.end ?? now) > w.month.from
  const activities = mine
    .filter(matches)
    .flatMap((r) => r.activities.filter((a) => a.done))
    .slice(0, 5)
  const outstanding = data.entries.filter(
    (r) =>
      r.requests.some(
        (q) =>
          openRequest(q) && (q.canDecide || q.canOverride || q.actorId === me.id || r.userId === me.id),
      ) ||
      (r.userId === me.id && r.state === 'Summary required') ||
      r.disputes.some((d) => d.state !== 'Resolved'),
  )
  return (
    <>
      {!team && <Clock />}
      <section className="panel time-stack">
        <div className="clock-row spread">
          <h2>{team ? 'Team activity' : 'My participation'}</h2>
          <Month month={month} change={select} />
        </div>
        <div className="time-pair">
          <div className="time-block">
            <small>Confirmed · accepted minutes</small>
            <h2>{percent(self.share)}</h2>
            <progress aria-label="Confirmed participation" max={100} value={self.share ?? 0} />
            <p>
              {lengthOf(self.confirmed * 60000)} of {lengthOf(self.combined * 60000)} team time
            </p>
          </div>
          <div className="time-block">
            <small>Projected · with live work</small>
            <h2>{percent(self.projection)}</h2>
            <progress aria-label="Projected participation" max={100} value={self.projection ?? 0} />
            <p>
              {lengthOf(self.estimated)} of {lengthOf(self.projected)} team time
            </p>
          </div>
        </div>
        <p>
          Each person’s accepted time rounds once per month to the nearest minute. Projections add live
          work for everyone, excluding pauses and unreconciled timers. A dash means no qualifying time.
        </p>
        {!team && (
          <>
            <Measures
              items={[
                ['Working days', days],
                ['Average per day', days ? lengthOf(self.accepted / days) : '—'],
                ['Pending', lengthOf(self.pending)],
                ['Conflicting (already counted)', lengthOf(self.conflicting)],
                ['Active in month', lengthOf(self.active)],
              ]}
            />
            <h3>Recent accomplishments</h3>
            {activities.length ? (
              activities.map((a) => (
                <p key={a.id}>
                  {a.label} · {a.text}
                </p>
              ))
            ) : (
              <p>No completed activities in this month.</p>
            )}
          </>
        )}
      </section>
      {!team && (
        <>
          <h2>Open items · {outstanding.length}</h2>
          {!outstanding.length && <p>No outstanding corrections, concerns or reviews.</p>}
          {outstanding.map((r) => (
            <Link key={r.id} className="panel time-open" to={'/time/entry/' + r.id}>
              <div>
                <b>
                  {person(r.userId).name} · {stamp(r.start, zone)}
                </b>
                <p>
                  {r.requests.find(openRequest)?.kind ?? statusOf(r)} ·{' '}
                  {r.disputes.some((d) => d.state !== 'Resolved')
                    ? 'Disputed'
                    : (r.requests.find(openRequest)?.state ?? 'Complete summary')}
                </p>
              </div>
              <ArrowRight size={18} />
            </Link>
          ))}
        </>
      )}
      {team && (
        <>
          <p>
            Today, this week and live status are current. Monthly figures and records follow the selected
            month. Expand a name to check the accepted sessions.
          </p>
          {people
            .filter((p) => p.status === 'ACTIVE' || p.accepted > 0)
            .map((p) => {
              const rows = data.entries.filter((r) => r.userId === p.id)
              const active = rows.find((r) => r.end === null)
              const accepted = rows.filter((r) => r.state === 'Accepted' && matches(r))
              return (
                <details className="panel time-person" key={p.id}>
                  <summary>
                    <div className="clock-row spread">
                      <b>
                        {p.name} · {roleLabel[p.role]}
                      </b>
                      <span className="time-status">
                        {active
                          ? statusOf(active) + ' · ' + lengthOf(duration(active, now).net, true)
                          : p.status === 'ACTIVE'
                            ? 'Clocked out'
                            : 'Past participation'}
                      </span>
                    </div>
                    <Measures
                      items={[
                        ['Today', lengthOf(totals(rows, w.day, now).accepted)],
                        ['This week', lengthOf(totals(rows, w.week, now).accepted)],
                        [month, lengthOf(p.confirmed * 60000)],
                        ['Confirmed', percent(p.share)],
                        ['Projected', percent(p.projection)],
                      ]}
                    />
                  </summary>
                  <div className="time-stack">
                    {accepted.length ? (
                      accepted.map((r) => <RecordCard key={r.id} row={r} now={now} />)
                    ) : (
                      <p>No accepted sessions this month.</p>
                    )}
                  </div>
                </details>
              )
            })}
          <Link className="secondary" to="/time/overrides">
            View owner override history
          </Link>
        </>
      )}
    </>
  )
}
const inDispute = (r: Entry) => r.disputes.some((d) => d.state !== 'Resolved')
function History({ review = false }: { review?: boolean }) {
  const { data, me } = useTime(),
    now = useNow()
  const date = dayOf(now, data.zone)
  const [scope, choose] = useState(review ? 'All dates' : 'This month')
  const [month, setMonth] = useState(date.slice(0, 7))
  const [first, from] = useState(date.slice(0, 7) + '-01'),
    [last, until] = useState(date)
  const [type, kind] = useState('All types'),
    [status, filter] = useState(review ? 'Open items' : 'All statuses')
  const [who, person] = useState(review ? '' : me.id)
  const w = periods(now, data.zone, month)
  const { state } = useLocation()
  const window =
    scope === 'All dates'
      ? { from: 0, until: Infinity }
      : scope === 'Custom range' && first && last
        ? range(first, last, data.zone)
        : scope === 'Today'
          ? w.day
          : scope === 'This week'
            ? w.week
            : scope === 'Previous months'
              ? w.month
              : periods(now, data.zone).month
  const validRange = scope !== 'Custom range' || Boolean(first && last && first <= last)
  const source = data.entries.filter(
    (r) =>
      validRange &&
      (!who || who === r.userId) &&
      (review
        ? r.canReview || r.userId === me.id || r.requests.some((q) => q.actorId === me.id)
        : r.userId === me.id) &&
      r.start < window.until &&
      (r.end ?? now) >= window.from,
  )
  const rows = source.filter((r) => {
    const q = r.requests.find(openRequest)
    const overlap = r.flag === 'Overlap' || !!q?.overlap
    const types = [
      ...r.requests.map((p) => p.kind),
      r.flag,
      ...(r.link?.variance.split(' · ') ?? []),
      ...(r.state === 'Summary required' ? ['Missing summary'] : []),
      ...(r.disputes.length ? ['Dispute'] : []),
      ...(overlap ? ['Overlap'] : []),
    ]
    const open = !!q || r.state === 'Summary required' || inDispute(r) || (r.end === null && !!r.flag)
    return (
      (!review || types.some(Boolean)) &&
      (type === 'All types' || types.includes(type)) &&
      (status === 'All statuses' ||
        (status === 'Open items' && open) ||
        (status === 'Disputed' && inDispute(r)) ||
        statusOf(r) === status ||
        r.requests.some((x) => x.state === status))
    )
  })
  const t = totals(source, window, now)
  return (
    <>
      <section className="panel time-stack">
        <h2>{review ? 'Review center' : 'My time history'}</h2>
        {state?.notice && (
          <p className="time-tip" role="status">
            {state.notice}
          </p>
        )}
        <div className="time-grid">
          {review && (
            <label>
              Partner
              <select value={who} onChange={(e) => person(e.target.value)}>
                <option value="">All eligible</option>
                {data.members.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name}
                  </option>
                ))}
              </select>
            </label>
          )}
          <label>
            Date range
            <select value={scope} onChange={(e) => choose(e.target.value)}>
              {['Today', 'This week', 'This month', 'Previous months', 'Custom range', 'All dates'].map(
                (v) => (
                  <option key={v}>{v}</option>
                ),
              )}
            </select>
          </label>
          {review && (
            <label>
              Request type
              <select value={type} onChange={(e) => kind(e.target.value)}>
                {[
                  'All types',
                  'Manual entry',
                  'Correction',
                  'Voiding',
                  'Missing summary',
                  'Long session',
                  'Reconcile',
                  'Overlap',
                  'Access ended',
                  'Dispute',
                ].map((v) => (
                  <option key={v}>{v}</option>
                ))}
              </select>
            </label>
          )}
          <label>
            Review status
            <select value={status} onChange={(e) => filter(e.target.value)}>
              {[
                'All statuses',
                'Open items',
                'Working',
                'Paused',
                'Summary required',
                'Needs review',
                'Pending',
                'Clarification',
                'Accepted',
                'Disputed',
                'Rejected',
                'Voided',
                'Superseded',
              ].map((v) => (
                <option key={v}>{v}</option>
              ))}
            </select>
          </label>
        </div>
        {scope === 'Previous months' && <Month month={month} change={setMonth} />}
        {scope === 'Custom range' && (
          <div className="time-pair">
            <label>
              First date
              <input type="date" value={first} onChange={(e) => from(e.target.value)} />
            </label>
            <label>
              Last date
              <input type="date" value={last} onChange={(e) => until(e.target.value)} />
            </label>
            {(!first || !last || first > last) && <p className="error">Choose an ordered date range.</p>}
          </div>
        )}
        {!review && (
          <>
            <Measures
              items={[
                ['Accepted', lengthOf(t.accepted)],
                ['Pending', lengthOf(t.pending)],
                ['Conflicting (already counted)', lengthOf(t.conflicting)],
                ['Active', lengthOf(t.active)],
                ['Excluded pauses', lengthOf(t.excluded)],
                ['Of which disputed', lengthOf(t.disputed)],
              ]}
            />
            <p>
              Range totals include only the portion inside these dates. Rows show whole sessions. Status
              filters change the list. Pending counts only unique work. Conflicts are shown separately
              and never added twice. Disputed time remains in its original total. Only accepted work
              contributes to confirmed participation.
            </p>
          </>
        )}
        {review && (
          <p>
            Reconcile forgotten clock-outs with a corrected end time. Each proposal needs an independent
            decision. Open items include your own requests.
          </p>
        )}
      </section>
      {rows.length ? (
        rows.map((r) => <RecordCard key={r.id} row={r} now={now} />)
      ) : (
        <p className="panel">No matching sessions. Try another date range or status.</p>
      )}
    </>
  )
}
function Notices() {
  const { data, run, busy } = useTime()
  return (
    <>
      <div className="clock-row spread">
        <h2>Notifications</h2>
        <button className="secondary" disabled={busy} onClick={() => run({ action: 'read' })}>
          Mark all as read
        </button>
      </div>
      {!data.notices.length && <p>Time updates and reminders will appear here.</p>}
      {data.notices.map((n) => (
        <article key={n.id} className="panel time-stack">
          <small>
            {n.read ? 'Read' : 'Unread'} · {stamp(n.at, data.zone)}
          </small>
          <b>{n.message}</b>
          <div className="clock-row">
            {n.idea ? (
              <Link className="text-btn" to={'/ideas/view/' + n.idea}>
                View idea
              </Link>
            ) : n.training ? (
              <Link className="text-btn" to="/training">
                Open training
              </Link>
            ) : n.task ? (
              <Link className="text-btn" to={'/tasks/item/' + n.task}>
                Open task
              </Link>
            ) : n.chat ? (
              <Link className="text-btn" to={'/messages/' + n.chat}>
                Open Messages
              </Link>
            ) : n.sessionId ? (
              <Link className="text-btn" to={'/time/entry/' + n.sessionId}>
                Open session
              </Link>
            ) : (
              <Link className="text-btn" to={n.schedule ? '/schedule' : '/time'}>
                {n.schedule ? 'Open schedule' : 'My time'}
              </Link>
            )}
            {!n.read && (
              <button
                className="secondary"
                disabled={busy}
                onClick={() => run({ action: 'read', noticeId: n.id })}
              >
                Mark as read
              </button>
            )}
          </div>
        </article>
      ))}
    </>
  )
}
export function Time() {
  const { data, me } = useTime()
  const { tab = '', id } = useParams()
  const row = data.entries.find((r) => r.id === id)
  const manager = me.role !== 'PARTNER',
    review = manager || me.reviewer
  const options = [
    ['', 'Overview'],
    ['history', 'History'],
    ['team', 'Team activity'],
    ...(review ? [['review', 'Review center']] : []),
    ...(manager ? [['settings', 'Settings']] : []),
  ]
  const overrides = data.entries.filter((r) =>
    r.requests.some((q) => q.decisions.some((d) => d.override)),
  )
  return (
    <div className="page time-ui">
      <div className="clock-row spread">
        <h1>Time</h1>
        <Link className="primary" to="/time/manual">
          <Plus size={18} />
          Manual time
        </Link>
      </div>
      <nav aria-label="Time sections" className="time-tabs">
        {options.map(([path, name]) => (
          <NavLink end key={path} to={'/time' + (path ? '/' + path : '')}>
            {name}
          </NavLink>
        ))}
      </nav>
      {tab === '' ? (
        <Overview />
      ) : tab === 'team' ? (
        <Overview team />
      ) : tab === 'history' ? (
        <History key="history" />
      ) : tab === 'review' && review ? (
        <History key="review" review />
      ) : tab === 'notifications' ? (
        <Notices />
      ) : tab === 'manual' ? (
        <EntryForm key="manual" />
      ) : tab === 'correct' && row?.canEdit && row.end ? (
        <EntryForm entry={row} key={id} />
      ) : tab === 'entry' && row ? (
        <RecordCard key={id} row={row} now={data.now} opened />
      ) : tab === 'settings' && manager ? (
        <TimeSettings />
      ) : tab === 'overrides' ? (
        <>
          <h2>Owner override history</h2>
          {overrides.length ? (
            overrides.map((r) => <RecordCard key={r.id} row={r} now={data.now} opened />)
          ) : (
            <p>No overrides recorded.</p>
          )}
        </>
      ) : (
        <p>This record is unavailable for your account.</p>
      )}
    </div>
  )
}
