import { useState } from 'react'
import { Link, useParams, useNavigate } from 'react-router-dom'
import { Plus, ListChecks, Columns3, Rows3, Filter, ClipboardCheck, ArrowLeft } from 'lucide-react'
import { dayOf, periods } from '../../../../packages/shared/time'
import {
  closed,
  priorities,
  status,
  overdue,
  open,
  impeded,
  progress,
  type Task,
} from '../../../../packages/shared/tasks'
import { useTasks, LinkTask, State, Checklist, Quick, ready } from './common'
import { Editor } from './Editor'
import { Detail } from './Detail'

const tabs: Record<string, string> = {
  mine: 'My Tasks',
  current: 'Current Shift',
  available: 'Available Tasks',
  team: 'Team Tasks',
  blocked: 'Blocked Tasks',
  handovers: 'Handovers',
  completed: 'Completed Tasks',
  manage: 'Task Management',
}
const board = ['Available', 'Assigned', 'In progress', 'Blocked', 'Awaiting review', 'Completed']
function column(t: Task, now: number) {
  if (t.state === 'Cancelled' || t.state === 'Draft') return t.state
  if (closed(t)) return 'Completed'
  if (impeded(t)) return 'Blocked'
  if (t.state === 'Awaiting verification' || open(t, 'Handover').length) return 'Awaiting review'
  if (['In progress', 'Partially completed'].includes(t.state)) return 'In progress'
  return status(t, now) === 'Available' ? 'Available' : 'Assigned'
}
function Metrics() {
  const { rows, now, data } = useTasks()
  const all = rows.filter((t) => !['Draft', 'Cancelled'].includes(t.state)),
    done = all.filter((t) => t.completedAt),
    pending = all.filter((t) => !closed(t))
  const records = rows.flatMap((r) => r.records)
  const blocks = records.filter((r) => r.kind === 'Block')
  const sum = (values: number[]) => values.reduce((a, b) => a + b, 0)
  const duration = (values: number[]) => Math.round(sum(values) / 60000).toLocaleString() + ' min'
  return (
    <div className="task-stats">
      <h3>Operations · whole business</h3>
      <p>
        {done.length} completed · {pending.length} outstanding · {pending.filter(impeded).length} blocked
        · {pending.filter((t) => overdue(t, now)).length} overdue
      </p>
      <p>
        {sum(all.map((t) => progress(t).done))} / {sum(all.map((t) => progress(t).required))} required
        steps done · {records.filter((r) => r.kind === 'Handover').length} handovers ·{' '}
        {
          records.filter(
            (r) =>
              r.state === 'Confirmed' || (r.kind === 'Contribution' && r.category === 'Contribution'),
          ).length
        }{' '}
        contributions and confirmed help ·{' '}
        {all.filter((t) => t.history.some((e) => e.action === 'Reopened')).length} reopened
      </p>
      <h3>Completion by category</h3>
      {data.categories.map((c) => {
        const group = all.filter((t) => t.categoryId === c.id)
        return group.length ? (
          <div key={c.id} className="task-row spread">
            <span>{c.name}</span>
            <b>
              {group.filter((t) => t.completedAt).length} / {group.length}
            </b>
          </div>
        ) : null
      })}
      <h3>Elapsed waiting time</h3>
      <p>Prerequisites · {duration(all.map((t) => t.waited + (t.waitingAt ? now - t.waitingAt : 0)))}</p>
      <p>
        Verification ·{' '}
        {duration(
          records.filter((r) => r.kind === 'Verification').map((r) => (r.resolvedAt ?? now) - r.at),
        )}
      </p>
      {[...new Set(blocks.map((b) => b.category))].map((k) => {
        const group = blocks.filter((r) => r.category === k)
        return (
          <p key={k}>
            {k} · {group.length} {group.length > 1 ? 'repeated obstacles' : 'obstacle'} ·{' '}
            {duration(group.map((r) => (r.resolvedAt ?? now) - r.at))}
          </p>
        )
      })}
      <h3>Verification outcomes</h3>
      {[...new Set(records.filter((r) => r.kind === 'Verification').map((r) => r.state))].map((k) => (
        <p key={k}>
          {k} · {records.filter((r) => r.kind === 'Verification' && r.state === k).length}
        </p>
      ))}
      <p>
        Elapsed waits can overlap. Estimates describe expected effort. Only Time records actual working
        time. Counts vary by complexity and say nothing about individual productivity.
      </p>
    </div>
  )
}
function Extra() {
  const { data, busy, send } = useTasks(),
    go = useNavigate()
  const [title, set] = useState(''),
    [categoryId, pick] = useState(data.categories.find((c) => !c.archived)?.id ?? ''),
    [text, type] = useState('')
  return (
    <form
      className="panel"
      onSubmit={async (e) => {
        e.preventDefault()
        if (await send({ op: 'extra', title, text, categoryId })) go('/tasks/completed')
      }}
    >
      <h2>Additional accomplishment</h2>
      <p>
        Document team-visible work outside a checklist. When a clock is open this also adds one completed
        activity to that session.
      </p>
      <label>
        Accomplishment title
        <input value={title} onChange={(e) => set(e.target.value)} maxLength={120} required />
      </label>
      <label>
        Category
        <select value={categoryId} onChange={(e) => pick(e.target.value)}>
          {data.categories
            .filter((c) => !c.archived)
            .map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
        </select>
      </label>
      <label>
        Contribution details
        <textarea maxLength={1000} value={text} onChange={(e) => type(e.target.value)} />
      </label>
      <button className="primary" disabled={busy || !title.trim() || !categoryId}>
        Record accomplishment
      </button>
    </form>
  )
}
function Management() {
  const { templates, send, busy } = useTasks()
  return (
    <div className="panel time-stack">
      <div className="task-row spread">
        <h2>Task Management</h2>
        <Link className="primary" to="/tasks/new">
          <Plus size={18} />
          Create task
        </Link>
      </div>
      <details className="task-fold">
        <summary>Templates and recurring tasks · {templates.length}</summary>
        {!templates.length && (
          <p>Choose “Also save a reusable template” or repeat a new task to get started.</p>
        )}
        {templates.map((t) => (
          <div className="task-row spread task-slice" key={t.id}>
            <b>
              {t.spec.title} · {t.kind}
            </b>
            <Link className="text-btn" to={'/tasks/template/' + t.id}>
              Edit template
            </Link>
            {t.series && (
              <>
                <small>
                  {t.series.rule.frequency} · {t.cursor} dates processed
                </small>
                <button
                  className="secondary"
                  disabled={busy}
                  onClick={() => send({ op: 'generate', id: t.id, version: t.version })}
                >
                  Generate next dates
                </button>
              </>
            )}
          </div>
        ))}
      </details>
      <details className="task-fold">
        <summary>Operational measurements</summary>
        <Metrics />
      </details>
    </div>
  )
}
function Card({ t, compact }: { t: Task; compact: boolean }) {
  const { name, when, data, now } = useTasks()
  return (
    <article className="task-card">
      <State t={t} />
      <LinkTask t={t} />
      <small>
        {data.categories.find((c) => c.id === t.categoryId)?.name} · {t.kind}{' '}
        {t.kind === 'Available' && '· ' + t.people.length + ' of ' + t.capacity + ' filled'}
      </small>
      {t.due && <small>Due {when(t.due)}</small>}
      {!!t.earliest && t.earliest > now && <small>Opens {when(t.earliest)}</small>}
      {!compact && (
        <>
          <p>{t.description}</p>
          <small>
            {t.people.map(name).join(', ') || 'Unassigned'} {t.location}{' '}
            {t.minutes > 0 && ' · ' + t.minutes + ' min estimated'}
          </small>
          {t.priors.length > 0 && (
            <small>
              Requires {t.priors.map((id) => data.tasks.rows.find((r) => r.id === id)?.title).join(', ')}
            </small>
          )}
          {t.records.some((r) => r.kind === 'Contribution') && (
            <small>
              Contributors ·{' '}
              {[
                ...new Set(
                  t.records.filter((r) => r.kind === 'Contribution').map((r) => name(r.actorId)),
                ),
              ].join(', ')}
            </small>
          )}
        </>
      )}
      {open(t, 'Block').map((v) => (
        <small key={v.id}>{v.category}</small>
      ))}
      {open(t, 'Help').length > 0 && <b>Help requested</b>}
      <Checklist t={t} />
      <Quick t={t} />
    </article>
  )
}
function Workspace({ tab, id }: { tab: string; id?: string }) {
  const { rows, me, admin, current, data, now, eligible, send, alerts, busy, name } = useTasks()
  const [mode, view] = useState(tab === 'manage' || tab === 'team' ? 'Detailed' : 'Checklist'),
    [term, find] = useState(''),
    [period, range] = useState('All dates'),
    [due, date] = useState(''),
    [priority, level] = useState(''),
    [state, select] = useState(''),
    [category, filter] = useState(''),
    [bucket, show] = useState(
      tab === 'manage' ? (location.search === '?drafts' ? 'Drafts' : 'Active') : 'All',
    )
  const mine = (t: Task) => t.people.includes(me.id)
  const live = (t: Task) => !closed(t) && t.state !== 'Draft'
  const time = periods(now, data.zone)
  const matches = (t: Task) => {
    switch (tab) {
      case 'manage':
        return admin
      case 'team':
        return t.state !== 'Draft' && t.state !== 'Cancelled' && !t.archivedAt
      case 'completed':
        return t.state === 'Completed'
      case 'person':
        return (
          t.people.includes(id!) || t.records.some((r) => r.kind === 'Contribution' && r.actorId === id)
        )
      case 'shift':
        return t.shiftId === id
      case 'blocked':
        return live(t) && impeded(t)
      case 'handovers':
        return t.records.some((r) => r.kind === 'Handover')
      case 'current':
        return current.some((s) => s.id === t.shiftId)
      case 'available':
        return (
          live(t) &&
          eligible(t) &&
          ((t.kind === 'Available' && t.people.length < t.capacity && !mine(t)) ||
            open(t, 'Help').length ||
            open(t, 'Handover').some((r) => r.category === 'Available'))
        )
      default:
        return (
          live(t) &&
          (mine(t) ||
            t.records.some(
              (r) => r.recipientId === me.id && ['Open', 'Clarification'].includes(r.state),
            ))
        )
    }
  }
  const items = rows.filter(matches)
  const list = items
    .filter((t) => {
      const at = t.due ?? t.earliest ?? t.createdAt
      const window = period === 'Today' ? time.day : time.week
      if (
        period === 'Current shift'
          ? !current.some((s) => s.id === t.shiftId)
          : period !== 'All dates' && (at < window.from || at >= window.until)
      )
        return false
      if (
        (term && !t.title.toLowerCase().includes(term.toLowerCase())) ||
        (state && status(t, now) !== state) ||
        (category && t.categoryId !== category) ||
        (priority && t.priority !== priority) ||
        (due && (!t.due || dayOf(t.due, data.zone) !== due))
      )
        return false
      switch (bucket) {
        case 'Active':
          return live(t)
        case 'Ready':
          return ready(t, now) && (t.people.length > 0 || t.kind === 'Available')
        case 'Priority':
          return ['Urgent', 'High'].includes(t.priority)
        case 'Drafts':
          return t.state === 'Draft' && !t.archivedAt
        case 'Archived':
          return !!t.archivedAt
        case 'Unassigned':
          return live(t) && !t.people.length
        case 'Upcoming':
          return live(t) && (t.earliest ?? 0) > now
        case 'Deadlines':
          return live(t) && t.due && t.due > now
        case 'Blocked':
          return live(t) && impeded(t)
        case 'Dependencies':
          return t.priors.length
        case 'Help':
          return open(t, 'Help').length
        case 'Handovers':
          return open(t, 'Handover').length
        case 'Verify':
          return open(t, 'Verification').length || t.flagged
        case 'Concerns':
          return open(t, 'Concern').length || open(t, 'No alternative').length
        case 'Overdue':
          return overdue(t, now)
        case 'Completed':
          return t.state === 'Completed'
        default:
          return true
      }
    })
    .sort((a, b) =>
      tab === 'completed'
        ? (b.completedAt ?? 0) - (a.completedAt ?? 0)
        : priorities.indexOf(b.priority) - priorities.indexOf(a.priority) ||
          (a.due ?? Infinity) - (b.due ?? Infinity),
    )
  const mineNow = rows.filter((t) => live(t) && mine(t))
  const shifts = data.schedule.shifts.find((s) => s.id === id)
  return (
    <>
      {tab === 'manage' && <Management />}
      {tab === 'mine' && (
        <div className="task-overview">
          {['Ready', 'Blocked', 'Priority', 'Upcoming'].map((k, i) => (
            <button key={k} aria-pressed={bucket === k} onClick={() => show(bucket === k ? 'All' : k)}>
              <b>
                {
                  mineNow.filter(
                    (t) =>
                      [
                        ready(t, now),
                        impeded(t),
                        ['High', 'Urgent'].includes(t.priority),
                        (t.earliest ?? 0) > now,
                      ][i],
                  ).length
                }
              </b>
              {k}
            </button>
          ))}
        </div>
      )}
      <section className="task-toolbar panel">
        <div className="task-row spread">
          <h2>
            {tab === 'shift' ? shifts?.title : tab === 'person' ? name(id!) : tabs[tab]} · {list.length}
          </h2>
          <div className="task-row">
            {[ListChecks, Rows3, Columns3].map((Icon, i) => {
              const v = ['Checklist', 'Detailed', 'Board'][i]
              return (
                <button
                  key={v}
                  title={v}
                  aria-label={v + ' view'}
                  aria-pressed={v === mode}
                  className="icon-button"
                  onClick={() => view(v)}
                >
                  <Icon size={19} />
                </button>
              )
            })}
          </div>
          {tab === 'shift' && admin && shifts?.state === 'Published' && (
            <Link className="text-btn" to={'/tasks/new/' + id}>
              Add task
            </Link>
          )}
        </div>
        <div className="task-controls">
          <input
            type="search"
            aria-label="Find tasks"
            placeholder="Find tasks"
            value={term}
            onChange={(e) => find(e.target.value)}
          />
          <select aria-label="Task queue" value={bucket} onChange={(e) => show(e.target.value)}>
            {[
              'All',
              'Active',
              'Ready',
              'Priority',
              'Upcoming',
              'Unassigned',
              'Deadlines',
              'Blocked',
              'Dependencies',
              'Help',
              'Handovers',
              'Verify',
              'Overdue',
              'Completed',
              ...(admin ? ['Concerns', 'Drafts', 'Archived'] : []),
            ].map((v) => (
              <option key={v}>{v}</option>
            ))}
          </select>
        </div>
        <details>
          <summary>
            <Filter size={17} /> Filters and alerts
          </summary>
          <div className="time-pair">
            <label>
              When
              <select value={period} onChange={(e) => range(e.target.value)}>
                {['All dates', 'Today', 'Current shift', 'This week'].map((v) => (
                  <option key={v}>{v}</option>
                ))}
              </select>
            </label>
            <label>
              Due date
              <input type="date" value={due} onChange={(e) => date(e.target.value)} />
            </label>
            <label>
              Category
              <select value={category} onChange={(e) => filter(e.target.value)}>
                <option value="">All categories</option>
                {data.categories.map((v) => (
                  <option value={v.id} key={v.id}>
                    {v.name}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Priority
              <select value={priority} onChange={(e) => level(e.target.value)}>
                <option value="">Any priority</option>
                {priorities.map((v) => (
                  <option key={v}>{v}</option>
                ))}
              </select>
            </label>
            <label>
              Status
              <select value={state} onChange={(e) => select(e.target.value)}>
                <option value="">All states</option>
                {[...new Set(items.map((t) => status(t, now)))].map((v) => (
                  <option key={v}>{v}</option>
                ))}
              </select>
            </label>
            <label className="tick">
              <input
                type="checkbox"
                checked={alerts}
                disabled={busy}
                onChange={() => send({ op: 'alerts', enabled: !alerts })}
              />
              Notify me of available work and help requests
            </label>
          </div>
        </details>
      </section>
      {!list.length ? (
        <section className="task-empty panel">
          <ClipboardCheck size={34} />
          <h3>No matching responsibilities</h3>
          <p>Check filters or browse the team’s available work.</p>
          <Link className="text-btn" to="/tasks/available">
            Browse opportunities
          </Link>
        </section>
      ) : mode === 'Board' ? (
        <div className="task-board">
          {[...board, ...['Draft', 'Cancelled'].filter((k) => list.some((t) => t.state === k))].map(
            (k) => (
              <section key={k}>
                <h3>{k}</h3>
                {list
                  .filter((t) => column(t, now) === k)
                  .map((t) => (
                    <Card key={t.id} t={t} compact />
                  ))}
              </section>
            ),
          )}
        </div>
      ) : (
        <div className="task-cards">
          {list.map((t) => (
            <Card key={t.id} t={t} compact={mode === 'Checklist' && tab !== 'available'} />
          ))}
        </div>
      )}
      {tab === 'mine' && (
        <Link to="/tasks/completed" className="text-btn">
          Recently completed work
        </Link>
      )}
    </>
  )
}
export default function Tasks() {
  const { tab = 'mine', id } = useParams(),
    { admin, templates, rows } = useTasks(),
    go = useNavigate()
  const areas = Object.entries(tabs).filter(([key]) => admin || key !== 'manage')
  const t = rows.find((r) => r.id === id),
    src = templates.find((r) => r.id === id)
  const unavailable = (
    <p className="panel">Task unavailable. Check your access or choose another responsibility.</p>
  )
  return (
    <div className="page time-ui task-page">
      <div className="task-row spread">
        <h1>Tasks</h1>
        <div className="task-row">
          <Link className="text-btn" to="/tasks/extra">
            Additional accomplishment
          </Link>
          {admin && tab !== 'manage' && tab !== 'new' && (
            <Link to="/tasks/new" className="primary">
              <Plus size={17} />
              Create task
            </Link>
          )}
        </div>
      </div>
      <nav aria-label="Task areas" className="task-nav">
        {areas.map(([key, label]) => (
          <Link
            key={key}
            aria-current={tab === key ? 'page' : undefined}
            to={key === 'mine' ? '/tasks' : '/tasks/' + key}
          >
            {label}
          </Link>
        ))}
      </nav>
      <select
        className="task-mobile-nav"
        aria-label="Task areas"
        value={areas.some(([key]) => key === tab) ? tab : ''}
        onChange={(e) => go(e.target.value === 'mine' ? '/tasks' : '/tasks/' + e.target.value)}
      >
        <option disabled value="">
          Go to task area…
        </option>
        {areas.map(([key, label]) => (
          <option key={key} value={key}>
            {label}
          </option>
        ))}
      </select>
      {!tabs[tab] && (
        <button className="text-btn" onClick={() => history.back()}>
          <ArrowLeft size={17} /> Back
        </button>
      )}
      <div className="time-stack" key={tab + id}>
        {tab === 'extra' ? (
          <Extra />
        ) : tab === 'item' && t ? (
          <Detail t={t} />
        ) : tab === 'new' && admin ? (
          <Editor shiftId={id} />
        ) : tab === 'edit' && admin && t && t.kind !== 'Accomplishment' ? (
          <Editor task={t} />
        ) : tab === 'template' && admin && src ? (
          <Editor template={src} />
        ) : (tabs[tab] && tab !== 'manage') ||
          (tab === 'manage' && admin) ||
          ['shift', 'person'].includes(tab) ? (
          <Workspace tab={tab} id={id} />
        ) : (
          unavailable
        )}
      </div>
    </div>
  )
}
