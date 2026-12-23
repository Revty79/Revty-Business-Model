import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import {
  duration,
  localInstant,
  zoned,
  validSpan,
  type Entry,
  type Span,
} from '../../../../packages/shared/time'
import { useTime, useNow, lengthOf, refOf, stamp } from './state'
import { TaskForm, visibility, type Task } from './Clock'

type Field = { value: string; fold?: 'earlier' | 'later' }
type Interval = { start: Field; end: Field }
function initial(ms: number, zone: string): Field {
  const value = zoned(ms, zone).toPlainDateTime().toString({ smallestUnit: 'millisecond' })
  return { value, fold: localInstant(value, zone, 'earlier') === ms ? 'earlier' : 'later' }
}
function LocalField({
  label,
  field,
  zone,
  change,
}: {
  label: string
  field: Field
  zone: string
  change: (v: Field) => void
}) {
  let ambiguous = false
  try {
    ambiguous = localInstant(field.value, zone, 'earlier') !== localInstant(field.value, zone, 'later')
  } catch {
    /* Invalid or skipped time is handled in the preview. */
  }
  return (
    <div>
      <label>
        {label}
        <input
          required
          type="datetime-local"
          step="0.001"
          value={field.value}
          onChange={(e) => change({ value: e.target.value })}
        />
      </label>
      {ambiguous && (
        <label>
          Repeated hour
          <select
            value={field.fold ?? ''}
            onChange={(e) => change({ ...field, fold: e.target.value as Field['fold'] })}
          >
            <option value="">Select occurrence</option>
            <option value="earlier">First</option>
            <option value="later">Second</option>
          </select>
        </label>
      )}
    </div>
  )
}
export function EntryForm({ entry }: { entry?: Entry }) {
  const { me, data, busy, run, person } = useTime()
  const { zone } = data,
    now = useNow()
  const go = useNavigate()
  const [row] = useState(entry)
  const [who, select] = useState(row?.userId ?? me.id)
  const [times, update] = useState<Interval[]>(() =>
    [row ?? { start: now - 3600000, end: now }, ...(row?.pauses ?? [])].map((t) => ({
      start: initial(t.start, zone),
      end: initial(t.end!, zone),
    })),
  )
  const [work, setWork] = useState(row?.summary ?? '')
  const [reason, explain] = useState('')
  const [tasks, setTasks] = useState<Task[]>([])
  const [voiding, mark] = useState(false)
  let value: Span | undefined
  const parse = (x: Field) => localInstant(x.value, zone, x.fold)
  try {
    const [session, ...pauses] = times.map((t) => ({ start: parse(t.start), end: parse(t.end) }))
    value = { ...session, pauses }
  } catch {
    /* Prompt for a valid wall time. */
  }
  const original = row ? duration(row, now).net : 0
  const proposed = voiding ? 0 : value ? duration(value, now).net : 0
  const valid = voiding || !!(value && validSpan(value, now) && work.trim())
  const change = proposed - original
  const overlap =
    !voiding &&
    value &&
    data.entries.some(
      (r) =>
        r.userId === who &&
        r.id !== row?.id &&
        ['Open', 'Accepted'].includes(r.state) &&
        r.start < value!.end! &&
        (!r.end || r.end > value!.start),
    )
  async function submit() {
    if (!reason.trim() || !valid || busy) return
    const span = { ...value, summary: work }
    if (voiding && !confirm('Request a reviewed void? Accepted time stays in effect until approval.'))
      return
    const ok = await run(
      row
        ? { ...refOf(row), reason, ...(voiding ? { action: 'void' } : { action: 'correct', span }) }
        : { action: 'manual', span, reason, userId: who, activities: tasks },
    )
    if (ok)
      go('/time/history', {
        state: { notice: 'Sent for independent review. Accepted totals stay unchanged until approval.' },
      })
  }
  return (
    <section className="panel time-stack">
      <h2>{row ? 'Request a correction' : 'Add manual time'}</h2>
      <p>
        Use {zone} dates and times. For overnight work, set the end date to the following day.{' '}
        {visibility}
      </p>
      {row ? (
        <>
          <b>
            {person(row.userId).name} · {stamp(row.start, zone)} – {stamp(row.end!, zone)}
          </b>
          <label className="tick">
            <input type="checkbox" checked={voiding} onChange={(e) => mark(e.target.checked)} />
            Request a void for this invalid record
          </label>
          {row.requests.some((r) => ['Pending', 'Clarification'].includes(r.state)) && (
            <p className="time-tip">
              A new request replaces the pending proposal. Its history will remain visible.
            </p>
          )}
        </>
      ) : (
        <label>
          Whose time
          <select value={who} onChange={(e) => select(e.target.value)}>
            {data.members
              .filter(
                (p) =>
                  me.id === p.id ||
                  me.role === 'OWNER' ||
                  (me.role === 'MANAGER' && p.role === 'PARTNER'),
              )
              .map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name} {m.id === me.id ? '(me)' : ''}
                </option>
              ))}
          </select>
        </label>
      )}
      {!voiding && (
        <>
          {times.map((t, i) => (
            <div className="time-block" key={i}>
              <div className="time-pair">
                {(['start', 'end'] as const).map((k) => (
                  <LocalField
                    key={k}
                    zone={zone}
                    label={(i ? 'Pause ' + i + ' ' : 'Work ') + k}
                    field={t[k]}
                    change={(v) => update(times.map((p, j) => (i === j ? { ...p, [k]: v } : p)))}
                  />
                ))}
              </div>
              {!!i && (
                <button className="text-btn" onClick={() => update(times.filter((_, j) => j !== i))}>
                  Remove pause
                </button>
              )}
            </div>
          ))}
          <button className="secondary" onClick={() => update([...times, { ...times[0] }])}>
            Add pause
          </button>
          {!row && (
            <>
              {tasks.map((task, i) => (
                <div key={i} className="clock-row spread">
                  {task.text}{' '}
                  <button className="text-btn" onClick={() => setTasks(tasks.filter((_, j) => j !== i))}>
                    Remove
                  </button>
                </div>
              ))}
              <details className="time-expand">
                <summary>Activities & categories · {tasks.length}</summary>
                <TaskForm
                  save={async (a) => {
                    setTasks([...tasks, a])
                    if (a.done) setWork((t) => [t, a.text].filter(Boolean).join('. '))
                    return true
                  }}
                />
              </details>
            </>
          )}
          <label>
            Work summary
            <textarea rows={3} value={work} maxLength={4000} onChange={(e) => setWork(e.target.value)} />
          </label>
        </>
      )}
      <label>
        {row ? 'Reason for this change' : 'Why was the clock not used?'}
        <textarea maxLength={1000} value={reason} onChange={(e) => explain(e.target.value)} />
      </label>
      <div className="time-tip" role="status">
        {voiding || (value && validSpan(value, now)) ? (
          <>
            {row && <>Original {lengthOf(original)} · </>}Proposed <b>{lengthOf(proposed)}</b>
            {row && (
              <h3>
                Adjustment {change > 0 ? '+' : ''}
                {lengthOf(change)}
              </h3>
            )}
          </>
        ) : value ? (
          'Use past times in order with separate pauses inside the session.'
        ) : (
          'Enter valid local times. Check for skipped or repeated hours.'
        )}
        {overlap && <p>Overlaps another session. This must be resolved before acceptance.</p>}
      </div>
      <div className="clock-row">
        <button className="primary" disabled={!reason.trim() || !valid || busy} onClick={submit}>
          Submit for review
        </button>
        <Link to="/time" className="secondary">
          Cancel
        </Link>
      </div>
    </section>
  )
}
