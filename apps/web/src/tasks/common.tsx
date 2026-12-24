import { availablePosition } from '../../../../packages/shared/learning'
import { WorkInfo } from '../training/Work'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Check, ClipboardList, ChevronRight } from 'lucide-react'
import { useTime, stamp } from '../time/state'
import {
  closed,
  impeded,
  open,
  overdue,
  progress,
  status,
  reasons,
  type Task,
} from '../../../../packages/shared/tasks'
import type { Entry } from '../../../../packages/shared/time'
import './tasks.css'
export function useTasks() {
  const { data, me, run, busy, mine } = useTime()
  const { rows, templates, names, alerts } = data.tasks
  const send = (command: object) => run({ action: 'task', viewer: me.id, command })
  const work = (t: Task, op: string, extra: object = {}) =>
    send({ id: t.id, version: t.version, op, ...extra })
  const now = data.now
  const current = data.schedule.shifts.filter((s) =>
    s.assignments.some(
      (a) =>
        a.userId === me.id &&
        a.state === 'Claimed' &&
        ((s.start <= now && s.end > now) || mine.some((e) => !e.end && e.link?.assignmentId === a.id)),
    ),
  )
  const eligible = (t: Task) =>
    !t.shiftId ||
    data.schedule.shifts.some(
      (s) =>
        s.id === t.shiftId && s.assignments.some((a) => a.userId === me.id && a.state === 'Claimed'),
    )
  const name = (id: string) => names[id] ?? 'Past partner'
  return {
    rows,
    templates,
    alerts,
    send,
    work,
    busy,
    data,
    me,
    admin: me.role !== 'PARTNER',
    now,
    current,
    eligible,
    canWork: (t: Task) => eligible(t) && availablePosition(data.training.gates, t, me.id),
    name,
    when: (n: number) => stamp(n, data.zone),
  }
}
export const url = (id: string) => '/tasks/item/' + id
export const ready = (t: Task, now: number) =>
  !closed(t) &&
  !impeded(t) &&
  !open(t, 'Handover').length &&
  (!t.earliest || t.earliest <= now) &&
  !['Draft', 'Awaiting verification'].includes(t.state)
