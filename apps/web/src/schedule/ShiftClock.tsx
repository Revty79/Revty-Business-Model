import { useState } from 'react'
import { Link } from 'react-router-dom'
import { CalendarDays, Play } from 'lucide-react'
import { assigned, claimed, attendance } from '../../../../packages/shared/schedule'
import { localInstant, type Entry } from '../../../../packages/shared/time'
import { stamp, refOf, useTime } from '../time/state'

export function ShiftClock({ row, now }: { row?: Entry; now: number }) {
  const {
    data: {
      training,
      schedule: { shifts, policy },
      zone,
    },
    me,
    mine: entries,
    run,
    busy,
    offline,
  } = useTime()
  const mine = assigned(shifts, me.id).filter((s) => s.end > now)
  const options = mine.filter((s) => s.start <= now + Math.max(policy.early, 120) * 60000)
  const own = (s: (typeof shifts)[number]) => claimed(s).find((a) => a.userId === me.id)!
  const [selected, pick] = useState('')
  const automatic = options.filter((s) => s.start <= now + policy.early * 60000)
  const current =
    options.find((o) => o.id === selected) ?? (automatic.length === 1 ? automatic[0] : undefined)
  const linked = shifts.find((s) => s.assignments.some((a) => a.id === row?.link?.assignmentId))
  const s = linked ?? current ?? mine[0]
  const [summary, describe] = useState('')
  const [answer, choose] = useState(''),
    [text, set] = useState(''),
    [end, change] = useState(''),
    [error, warn] = useState('')
  const clock = (assignment: string | null) => run({ action: 'in', assignment })
  const respond = (action: string) => {
    if (!row) return
    try {
      const instant = action === 'Earlier' ? localInstant(end, zone) : undefined
      void run({
        action: 'shiftEnd',
        ...refOf(row),
        answer: action,
        text,
        end: instant,
        summary: action === 'Earlier' ? summary : undefined,
      }).then((ok) => {
        if (ok) choose('')
      })
    } catch {
      warn('Choose a valid, unambiguous business time.')
    }
  }
  if (!s && !row)
    return (
      <button className="primary" disabled={busy || offline} onClick={() => clock(null)}>
        <Play size={20} />
        Clock In
      </button>
    )
  if (!row)
    return (
      <div className="time-stack">
        {s && (
          <Link className="time-tip" to={'/schedule/shift/' + s.id}>
            <b>
              {training.gates[s.id]?.some((g) => g.mine && !g.allowed) && (
                <strong>
                  Check coverage with management before restricted duties. Record actual time.
                </strong>
              )}
              <CalendarDays size={16} /> {s.start > now ? 'Up next' : 'Current shift'} · {s.title}
            </b>
            {stamp(s.start, zone)} – {stamp(s.end, zone)}
            <br />
            {s.responsibilities} · {s.labels.join(', ')}
            <br />
            {attendance(own(s), entries, now, policy.late).status}
          </Link>
        )}
        {s && (
          <Link className="text-btn" to={'/messages/shift/' + s.id}>
            Discuss this shift
          </Link>
        )}
        {options.length > 0 && (!current || options.length > 1 || selected) && (
          <label>
            Clock-in assignment
            <select value={current?.id ?? ''} onChange={(e) => pick(e.target.value)}>
              <option value="">Choose a shift</option>
              {options.map((o) => (
                <option value={o.id} key={o.id}>
                  {o.title} · {stamp(o.start, zone)}
                </option>
              ))}
            </select>
          </label>
        )}
        <div className="clock-row">
          {current && (
            <button
              className="primary"
              disabled={busy || offline}
              onClick={() => clock(own(current).id)}
            >
              Clock In for Shift
            </button>
          )}
          <button
            className={current ? 'secondary' : 'primary'}
            disabled={busy || offline}
            onClick={() => clock(null)}
          >
            {options.length ? 'Clock In · Unscheduled' : 'Clock In'}
          </button>
        </div>
      </div>
    )
  if (!linked)
    return row.link ? (
      <p>Unscheduled work · Explain at clock-out for independent review.</p>
    ) : s ? (
      <Link to={'/schedule/shift/' + s.id}>
        Next shift · {s.title} · {stamp(s.start, zone)}
      </Link>
    ) : null
  const link = row.link!
  return (
    <div className="time-tip">
      <Link to={'/schedule/shift/' + linked.id}>
        <b>
          {linked.title} · {linked.labels.join(', ')}
        </b>
      </Link>
      <Link className="text-btn" to={'/messages/shift/' + linked.id}>
        Discuss this shift
      </Link>
      <p>
        {stamp(linked.start, zone)} – {stamp(linked.end, zone)} · {linked.responsibilities}
      </p>
      {linked.assignments.find((a) => a.id === link.assignmentId)?.state !== 'Claimed' && (
        <b>Assignment ended. The clock is still running. Review your recorded time.</b>
      )}
      {link.variance && <b>{link.variance} · Review required</b>}
      {now >= linked.end - policy.reminder * 60000 && (
        <>
          <b>
            {now < linked.end ? 'Your shift ends soon.' : 'Scheduled end reached.'} Your timer is still
            running.
          </b>
          {link.marker && (
            <p>
              Provisional end saved for review. No time has been removed. Confirm your actual hours when
              you stop.
            </p>
          )}
          {link.continuedAt && (
            <p>Continued work confirmed. {link.extension && 'Extension sent for review.'}</p>
          )}
          <div className="clock-row">
            {!link.continuedAt && (
              <button className="secondary" disabled={busy} onClick={() => respond('Continue')}>
                Continue Working
              </button>
            )}
            {!link.extension && (
              <button className="secondary" onClick={() => choose('Extension')}>
                Request Extension
              </button>
            )}
            <button className="secondary" onClick={() => choose('Earlier')}>
              Report Earlier Departure
            </button>
          </div>
          {answer && (
            <form
              onSubmit={(e) => {
                e.preventDefault()
                respond(answer)
              }}
            >
              {answer === 'Earlier' && (
                <label>
                  Actual departure · {zone}
                  <input
                    type="datetime-local"
                    required
                    value={end}
                    onChange={(e) => change(e.target.value)}
                  />
                </label>
              )}
              {answer === 'Earlier' && (
                <label>
                  Work summary · Shared after acceptance
                  <textarea
                    value={summary}
                    onChange={(e) => describe(e.target.value)}
                    maxLength={4000}
                    required
                  />
                </label>
              )}
              <label>
                {answer === 'Earlier'
                  ? 'Private explanation for the earlier departure'
                  : 'Explain additional work'}
                <textarea required maxLength={1000} value={text} onChange={(e) => set(e.target.value)} />
              </label>
              {error && <p role="alert">{error}</p>}
              <button disabled={busy} className="primary">
                {answer === 'Earlier' ? 'Stop and submit correction' : 'Send extension request'}
              </button>
            </form>
          )}
        </>
      )}
    </div>
  )
}
