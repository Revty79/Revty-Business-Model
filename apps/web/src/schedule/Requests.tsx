import { useState } from 'react'
import { Link } from 'react-router-dom'
import {
  restrictions,
  assigned,
  initialPreferences,
  modes,
  type Preferences,
  type ScheduleData,
} from '../../../../packages/shared/schedule'
import { Days, Categories, Editor } from './Editor'
import { useSchedule, Details, ref, fmt } from './base'

export function Availability() {
  const { availability, me, send, busy } = useSchedule()
  const [p, set] = useState<Preferences>(
    availability.find((v) => v.userId === me.id)?.data ?? initialPreferences,
  )
  const dates = (k: 'available' | 'unavailable', label: string) => (
    <div>
      <label>
        {label}
        <input
          type="date"
          value=""
          onChange={(e) => {
            if (e.target.value) set({ ...p, [k]: [...new Set([...p[k], e.target.value])].sort() })
          }}
        />
      </label>
      <div className="clock-row">
        {p[k].map((day) => (
          <button
            type="button"
            className="secondary"
            key={day}
            onClick={() => set({ ...p, [k]: p[k].filter((v) => v !== day) })}
          >
            {day} ×
          </button>
        ))}
      </div>
    </div>
  )
  const tick = (k: 'news' | 'offers' | 'upcoming', label: string) => (
    <label className="tick">
      <input type="checkbox" checked={p[k]} onChange={() => set({ ...p, [k]: !p[k] })} />
      {label}
    </label>
  )
  return (
    <details className="panel">
      <summary>My availability & notifications</summary>
      <form
        onSubmit={(e) => {
          e.preventDefault()
          void send({ op: 'availability', data: p }, 'Preferences saved')
        }}
      >
        <p>Optional. Management can use this to invite you. Nothing is assigned automatically.</p>
        <fieldset>
          <legend>Available weekdays</legend>
          <Days values={p.days} set={(days) => set({ ...p, days })} />
        </fieldset>
        <label>
          Preferred working windows
          <input
            value={p.windows}
            maxLength={120}
            placeholder="Mornings 9–12, Friday evenings"
            onChange={(e) => set({ ...p, windows: e.target.value })}
          />
        </label>
        <div className="time-pair">
          {dates('available', 'Add available date')}
          {dates('unavailable', 'Add unavailable date')}
        </div>
        <fieldset>
          <legend>Preferred categories</legend>
          <Categories values={p.categories} set={(categories) => set({ ...p, categories })} />
        </fieldset>
        <label>
          Preferred setting
          <select
            value={p.mode}
            onChange={(e) => set({ ...p, mode: e.target.value as Preferences['mode'] })}
          >
            {['Any', ...modes].map((v) => (
              <option key={v}>{v}</option>
            ))}
          </select>
        </label>
        <fieldset>
          <legend>Optional notifications</legend>
          {tick('news', 'New shifts')}
          {tick('offers', 'Team exchange offers')}
          {tick('upcoming', 'One-hour reminders')}
        </fieldset>
        <p>Direct decisions and changes to your shifts always reach you.</p>
        <button className="primary" disabled={busy}>
          Save preferences
        </button>
      </form>
    </details>
  )
}
function Proposal({ p }: { p: ScheduleData['proposals'][number] }) {
  const { person, me, send, busy, admin, zone } = useSchedule()
  const [text, set] = useState(''),
    [edit, show] = useState(false)
  const decide = (decision: string, label = decision) => (
    <button
      className="secondary"
      disabled={busy || (!text.trim() && ['Reply', 'Clarify', 'Reject'].includes(decision))}
      onClick={() =>
        send({ op: 'respond', ...ref(p), decision, text }, 'Decision saved').then((ok) => {
          if (ok) set('')
        })
      }
    >
      {label}
    </button>
  )
  const pending = ['Pending', 'Confirmed'].includes(p.state)
  return (
    <article className="panel time-stack">
      <h3>
        {p.data.title} · {p.state}
      </h3>
      <p>
        {person(p.userId)?.name} · {p.benefit}
      </p>
      <Details s={p.data} />
      {p.history.map((h, i) => (
        <p key={i}>
          {fmt(h.at, zone)} · {h.action.slice(9).toLowerCase()} {h.text}
        </p>
      ))}
      {p.shiftId ? (
        <Link className="text-btn" to={'/schedule/shift/' + p.shiftId}>
          View published shift
        </Link>
      ) : (
        p.state !== 'Rejected' && (
          <>
            {(admin || (p.userId === me.id && p.state === 'Clarification')) && (
              <label>
                Reply or explain a decision
                <textarea value={text} maxLength={1000} onChange={(e) => set(e.target.value)} />
              </label>
            )}
            <div className="clock-row">
              {p.userId === me.id &&
                (p.state === 'Clarification'
                  ? decide('Reply', 'Send clarification')
                  : p.state === 'Confirmation'
                    ? decide('Confirm', 'Confirm changes')
                    : null)}
              {admin && (
                <>
                  {pending && (
                    <>
                      {decide('Approve')}
                      {decide('Clarify', 'Ask for clarification')}
                      <button className="secondary" onClick={() => show(!edit)}>
                        Modify proposal
                      </button>
                    </>
                  )}
                  {p.state === 'Approved' && (
                    <>
                      {decide('First', 'Offer to requester first')}
                      {decide('Publish', 'Publish openly')}
                    </>
                  )}
                  {decide('Reject')}
                </>
              )}
            </div>
            {edit && pending && <Editor request={p} />}
          </>
        )
      )}
    </article>
  )
}
export function Requests() {
  const { proposals } = useSchedule()
  return (
    <>
      <div className="clock-row spread">
        <h2>Shift Requests</h2>
        <Link className="primary" to="/schedule/propose">
          Propose a shift
        </Link>
      </div>
      {proposals.length ? (
        proposals.map((p) => <Proposal p={p} key={p.id + '-' + p.version} />)
      ) : (
        <p>No additional work requests yet.</p>
      )}
    </>
  )
}
function Exchange({ offer: e }: { offer: ScheduleData['exchanges'][number] }) {
  const { shifts, person, me, send, busy, admin, policy, now, zone } = useSchedule()
  const find = (id: string) => shifts.find((s) => s.assignments.some((a) => a.id === id))
  const s = find(e.offeredId),
    a = s?.assignments.find((v) => v.id === e.offeredId)
  const b = e.swapId ? find(e.swapId) : null
  const [text, set] = useState('')
  if (!s || !a) return null
  const mine = a.userId === me.id
  const canTake = !mine && (!e.receiver || e.receiver === me.id) && e.state === 'Offered'
  const decide = (decision: string, label = decision) => (
    <button
      className={decision === 'Take' ? 'primary' : 'secondary'}
      disabled={busy}
      onClick={() => send({ op: 'exchange', id: e.id, decision, text }, 'Exchange updated')}
    >
      {label}
    </button>
  )
  const issues = canTake
    ? restrictions(
        s,
        assigned(shifts, me.id).filter((v) => v.id !== b?.id),
        policy,
        now,
      )
    : []
  return (
    <article className="panel time-stack">
      <small>
        {e.state} · {fmt(e.createdAt, zone)}
        {e.decidedAt ? ' → ' + fmt(e.decidedAt, zone) : ''}
      </small>
      <h3>
        {a.name} → {e.receiver ? person(e.receiver)?.name : 'Open to the team'}
      </h3>
      <Link className="text-btn" to={'/schedule/shift/' + s.id}>
        {s.title} · {fmt(s.start, zone)} – {fmt(s.end, zone)}
      </Link>
      {b && (
        <Link className="text-btn" to={'/schedule/shift/' + b.id}>
          In return · {b.title} · {fmt(b.start, zone)} – {fmt(b.end, zone)}
        </Link>
      )}
      {(e.issue || issues.length > 0) && <p>Review required · {e.issue || issues.join(', ')}</p>}
      {e.state === 'Review' && admin && (
        <label>
          Explanation for a policy exception
          <textarea maxLength={1000} value={text} onChange={(e) => set(e.target.value)} />
        </label>
      )}
      <div className="clock-row">
        {canTake && s.start > now && decide('Take', b ? 'Accept swap' : 'Take shift')}
        {e.state === 'Offered' && !mine && e.receiver === me.id && decide('Decline')}
        {['Offered', 'Review'].includes(e.state) &&
          (mine || (e.state === 'Review' && me.id === e.receiver)) &&
          decide('Withdraw')}
        {e.state === 'Review' && admin && (
          <>
            {decide('Approve')}
            {decide('Reject')}
          </>
        )}
      </div>
    </article>
  )
}
export function Exchanges() {
  const { exchanges } = useSchedule()
  return (
    <>
      <h2>Shift Exchanges</h2>
      <p>
        Offer a future shift from My Schedule. Both commitments stay in place until the exchange is
        complete.
      </p>
      {exchanges.length ? (
        exchanges.map((e) => <Exchange key={e.id} offer={e} />)
      ) : (
        <p>No exchange offers yet.</p>
      )}
    </>
  )
}
