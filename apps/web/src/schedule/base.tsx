import { independent } from '../../../../packages/shared/schedule'
import { WorkInfo, Reopen } from '../training/Work'
import { createContext, useContext, useState } from 'react'
import { Link } from 'react-router-dom'
import { Clock3, MapPin, UsersRound } from 'lucide-react'
import {
  assigned,
  claimed,
  coverage,
  remaining,
  eligibility,
  scheduled,
  attendance,
  type Assignment,
  type Shift,
  type Definition,
} from '../../../../packages/shared/schedule'
import { zoned } from '../../../../packages/shared/time'
import { useTime, stamp, lengthOf } from '../time/state'

export const Feedback = createContext((_message: string) => {})
export function useSchedule() {
  const t = useTime(),
    {
      data: { schedule, zone, now, members },
      me,
    } = t
  const feedback = useContext(Feedback)
  const send = async (command: object, message = 'Schedule updated') => {
    feedback('')
    const ok = await t.run({ action: 'schedule', command })
    if (ok) feedback(message)
    return ok
  }
  const own = assigned(schedule.shifts, me.id)
  const people = members.filter((m) => m.status === 'ACTIVE')
  return { ...t, ...schedule, people, own, send, zone, now, admin: me.role !== 'PARTNER' }
}
export const fmt = (time: number, zone: string) =>
  new Date(time).toLocaleString('en-US', {
    timeZone: zone,
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    timeZoneName: 'short',
  })
export const ref = ({ id, version }: { id: string; version: number }) => ({ id, version })
export const local = (ms: number, zone: string) =>
  zoned(ms, zone).toPlainDateTime().toString({ smallestUnit: 'minute' })
export const detailsOf = (s: Definition): Definition => {
  const {
    title,
    start,
    end,
    location,
    description,
    minimum,
    capacity,
    mode,
    categories,
    responsibilities,
    instructions,
    equipment,
    notes,
    opens,
    deadline,
    flexible,
  } = s
  return {
    title,
    access: s.access,
    procedure: s.procedure,
    start,
    end,
    location,
    description,
    minimum,
    capacity,
    mode,
    categories,
    responsibilities,
    instructions,
    equipment,
    notes,
    opens,
    deadline,
    flexible,
  }
}
export function Details({ s }: { s: Definition }) {
  const { zone, data } = useSchedule()
  return (
    <div className="time-stack">
      <div>
        <b>
          {stamp(s.start, zone)} – {stamp(s.end, zone)}
        </b>
        <p>
          {lengthOf(s.end - s.start)} · {s.flexible ? 'Flexible work window' : 'Scheduled shift'} ·{' '}
          {s.mode} {s.location}
        </p>
      </div>
      <p>
        {s.categories.map((id) => data.categories.find((c) => c.id === id)?.name).join(' · ')}
        <br />
        {s.responsibilities}
      </p>
      {s.description && <p>{s.description}</p>}
      {s.instructions && <p>Instructions · {s.instructions}</p>}
      {s.equipment && <p>Equipment · {s.equipment}</p>}
      {s.notes && <p>Shift notes · {s.notes}</p>}
      <p>
        Desired staffing {s.minimum} · Capacity {s.capacity}
        <br />
        Claims {s.opens ? 'open ' + fmt(s.opens, zone) : 'open on publication'} until{' '}
        {fmt(s.deadline ?? s.end, zone)}
      </p>
    </div>
  )
}