export function Quick({ t }: { t: Task }) {
  const { work, me, busy, now, eligible, canWork, data } = useTasks()
  const [slot, pick] = useState(0),
    gates = data.training.gates[t.id]
  const [note, change] = useState('')
  const mine = t.people.includes(me.id)
  if (!ready(t, now)) return null
  if (mine && !canWork(t)) return <p>Check position requirements before continuing.</p>
  if (!mine)
    return t.kind === 'Available' && eligible(t) && t.people.length < t.capacity ? (
      <>
        <WorkInfo d={t} slot={slot} pick={pick} selectOnly />
        <button
          disabled={
            busy ||
            (!!gates && !gates.some((g) => (!slot || g.slot === slot) && g.allowed && g.open)) ||
            (!!t.shiftId && !availablePosition(data.training.gates, { ...t, id: '' }, me.id))
          }
          className="primary"
          onClick={() => work(t, 'claim', { slot: slot || undefined })}
        >
          Claim task
        </button>
      </>
    ) : null
  const left = progress(t).left
  return (
    <div className="task-row">
      {t.state !== 'In progress' && (
        <button disabled={busy} className="secondary" onClick={() => work(t, 'start')}>
          Start work
        </button>
      )}
      {!left && (
        <button disabled={busy} className="primary" onClick={() => work(t, 'complete', { text: note })}>
          <Check size={17} />
          {t.review === 'Automatic' ? 'Complete task' : 'Request verification'}
        </button>
      )}
      {!left && (
        <details>
          <summary>Completion note</summary>
          <label>
            Team-visible note
            <input value={note} onChange={(e) => change(e.target.value)} maxLength={1000} />
          </label>
        </details>
      )}
    </div>
  )
}
export function Checklist({ t }: { t: Task }) {
  const { work, busy, me, now, name, when, data } = useTasks()
  const [notes, set] = useState<Record<string, string>>({})
  const p = progress(t)
  if (!t.items.length) return null
  return (
    <div className="task-steps">
      <div className="task-row spread">
        <b>
          {p.done} of {p.required} required · {p.left} left
        </b>
        <small>
          {p.optional} optional done · {p.percent}% overall
        </small>
      </div>
      <progress max={100} value={p.percent} aria-label="Checklist progress" />
      {t.items.map((i) => (
        <div key={i.id} className="task-line">
          <label className="tick">
            <input
              type="checkbox"
              checked={!!i.at}
              disabled={
                busy ||
                data.training.gates[t.id]?.some(
                  (g) =>
                    g.mine && (!g.allowed || ['Observation', 'Practical assessment'].includes(g.mode)),
                ) ||
                !!i.at ||
                !t.people.includes(me.id) ||
                !ready(t, now)
              }
              onChange={() => work(t, 'step', { item: i.id, text: notes[i.id] ?? '' })}
            />
            <span>
              {i.text} {!i.required && <small> · Optional</small>}
              {i.at && (
                <small className="block">
                  {name(i.workerId!)} · {when(i.at)} {i.note}
                </small>
              )}
            </span>
          </label>
          {!i.at && t.people.includes(me.id) && (
            <details>
              <summary>Note</summary>
              <input
                aria-label={'Note for ' + i.text}
                maxLength={1000}
                value={notes[i.id] ?? ''}
                onChange={(e) => set({ ...notes, [i.id]: e.target.value })}
              />
            </details>
          )}
        </div>
      ))}
    </div>
  )
}
export function State({ t }: { t: Task }) {
  const { now } = useTasks(),
    s = status(t, now)
  return (
    <div className="task-row">
      <span className={'task-state ' + (impeded(t) ? 'held' : t.state === 'Completed' ? 'done' : '')}>
        {s}
      </span>
      {overdue(t, now) && <strong className="task-late">Overdue</strong>}
      {t.flagged && <b>Review needed</b>}
      <small>
        {t.priority} · {t.required ? 'Required' : 'Optional'}
      </small>
    </div>
  )
}
export function LinkTask({ t }: { t: Task }) {
  return (
    <Link className="task-link" to={url(t.id)}>
      <span>{t.title}</span>
      <ChevronRight size={17} />
    </Link>
  )
}
export function TaskRecap({ row, append }: { row: Entry; append: (s: string) => void }) {
  const { rows, me, data } = useTasks()
  const done = rows.filter((t) => t.records.some((r) => r.sessionId === row.id))
  const left = rows.filter(
    (t) =>
      t.people.includes(me.id) &&
      t.createdAt <= row.end! &&
      !closed(t) &&
      t.state !== 'Draft' &&
      (!t.earliest || t.earliest <= row.end!) &&
      (!t.shiftId ||
        data.schedule.shifts.some(
          (s) =>
            s.id === t.shiftId &&
            ((s.start < row.end! && s.end > row.start) ||
              s.assignments.some((a) => a.id === row.link?.assignmentId)),
        )),
  )
  const [reason, pick] = useState(reasons[0])
  if (!done.length && !left.length) return null
  return (
    <div className="time-block time-stack">
      <b>Responsibilities at clock-out</b>
      {done.map((t) => (
        <p key={t.id}>
          {t.title} ·{' '}
          {t.kind === 'Accomplishment'
            ? 'Additional accomplishment'
            : t.records
                .filter((r) => r.sessionId === row.id)
                .map((r) => r.category)
                .join(', ')}
        </p>
      ))}
      {left.length > 0 && (
        <>
          <p>
            Outstanding work can be explained or handed over now or later. Your clock has already
            stopped.
          </p>
          {left.map((t) => (
            <div key={t.id}>
              <LinkTask t={t} />
              <State t={t} />
              {t.state !== 'Awaiting verification' && !open(t, 'Handover').length && (
                <Link className="text-btn" to={url(t.id) + '#handover'}>
                  Prepare handover
                </Link>
              )}
            </div>
          ))}
          <label>
            Why work remains
            <select value={reason} onChange={(e) => pick(e.target.value)}>
              {reasons.map((v) => (
                <option key={v}>{v}</option>
              ))}
            </select>
          </label>
          <button
            type="button"
            className="secondary"
            onClick={() =>
              append('Outstanding · ' + left.map((t) => t.title).join(', ') + ' — ' + reason)
            }
          >
            Add explanation to summary
          </button>
        </>
      )}
    </div>
  )
}
export function SessionTasks({ working }: { working: boolean }) {
  const { me, rows, now, current, canWork } = useTasks()
  const active = rows.filter((t) => !closed(t) && t.state !== 'Draft' && t.people.includes(me.id))
  const relevant = active.filter(
    (t) => current.some((s) => s.id === t.shiftId) || (!t.shiftId && (!t.earliest || t.earliest <= now)),
  )
  const opportunities = rows.filter(
    (t) =>
      canWork(t) &&
      ready(t, now) &&
      t.kind === 'Available' &&
      t.people.length < t.capacity &&
      !t.people.includes(me.id),
  )
  return (
    <div className="task-session">
      <div className="task-row spread">
        <Link className="text-btn" to="/tasks">
          <ClipboardList size={19} /> My Tasks · {active.length}
        </Link>
        <Link className="text-btn" to="/tasks/available">
          {opportunities.length} available
        </Link>
      </div>
      {!!relevant.length && (
        <details open={working || undefined}>
          <summary>Current responsibilities · {relevant.length}</summary>
          {relevant.slice(0, 3).map((t) => (
            <div className="task-slice" key={t.id}>
              <LinkTask t={t} />
              <State t={t} />
              <Checklist t={t} />
              <Quick t={t} />
            </div>
          ))}
          <Link className="text-btn" to="/tasks/current">
            All current shift tasks
          </Link>
        </details>
      )}
      {working && (
        <Link className="text-btn" to="/tasks/extra">
          Record additional accomplishment
        </Link>
      )}
    </div>
  )
}
