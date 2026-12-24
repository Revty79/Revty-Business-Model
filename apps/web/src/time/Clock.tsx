import { SessionTasks, TaskRecap } from '../tasks/common'
import { ShiftClock } from '../schedule/ShiftClock'
import { useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { Play, Clock3, Pause as PauseIcon, Square, CheckCheck, ArrowRight } from 'lucide-react'
import {
  duration,
  periods,
  participation,
  totals,
  lastPause,
  percent,
  type Entry,
  type Activity,
} from '../../../../packages/shared/time'
import { lengthOf, Measures, refOf, stamp, statusOf, useNow, useTime } from './state'

export const visibility =
  'Your team can see accepted summaries and completed activities. Keep personal details out.'
export type Task = Pick<Activity, 'categoryId' | 'text' | 'notes' | 'done'>
export function TaskForm({
  save,
  item,
  cancel,
}: {
  save: (task: Task) => Promise<boolean>
  item?: Task
  cancel?: () => void
}) {
  const { data, busy } = useTime()
  const available = data.categories.filter((a) => !a.archived || a.id === item?.categoryId)
  return (
    <form
      onSubmit={async (e) => {
        e.preventDefault()
        const form = e.currentTarget,
          values = new FormData(form)
        const task = {
          text: String(values.get('text')),
          categoryId: String(values.get('category')),
          notes: String(values.get('notes')),
          done: values.has('done'),
        }
        if (await save(task)) form.reset()
      }}
    >
      <label>
        Activity category
        <select name="category" defaultValue={item?.categoryId}>
          {available.map((a) => (
            <option key={a.id} value={a.id}>
              {a.name}
            </option>
          ))}
        </select>
      </label>
      <label>
        Accomplishment
        <input
          name="text"
          defaultValue={item?.text}
          required
          maxLength={220}
          placeholder="What did you work on?"
        />
      </label>
      <label>
        Supporting notes · private, optional
        <input name="notes" maxLength={1000} defaultValue={item?.notes} />
      </label>
      <label className="tick">
        <input type="checkbox" name="done" defaultChecked={item?.done ?? true} />
        Completed
      </label>
      <div className="clock-row">
        <button className="primary" disabled={busy || !available.length}>
          {item ? 'Save activity' : 'Add activity'}
        </button>
        {cancel && (
          <button type="button" className="secondary" onClick={cancel}>
            Cancel
          </button>
        )}
      </div>
    </form>
  )
}
export function Activities({ row }: { row: Entry }) {
  const { run, busy } = useTime()
  const [edit, setEdit] = useState<Activity>()
  const update = (task: Task, activityId?: string) =>
    run({ action: 'activity', ...refOf(row), activity: task, activityId })
  return (
    <details className="time-expand">
      <summary>
        <CheckCheck size={19} /> Activity checklist · {row.activities.filter((a) => a.done).length}{' '}
        completed
      </summary>
      <p>{visibility}</p>
      {row.activities.map((a) => (
        <div className="task-item" key={a.id}>
          <label className="tick">
            <input
              type="checkbox"
              checked={a.done}
              disabled={busy}
              onChange={() =>
                update({ categoryId: a.categoryId, text: a.text, notes: a.notes, done: !a.done }, a.id)
              }
            />
            {a.text}
          </label>
          <small>
            {a.label} {a.notes}
          </small>
          <div className="clock-row">
            <button className="text-btn" onClick={() => setEdit(a)}>
              Edit
            </button>
            <button
              className="text-btn"
              disabled={busy}
              onClick={() => {
                if (confirm('Remove this activity?'))
                  void run({ action: 'remove', ...refOf(row), activityId: a.id })
              }}
            >
              Remove
            </button>
          </div>
        </div>
      ))}
      <TaskForm
        key={edit?.id ?? 'add'}
        item={edit}
        cancel={edit ? () => setEdit(undefined) : undefined}
        save={async (a) => {
          const result = await update(a, edit?.id)
          if (result) setEdit(undefined)
          return result
        }}
      />
    </details>
  )
}
export function Summary({ row }: { row: Entry }) {
  const { busy, run, data } = useTime()
  const [text, setText] = useState(row.summary)
  const explainWork = row.link?.assignmentId === null
  const [reason, explain] = useState('')
  const [saved, show] = useState(false)
  const [version, setVersion] = useState(row.version)
  const submit = async (draft: boolean) => {
    const ok = await run({ action: 'summary', id: row.id, version, summary: text, reason, draft })
    if (ok && draft) {
      setVersion(version + 1)
      show(true)
    }
  }
  return (
    <section className="panel time-stack summary-form">
      <h3>Finish work summary</h3>
      <p>
        Clock stopped at {stamp(row.end!, data.zone)}. Your recorded time is safe. {visibility}
      </p>
      <TaskRecap
        row={row}
        append={(value) => {
          setText((old) => (old + '\n' + value).trim().slice(0, 4000))
          show(false)
        }}
      />
      {row.flag && <b>{row.flag} · Independent review required</b>}
      <label>
        Work summary
        <textarea
          maxLength={4000}
          rows={3}
          value={text}
          onChange={(e) => {
            setText(e.target.value)
            show(false)
          }}
          placeholder="Describe what you accomplished"
        />
      </label>
      {row.activities.some((a) => a.done) && (
        <button
          className="text-btn"
          onClick={() =>
            setText(
              row.activities
                .filter((a) => a.done)
                .map((a) => a.text)
                .join('. ')
                .slice(0, 4000),
            )
          }
        >
          Use completed activities
        </button>
      )}
      {(row.flag === 'Reconcile' || explainWork) && (
        <label>
          {explainWork ? 'Why was this unscheduled work needed? ' : ''}
          {row.flag === 'Reconcile'
            ? 'Explain the recorded end time. If it is wrong, request a correction instead.'
            : ''}
          <textarea value={reason} onChange={(e) => explain(e.target.value)} maxLength={1000} />
        </label>
      )}
      <div className="clock-row">
        <button
          disabled={
            busy || !text.trim() || ((row.flag === 'Reconcile' || explainWork) && !reason.trim())
          }
          className="primary"
          onClick={() => submit(false)}
        >
          Submit summary
        </button>
        <button disabled={busy || !text.trim()} className="secondary" onClick={() => submit(true)}>
          Save draft
        </button>
        <Link className="text-btn" to={'/time/correct/' + row.id}>
          Correct time
        </Link>
      </div>
      {saved && <p role="status">Draft saved. Finish it here or from Time.</p>}
    </section>
  )
}
export function Clock() {
  const { data, me, mine, busy, run, offline } = useTime()
  const now = useNow(),
    period = periods(now, data.zone)
  const today = totals(mine, period.day, now),
    week = totals(mine, period.week, now)
  const self = participation(data, period.month, now).find((p) => p.id === me.id)!
  const row = mine.find((r) => r.end === null),
    pause = row && lastPause(row)
  const incomplete = mine.filter((r) => r.state === 'Summary required')
  const [note, setNote] = useState('')
  const [notice, setNotice] = useState('')
  async function act(action: string) {
    const ok = await run({ action, ...(row ? refOf(row) : {}), ...(action === 'pause' ? { note } : {}) })
    if (ok) {
      setNote('')
      setNotice(action === 'out' ? 'Clock stopped. Complete the work summary below.' : '')
    }
  }
  const control = (action: string, label: string, icon: ReactNode, primary = true) => (
    <button
      className={primary ? 'primary' : 'secondary'}
      disabled={busy || offline}
      onClick={() => act(action)}
    >
      {icon}
      {label}
    </button>
  )
  return (
    <div className="time-ui time-stack">
      <section className="panel time-stack clock-face" aria-label="Time clock">
        <div className="clock-row spread">
          <div className="clock-row">
            <span className={'time-symbol ' + (row ? 'running' : '')}>
              <Clock3 size={23} />
            </span>
            <div>
              <h2>{row ? statusOf(row) : 'Clocked out'}</h2>
              <small>{stamp(now, data.zone)}</small>
            </div>
          </div>
          <Link className="text-btn" to="/time/team">
            Team activity <ArrowRight size={17} />
          </Link>
        </div>
        <div className="clock-row spread time-controls">
          {row ? (
            <div>
              <strong className="time-digits">{lengthOf(duration(row, now).net, true)}</strong>
              <p>Working time · Started {stamp(row.start, data.zone)}</p>
              <p>
                Session {lengthOf(now - row.start, true)} · Today with live time{' '}
                {lengthOf(today.accepted + today.active)}
              </p>
              {pause && (
                <b>
                  Paused for {lengthOf(now - pause.start, true)} since {stamp(pause.start, data.zone)}
                </b>
              )}
            </div>
          ) : (
            <div>
              <strong className="time-digits">{lengthOf(today.accepted)}</strong>
              <p>Accepted today</p>
            </div>
          )}
          <div className="clock-row">
            {!row ? (
              <ShiftClock now={now} />
            ) : (
              <>
                {pause
                  ? control('resume', 'Resume Work', <Play size={20} />)
                  : control('pause', 'Pause Work', <PauseIcon size={20} />, false)}
                {control('out', pause ? 'End Session' : 'Clock Out', <Square size={18} />, !pause)}
              </>
            )}
          </div>
        </div>
        {row && <ShiftClock row={row} now={now} />}
        {row && row.reminders.length > 0 && (
          <div className="time-tip">
            {row.flag === 'Reconcile'
              ? 'Check for a forgotten clock-out. This session is excluded from projections until reconciled.'
              : row.flag
                ? 'Long session. A reviewer must check your time.'
                : row.confirmed
                  ? 'Work confirmed. Your timer is still running.'
                  : 'Your timer is still running.'}
            {row.reminders.includes(2) && !row.confirmed && (
              <button className="secondary" onClick={() => act('confirm')}>
                I’m still working
              </button>
            )}
          </div>
        )}
        <Measures
          items={[
            ...(row ? [['Accepted today', lengthOf(today.accepted)] as [string, string]] : []),
            ['This week', lengthOf(week.accepted)],
            ['Month accepted', lengthOf(self.confirmed * 60000)],
            ['Pending this month', lengthOf(self.pending)],
            ['Confirmed', percent(self.share)],
            ['Projected', percent(self.projection)],
          ]}
        />
        {row && (
          <>
            {!pause && (
              <details>
                <summary>Personal pause note · optional</summary>
                <p>
                  Ordinary breaks count. Pause for personal interruptions. No personal details needed.
                </p>
                <label>
                  Private note for next pause
                  <input maxLength={1000} value={note} onChange={(e) => setNote(e.target.value)} />
                </label>
              </details>
            )}
            <Activities row={row} />
          </>
        )}
        <SessionTasks working={!!row} />
        <Link className="text-btn" to="/ideas">
          Ideas &amp; Decisions
        </Link>
        <Link className="text-btn" to="/training">
          Training and instructions
        </Link>
        {me.reviewer && (
          <Link className="text-btn" to="/time/review">
            Review owner time
          </Link>
        )}
      </section>
      {notice && incomplete.length > 0 && <p role="status">{notice}</p>}
      {incomplete.length > 0 && <Summary row={incomplete[0]} key={incomplete[0].id} />}
      {incomplete.length > 1 && (
        <Link className="text-btn" to="/time/history">
          View all {incomplete.length} unfinished summaries
        </Link>
      )}
    </div>
  )
}