function Commitment({ s, a }: { s: Shift; a: Assignment }) {
  const { send, busy, now, policy, me, people, shifts, zone, exchanges } = useSchedule()
  const [text, explain] = useState(''),
    [user, choose] = useState(''),
    [swap, pick] = useState('')
  const open = exchanges.some((e) => e.offeredId === a.id && ['Offered', 'Review'].includes(e.state))
  if (a.state !== 'Claimed' || s.end <= now) return null
  return (
    <div className="clock-row">
      <details>
        <summary>Release shift</summary>
        <div className="time-stack time-block">
          <p>
            {s.start <= now
              ? 'Already started. Management will review this release. Stop your timer separately.'
              : s.start - now < policy.notice * 3600000
                ? 'Late release · You can still release this position.'
                : 'This position will reopen.'}{' '}
            No financial penalty.
          </p>
          <label>
            Optional private explanation for management
            <textarea value={text} maxLength={1000} onChange={(e) => explain(e.target.value)} />
          </label>
          <button
            className="secondary"
            disabled={busy}
            onClick={() => send({ op: 'release', ...ref(a), text }, 'Shift released')}
          >
            Confirm release
          </button>
        </div>
      </details>
      {open ? (
        <Link className="text-btn" to="/schedule/exchanges">
          View exchange
        </Link>
      ) : (
        s.start > now && (
          <details>
            <summary>Offer exchange</summary>
            <div className="time-block time-stack">
              <label>
                Offer to
                <select
                  value={user}
                  onChange={(e) => {
                    choose(e.target.value)
                    pick('')
                  }}
                >
                  <option value="">Everyone eligible</option>
                  {people
                    .filter((p) => p.id !== me.id && !claimed(s).some((a) => a.userId === p.id))
                    .map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                </select>
              </label>
              {user && (
                <label>
                  In return
                  <select value={swap} onChange={(e) => pick(e.target.value)}>
                    <option value="">No return shift</option>
                    {assigned(shifts, user)
                      .filter((o) => o.start > now && o.id !== s.id)
                      .map((o) => (
                        <option key={o.id} value={claimed(o).find((v) => v.userId === user)!.id}>
                          {o.title} · {fmt(o.start, zone)}
                        </option>
                      ))}
                  </select>
                </label>
              )}
              <p>Your assignment stays in place until the exchange completes.</p>
              <button
                className="secondary"
                disabled={busy}
                onClick={() =>
                  send(
                    { op: 'offer', ...ref(a), user: user || null, swap: swap || null },
                    'Exchange offered',
                  )
                }
              >
                Send offer
              </button>
            </div>
          </details>
        )
      )}
    </div>
  )
}
export function Attendance({ a, review = false }: { a: Assignment; review?: boolean }) {
  const { now, data, zone, send, busy } = useSchedule()
  const [text, explain] = useState(''),
    [status, pick] = useState('Completed')
  const t = attendance(a, data.entries, now, data.schedule.policy.late)
  const delta = (n: number | null) => (n === null ? '—' : (n > 0 ? '+' : '') + lengthOf(n))
  return (
    <div className="time-block time-stack">
      <b>
        {a.name} · {t.status}
        {a.state !== 'Claimed' && a.resolution ? ' · Reviewed as ' + a.resolution : ''}
      </b>
      <p>
        Scheduled {lengthOf(a.end - a.start)} · Recorded {lengthOf(t.actual)} · Accepted{' '}
        {lengthOf(t.accepted)} · Pending {lengthOf(t.waiting)}
        <br />
        Arrival {delta(t.arrival)} · Departure {delta(t.departure)}
      </p>
      {a.closedAt && (
        <p>
          {a.state} · {stamp(a.closedAt, zone)} {a.late && '· Late'}{' '}
          {a.noticeMs !== null && '· Notice ' + lengthOf(a.noticeMs) + ' · ' + a.remaining + ' open'}{' '}
          {a.explanation}
        </p>
      )}
      {a.reviews.map((r, i) => (
        <p key={i}>
          {r.name} · {stamp(r.at, zone)} · {r.text}
        </p>
      ))}
      {data.entries
        .filter((r) => r.link?.assignmentId === a.id)
        .map((r) => (
          <Link className="text-btn" key={r.id} to={'/time/entry/' + r.id}>
            {r.state} · {stamp(r.start, zone)} {r.link?.variance}
          </Link>
        ))}
      {review &&
        a.end <= now &&
        (t.pending ? (
          <Link className="text-btn" to="/time/review">
            Resolve time first
          </Link>
        ) : (
          <details>
            <summary>Resolve attendance</summary>
            <form
              onSubmit={(e) => {
                e.preventDefault()
                void send(
                  { op: 'attendance', ...ref(a), status, text },
                  'Attendance decision saved',
                ).then((ok) => {
                  if (ok) explain('')
                })
              }}
            >
              <label>
                Attendance decision
                <select value={status} onChange={(e) => pick(e.target.value)}>
                  {['Completed', 'Partially completed', 'Missed', 'Needs review'].map((v) => (
                    <option key={v}>{v}</option>
                  ))}
                </select>
              </label>
              <label>
                Document the decision
                <textarea
                  required
                  value={text}
                  maxLength={1000}
                  onChange={(e) => explain(e.target.value)}
                />
              </label>
              <button className="primary" disabled={busy}>
                Save decision
              </button>
            </form>
          </details>
        ))}
    </div>
  )
}
export function Card({
  s,
  manage = false,
  open = false,
}: {
  s: Shift
  manage?: boolean
  open?: boolean
}) {
  const { me, own, policy, now, zone, send, busy, people, admin, data } = useSchedule()
  const [confirming, confirm] = useState(false),
    [invite, pick] = useState('')
  const mine = s.assignments.filter((a) => a.userId === me.id)
  const duties = data.tasks.rows.filter((t) => t.shiftId === s.id && t.state !== 'Cancelled')
  const commitment = mine.find((a) => a.state === 'Claimed')
  const issues = eligibility(s, me.id, own, policy, now)
  const [slot, pickSlot] = useState(0)
  const gates = data.training.gates[s.id]
  if (gates && !gates.some((g) => g.allowed && g.open) && !issues.length)
    issues.push('Check the requirements for these positions.')
  const time = scheduled(own, { from: now, until: Infinity })
  const day = zoned(s.start, zone)
  const live = s.state === 'Published' && s.end > now
  const attendanceStates =
    admin && s.end <= now
      ? claimed(s).map((a) => attendance(a, data.entries, now, data.schedule.policy.late).status)
      : []
  const outcome = !attendanceStates.length
    ? 'Ended'
    : attendanceStates.includes('Needs review')
      ? 'Needs review'
      : attendanceStates.every((v) => v === 'Completed')
        ? 'Completed'
        : attendanceStates.every((v) => v === 'Missed')
          ? 'Missed'
          : 'Partially completed'
  const status =
    s.state !== 'Published'
      ? s.state
      : s.end <= now
        ? outcome
        : s.start <= now
          ? 'In progress'
          : commitment
            ? 'Claimed'
            : coverage(s)
  const action = (op: string) => send({ op, ...ref(s) }, 'Shift updated')
  return (
    <article
      className={'panel shift-card time-stack' + (commitment ? ' booked' : '')}
      aria-label={s.title}
    >
      <div className="shift-heading">
        <div className="date-square">
          <small>{day.toLocaleString('en-US', { month: 'short' })}</small>
          <strong>{day.day}</strong>
        </div>
        <div>
          <small>
            Shift · {status} {live && s.minimum > independent(s) ? ' · Below minimum' : ''}
            {s.seriesId ? ' · Recurring' : ''}
          </small>
          <h3>
            <Link to={'/schedule/shift/' + s.id}>{s.title}</Link>
          </h3>
          <p>
            {fmt(s.start, zone)} – {fmt(s.end, zone)}
          </p>
        </div>
      </div>
      <div className="shift-meta">
        <span>
          <Clock3 />
          {lengthOf(s.end - s.start)}
        </span>
        <span>
          <MapPin />
          {s.mode} {s.location}
        </span>
        <span>
          <UsersRound />
          {live
            ? remaining(s) + ' of ' + s.capacity + ' open'
            : claimed(s).length + ' of ' + s.capacity + ' staffed'}
        </span>
      </div>
      <div>
        <b>{s.labels.join(' · ')}</b>
        <p>{s.responsibilities}</p>
        {s.equipment && <p>Bring · {s.equipment}</p>}
        {s.instructions && <p>{s.instructions}</p>}
        <p>
          {claimed(s)
            .map((a) =>
              admin || a.userId === me.id
                ? a.name + ' · ' + attendance(a, data.entries, now, policy.late).status
                : a.name,
            )
            .join(', ') || 'No one assigned'}
        </p>
      </div>
      {(commitment || admin || mine.some((a) => a.state === 'Cancelled' && s.state === 'Cancelled')) &&
        s.state !== 'Draft' && (
          <Link className="text-btn" to={'/messages/shift/' + s.id}>
            Discuss this shift
          </Link>
        )}
      {(duties.length > 0 || admin) && (
        <div className="clock-row">
          <Link className="text-btn" to={'/tasks/shift/' + s.id}>
            Shift tasks · {duties.filter((t) => t.state === 'Completed').length} / {duties.length} done
          </Link>
          {admin && s.state === 'Published' && (
            <Link className="text-btn" to={'/tasks/new/' + s.id}>
              Add task
            </Link>
          )}
        </div>
      )}
      {s.priority === me.id && s.start > now && (
        <div className="time-tip">
          First offer to you. Open to everyone at start.
          <button className="secondary" disabled={busy} onClick={() => action('pass')}>
            Pass to team
          </button>
        </div>
      )}
      <WorkInfo d={s} slot={slot} pick={pickSlot} />
      {live && s.deadline && <small>Claim by {fmt(s.deadline, zone)}</small>}
      {live &&
        !commitment &&
        (issues.length ? (
          <p>
            {issues.join(' · ')}
            {s.opens && s.opens > now ? ' · ' + fmt(s.opens, zone) : ''}
          </p>
        ) : confirming ? (
          <div className="time-tip">
            <Details s={s} />
            <Link className="resource-link" to={'/inventory?shift=' + s.id}>
              Equipment and reservations
            </Link>
            <b>Remaining scheduled hours</b>
            <p>
              Now {lengthOf(time)} · After claim {lengthOf(time + s.end - Math.max(now, s.start))}
            </p>
            <p>No conflicts. You choose whether to participate.</p>
            <div className="clock-row">
              <button
                disabled={busy}
                className="primary"
                onClick={() =>
                  send(
                    { op: 'claim', slot: slot || undefined, ...ref(s) },
                    'Shift claimed · Added to My Schedule',
                  ).then((ok) => {
                    if (ok) confirm(false)
                  })
                }
              >
                Confirm claim
              </button>
              <button className="secondary" onClick={() => confirm(false)}>
                Back
              </button>
            </div>
          </div>
        ) : (
          <button className="primary" onClick={() => confirm(true)}>
            Claim Shift
          </button>
        ))}
      {commitment && <Commitment s={s} a={commitment} />}
      <details open={open || undefined}>
        <summary>Shift details{mine.length ? ' & attendance' : ''}</summary>
        <Details s={s} />
        <Link className="resource-link" to={'/inventory?shift=' + s.id}>
          Equipment and reservations
        </Link>
        <p>Created by {s.creator}</p>
        {mine.map((a) => (
          <Attendance key={a.id} a={a} />
        ))}
      </details>
      {admin && (manage || open) && (
        <div className="clock-row">
          {s.start > now && s.state !== 'Cancelled' && (
            <Link className="text-btn" to={'/schedule/edit/' + s.id}>
              Edit shift
            </Link>
          )}
          <Link className="text-btn" to={'/schedule/copy/' + s.id}>
            Duplicate
          </Link>
          {s.state === 'Draft' && s.start > now && (
            <button className="secondary" disabled={busy} onClick={() => action('publish')}>
              Publish shift
            </button>
          )}
          {s.state === 'Cancelled' && s.start > now && <Reopen s={s} submit={send} />}
          {s.state !== 'Cancelled' && s.end > now && (
            <button
              className="secondary"
              disabled={busy}
              onClick={() => {
                if (window.confirm('Cancel this shift and notify participants?')) void action('cancel')
              }}
            >
              Cancel shift
            </button>
          )}
          {live && remaining(s) > 0 && (
            <details>
              <summary>Invite partner</summary>
              <label>
                Voluntary invitation
                <select value={invite} onChange={(e) => pick(e.target.value)}>
                  <option value="">Choose partner</option>
                  {people
                    .filter((m) => !claimed(s).some((a) => a.userId === m.id))
                    .map((p) => (
                      <option value={p.id} key={p.id}>
                        {p.name}
                      </option>
                    ))}
                </select>
              </label>
              <button
                className="secondary"
                disabled={busy || !invite}
                onClick={() => send({ op: 'invite', ...ref(s), user: invite }, 'Invitation sent')}
              >
                Send invitation
              </button>
            </details>
          )}
        </div>
      )}
    </article>
  )
}
export function Cards({ rows, manage = false }: { rows: Shift[]; manage?: boolean }) {
  const [count, more] = useState(12)
  return rows.length ? (
    <>
      <div className="shift-grid">
        {rows.slice(0, count).map((s) => (
          <Card key={s.id} s={s} manage={manage} />
        ))}
      </div>
      {count < rows.length && (
        <button className="secondary" onClick={() => more(count + 12)}>
          Show more shifts ({rows.length - count})
        </button>
      )}
    </>
  ) : (
    <p className="time-block">No shifts here yet. Try a different date or filter.</p>
  )
}
