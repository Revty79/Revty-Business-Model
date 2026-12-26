import { WorkInfo } from '../training/Work'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowDown, ArrowRight } from 'lucide-react'
import { closed, open, obstacles, type Task, type Fact } from '../../../../packages/shared/tasks'
import { useTasks, Quick, Checklist, State, LinkTask, ready } from './common'

function Note({
  label,
  run,
  optional = false,
}: {
  label: string
  run: (text: string) => Promise<boolean>
  optional?: boolean
}) {
  const [text, set] = useState('')
  const { busy } = useTasks()
  return (
    <form
      onSubmit={async (e) => {
        e.preventDefault()
        if (await run(text)) set('')
      }}
    >
      <label>
        {label}
        <textarea
          rows={2}
          required={!optional}
          value={text}
          maxLength={1000}
          onChange={(e) => set(e.target.value)}
        />
      </label>
      <button className="secondary" disabled={busy || (!optional && !text.trim())}>
        {label}
      </button>
    </form>
  )
}
function Dependencies({ t }: { t: Task }) {
  const { rows, admin, work, name, busy } = useTasks()
  const [key, pick] = useState('')
  const down = rows.filter((v) => v.priors.includes(t.id))
  const can = admin && !t.archivedAt && (!closed(t) || t.flagged)
  const possible = rows.filter((v) => v.id !== t.id && v.state !== 'Draft' && !t.priors.includes(v.id))
  return (
    <details className="task-fold" open={!!t.waitingAt}>
      <summary>
        Dependencies · {t.priors.length} before · {down.length} after
      </summary>
      <div className="task-flow">
        <section>
          <h3>Before this task</h3>
          {t.edges.map((e) => {
            const p = rows.find((v) => v.id === e.priorId)
            if (!p) return null
            return (
              <div key={e.id} className="task-slice">
                <LinkTask t={p} />
                <State t={p} />
                <small>{p.people.map(name).join(', ') || 'Needs assignment'}</small>
                {e.state !== 'Required' ? (
                  <p>
                    {e.state} by {name(e.deciderId!)} · {e.explanation}
                  </p>
                ) : (
                  <>
                    <b>
                      {open(p, 'Block').map((b) => (
                        <small key={b.id}>{b.category}</small>
                      ))}
                    </b>
                    <b>
                      {p.state === 'Cancelled'
                        ? 'Cancelled · replace, remove or waive'
                        : p.state === 'Completed' && !p.flagged
                          ? 'Satisfied'
                          : 'Outstanding'}
                    </b>
                    {can && (
                      <details>
                        <summary>Change requirement</summary>
                        {['Waived', 'Removed'].map((decision) => (
                          <Note
                            key={decision}
                            label={
                              decision === 'Waived'
                                ? 'Waive with explanation'
                                : 'Remove with explanation'
                            }
                            run={(text) => work(t, 'dependency', { decision, text, prior: p.id })}
                          />
                        ))}
                      </details>
                    )}
                  </>
                )}
              </div>
            )
          })}
          {!t.priors.length && <p>No prerequisites.</p>}
        </section>
        <div className="task-middle">
          <ArrowDown size={18} />
          <strong>{t.title}</strong>
          <ArrowDown size={18} />
        </div>
        <section>
          <h3>Depends on this work</h3>
          {down.map((v) => (
            <LinkTask key={v.id} t={v} />
          ))}
          {!down.length && <p>No dependent tasks.</p>}
        </section>
      </div>
      {can && (
        <div className="task-row">
          <label>
            Add prerequisite
            <select value={key} onChange={(e) => pick(e.target.value)}>
              <option value="">Choose a task</option>
              {possible.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.title}
                </option>
              ))}
            </select>
          </label>
          <button
            disabled={!key || busy}
            className="secondary"
            onClick={async () => {
              if (await work(t, 'dependency', { decision: 'Require', prior: key, text: '' })) pick('')
            }}
          >
            Require task
          </button>
        </div>
      )}
    </details>
  )
}
function Answer({ t, r }: { t: Task; r: Fact }) {
  const { me, admin, work, name, when, now, data, busy } = useTasks()
  const [text, set] = useState('')
  const self = me.id === r.actorId,
    assigned = t.people.includes(me.id)
  const choices: string[] = []
  let waiting = false
  if (['Open', 'Clarification'].includes(r.state)) {
    if (r.kind === 'Verification') {
      const eligible = data.members.filter(
        (m) =>
          m.status === 'ACTIVE' &&
          m.role !== 'PARTNER' &&
          (t.review !== 'Independent' || m.id !== r.actorId),
      )
      waiting = !eligible.length
      if (eligible.some((m) => m.id === me.id)) choices.push('Accepted', 'Clarification', 'Return')
    } else if (r.kind === 'Attribution' && r.recipientId === me.id) choices.push('Confirmed', 'Disputed')
    else if (r.kind === 'Handover') {
      if (self || admin || me.id === r.details.handing) choices.push('Withdrawn')
      if (self && r.state === 'Clarification') choices.push('Reply')
      const receiver =
        r.category === 'Partner'
          ? me.id === r.recipientId
          : r.category === 'Management'
            ? admin
            : r.category === 'Team'
              ? data.entries.some((e) => !e.end && e.userId === me.id)
              : r.category === 'Shift'
                ? data.schedule.shifts.some(
                    (s) =>
                      s.id === r.targetId &&
                      s.assignments.some((a) => a.userId === me.id && a.state === 'Claimed'),
                  )
                : true
      if (receiver && me.id !== r.details.handing) choices.push('Accepted', 'Clarification', 'Declined')
    } else if (r.kind === 'Help') {
      if (!self) choices.push('Volunteer')
      if (admin || assigned) choices.push('Resolved')
    } else if (admin || (r.kind === 'Block' && (self || assigned))) choices.push('Resolved')
  }
  const verbs: Record<string, string> = {
    Withdrawn: 'Withdraw handover',
    Accepted: r.kind === 'Handover' ? 'Accept handover' : 'Verify completion',
    Return: 'Return for work',
    Declined: 'Decline',
    Clarification: 'Request clarification',
    Resolved: 'Resolve',
    Confirmed: 'Confirm attribution',
    Disputed: 'Dispute attribution',
  }
  return (
    <div className="time-block task-slice">
      <b>
        {r.kind} · {r.category} {r.state}
      </b>
      <small>
        {name(r.actorId)} · {when(r.at)} {r.recipientId ? ' → ' + name(r.recipientId) : ''}{' '}
        {r.targetId ? ' → ' + data.schedule.shifts.find((v) => v.id === r.targetId)?.title : ''}
      </small>
      <p>{r.text}</p>
      {Object.entries(r.details)
        .filter(([k, v]) => v && !['handing', 'attribution'].includes(k))
        .map(([k, v]) => (
          <p key={k}>
            <b>{k}</b> ·{' '}
            {k === 'contributors' && r.kind === 'Verification' ? v.split(',').map(name).join(', ') : v}
          </p>
        ))}
      {r.kind === 'Block' && (
        <small>
          Elapsed delay · {Math.max(0, Math.floor(((r.resolvedAt ?? now) - r.at) / 60000))} min
        </small>
      )}
      {r.resolverId && (
        <p>
          {name(r.resolverId)} {r.resolvedAt && when(r.resolvedAt)} · {r.resolution}
        </p>
      )}
      {waiting && <b>No eligible independent reviewer · unresolved</b>}
      {choices.length > 0 && (
        <>
          <label>
            Response or explanation
            <textarea rows={2} maxLength={1000} value={text} onChange={(e) => set(e.target.value)} />
          </label>
          <div className="task-row">
            {choices.map((decision) => (
              <button
                key={decision}
                className="secondary"
                disabled={busy || (decision !== 'Accepted' && decision !== 'Confirmed' && !text.trim())}
                onClick={async () => {
                  if (await work(t, 'answer', { record: r.id, decision, text })) set('')
                }}
              >
                {verbs[decision] ?? decision}
              </button>
            ))}
          </div>
        </>
      )}
    </div>
  )
}
function Handover({ t }: { t: Task }) {
  const { data, work, me, busy, when, now } = useTasks()
  const [to, pick] = useState('Partner'),
    [recipient, user] = useState(''),
    [shift, choose] = useState(''),
    [remaining, write] = useState(''),
    [share, toggle] = useState(false)
  return (
    <details className="task-fold" id="handover" open={location.hash === '#handover'}>
      <summary>Prepare handover</summary>
      <p>
        Steps, contributors, instructions, dependencies and obstacles stay with the task. The responsible
        partner changes upon acceptance.
      </p>
      <label>
        Transfer to
        <select value={to} onChange={(e) => pick(e.target.value)}>
          {['Partner', 'Team', 'Shift', 'Available', 'Management'].map((k) => (
            <option key={k} value={k}>
              {k === 'Team'
                ? 'Currently working team'
                : k === 'Available'
                  ? 'Available queue'
                  : k === 'Shift'
                    ? 'Another shift'
                    : k}
            </option>
          ))}
        </select>
      </label>
      {to === 'Partner' && (
        <label>
          Recipient
          <select value={recipient} onChange={(e) => user(e.target.value)}>
            <option value="">Select a partner</option>
            {data.members
              .filter((m) => m.status === 'ACTIVE' && m.id !== me.id)
              .map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name}
                </option>
              ))}
          </select>
        </label>
      )}
      {to === 'Shift' && (
        <label>
          Receiving shift
          <select value={shift} onChange={(e) => choose(e.target.value)}>
            <option value="">Select occurrence</option>
            {data.schedule.shifts
              .filter((s) => s.state === 'Published' && s.end > now && s.id !== t.shiftId)
              .map((s) => (
                <option key={s.id} value={s.id}>
                  {s.title} · {when(s.start)}
                </option>
              ))}
          </select>
        </label>
      )}
      <label>
        Remaining work
        <textarea rows={2} maxLength={1000} value={remaining} onChange={(e) => write(e.target.value)} />
      </label>
      <label className="tick">
        <input type="checkbox" checked={share} disabled={busy} onChange={() => toggle(!share)} />
        Share remaining work and task link in {t.shiftId ? 'shift discussion' : 'General'}
      </label>
      <Note
        label="Explain and offer handover"
        run={(text) =>
          work(t, 'handover', {
            to,
            recipient: to === 'Partner' ? recipient || undefined : undefined,
            shift: to === 'Shift' ? shift || undefined : undefined,
            remaining,
            share,
            text,
          })
        }
      />
    </details>
  )
}
function Block({ t }: { t: Task }) {
  const { work, rows } = useTasks()
  const [category, pick] = useState<string>(obstacles[0]),
    [help, set] = useState(''),
    [related, link] = useState('')
  return (
    <details className="task-fold">
      <summary>Report obstacle</summary>
      <label>
        Cause
        <select value={category} onChange={(e) => pick(e.target.value)}>
          {obstacles.map((k) => (
            <option key={k}>{k}</option>
          ))}
        </select>
      </label>
      <label>
        Related prerequisite
        <select value={related} onChange={(e) => link(e.target.value)}>
          <option value="">None</option>
          {rows
            .filter((v) => t.priors.includes(v.id))
            .map((p) => (
              <option key={p.id} value={p.id}>
                {p.title}
              </option>
            ))}
        </select>
      </label>
      <label>
        Assistance needed · optional
        <input maxLength={1000} value={help} onChange={(e) => set(e.target.value)} />
      </label>
      <Note
        label="Explain and report obstacle"
        run={(text) => work(t, 'block', { category, text, help, related: related || undefined })}
      />
    </details>
  )
}
export function Detail({ t }: { t: Task }) {
  const { work, name, when, admin, me, now, data, rows, canWork, eligible, busy, current } = useTasks()
  const [user, pick] = useState('')
  const mine = t.people.includes(me.id),
    live = !closed(t) && t.state !== 'Draft',
    editable = live && t.state !== 'Awaiting verification'
  const shift = data.schedule.shifts.find((s) => s.id === t.shiftId)
  const timing = [
    t.location,
    t.earliest && 'Available ' + when(t.earliest),
    t.suggested && 'Suggested ' + when(t.suggested),
    t.due && 'Due ' + when(t.due),
    t.minutes > 0 && 'Estimate ' + t.minutes + ' min',
  ].filter(Boolean)
  const waiting = t.waitingAt || open(t, 'Block').length > 0
  const alternatives = rows
    .filter(
      (v) =>
        t.id !== v.id &&
        canWork(v) &&
        ready(v, now) &&
        (v.people.includes(me.id) ||
          open(v, 'Help').length ||
          (v.kind === 'Available' && v.people.length < v.capacity) ||
          v.kind === 'Shared'),
    )
    .sort(
      (a, b) =>
        Number(current.some((s) => s.id === b.shiftId)) -
        Number(current.some((s) => s.id === a.shiftId)),
    )
  const note = (op: string, label: string) => (
    <Note label={label} run={(text) => work(t, op, { text })} />
  )
  return (
    <article className="panel time-stack">
      <State t={t} />
      <h2>{t.title}</h2>
      <Link className="resource-link" to={'/inventory?task=' + t.id}>
        Resource requirements and shortages
      </Link>
      {t.state !== 'Draft' && (
        <Link className="text-btn" to={'/ideas/new/Proposal?task=' + t.id}>
          Propose a change
        </Link>
      )}
      {data.ideas.rows
        .filter((i) => i.tasks.includes(t.id))
        .map((i) => (
          <Link key={i.id} className="text-btn" to={'/ideas/view/' + i.id}>
            Implementation · {i.history[0].data.title}
          </Link>
        ))}
      <small>
        {t.kind} · {data.categories.find((c) => c.id === t.categoryId)?.name} · {t.review} verification ·{' '}
        {name(t.creatorId)} · {when(t.createdAt)}
      </small>
      {t.description && <p>{t.description}</p>}
      <div className="task-row">
        <b>{t.people.map(name).join(' · ') || 'Unassigned'}</b>
        {t.people.length > 1 && <small>Primary · {name(t.people[0])}</small>}
        {t.kind === 'Available' && (
          <small>
            {t.people.length} / {t.capacity} positions
          </small>
        )}
      </div>
      {shift && (
        <Link className="text-btn" to={'/schedule/shift/' + shift.id}>
          {shift.title} · {when(shift.start)} <ArrowRight size={16} />
        </Link>
      )}
      {timing.length > 0 && <p>{timing.join(' · ')}</p>}
      {t.instructions && (
        <p>
          <b>Instructions</b> · {t.instructions}
        </p>
      )}
      {t.requirements && (
        <p>
          <b>Completion requires</b> · {t.requirements}
        </p>
      )}
      {t.notes && <p className="time-tip">Management only · {t.notes}</p>}
      <WorkInfo d={t} />
      <Checklist t={t} />
      <Quick t={t} />
      {t.records
        .filter((r) => ['Open', 'Clarification'].includes(r.state))
        .map((r) => (
          <Answer key={r.id} t={t} r={r} />
        ))}
      <Dependencies t={t} />
      {live && waiting && (
        <div className="time-block time-stack">
          <h3>Other work you can do</h3>
          <p>
            Keep this task and your existing clock. Try another responsibility or request assistance.
          </p>
          {alternatives.slice(0, 6).map((v) => (
            <LinkTask key={v.id} t={v} />
          ))}
          <Link to="/tasks/available" className="text-btn">
            Available Tasks
          </Link>
          {mine && note('unavailable', 'Tell management no alternative is available')}
        </div>
      )}
      {editable && (mine || admin) && (
        <>
          <Block t={t} />
          <details className="task-fold">
            <summary>Request assistance</summary>
            {note('help', 'Request help from the team')}
          </details>
          {!open(t, 'Handover').length && t.people.length > 0 && <Handover t={t} />}
        </>
      )}
      {editable &&
        (mine ||
          (t.kind === 'Shared' && eligible(t)) ||
          t.records.some((r) => r.state === 'Volunteered' && r.resolverId === me.id)) && (
          <details className="task-fold">
            <summary>Contributions and progress</summary>
            {note('contribute', 'Record contribution')}
            {ready(t, now) && note('partial', 'Record partial progress')}
            {mine && ready(t, now) && (
              <>
                <label>
                  Who helped?
                  <select value={user} onChange={(e) => pick(e.target.value)}>
                    <option value="">Select a partner</option>
                    {data.members
                      .filter((p) => p.id !== me.id && p.status === 'ACTIVE')
                      .map((p) => (
                        <option value={p.id} key={p.id}>
                          {p.name}
                        </option>
                      ))}
                  </select>
                </label>
                {user && (
                  <Note
                    label="Request attribution confirmation"
                    run={(text) => work(t, 'attribute', { user, text })}
                  />
                )}
              </>
            )}
          </details>
        )}
      {t.state !== 'Draft' && (
        <>
          <details className="task-fold">
            <summary>Discuss this task</summary>
            {(!shift || admin || eligible(t)) && shift?.state !== 'Cancelled' ? (
              <>
                <p>
                  Share questions, missing information or delays in{' '}
                  {shift ? 'the shift discussion' : 'General'}. The post links here. A message cannot
                  change task status.
                </p>
                {note('discuss', 'Post linked message')}
                <Link className="text-btn" to={shift ? '/messages/shift/' + shift.id : '/messages'}>
                  Open Messages
                </Link>
              </>
            ) : (
              <p>Only current shift participants and management can post.</p>
            )}
            {(admin || mine) && (
              <div className="task-row">
                <button
                  className="secondary"
                  disabled={busy}
                  onClick={() => work(t, 'notify', { target: 'Management' })}
                >
                  Notify management
                </button>
                {rows.some((r) => r.priors.includes(t.id)) && (
                  <button
                    className="secondary"
                    disabled={busy}
                    onClick={() => work(t, 'notify', { target: 'Dependents' })}
                  >
                    Notify dependent partners
                  </button>
                )}
              </div>
            )}
            <Link className="text-btn" to="/messages/new">
              Contact a manager or dependent partner directly
            </Link>
          </details>
          <details className="task-fold">
            <summary>Raise a concern</summary>
            <p>Visible to you and management. Use time corrections for a time issue.</p>
            {note('concern', 'Submit concern')}
          </details>
        </>
      )}
      {admin && !(t.archivedAt && t.state === 'Draft') && (
        <details className="task-fold">
          <summary>Manage responsibility</summary>
          {(editable || t.state === 'Draft') && (
            <Link className="text-btn" to={'/tasks/edit/' + t.id}>
              Edit or reassign
            </Link>
          )}
          {t.state === 'Draft' && (
            <button className="primary" disabled={busy} onClick={() => work(t, 'publish')}>
              Publish draft
            </button>
          )}
          {!closed(t) && note('cancel', 'Cancel with explanation')}
          {t.state === 'Completed' &&
            t.kind !== 'Accomplishment' &&
            note('reopen', 'Reopen with explanation')}
          {t.flagged && note('clear', 'Confirm reviewed result')}
          {closed(t) && !t.archivedAt && (
            <button disabled={busy} className="secondary" onClick={() => work(t, 'archive')}>
              Archive task
            </button>
          )}
          {note('exception', 'Document exception')}
        </details>
      )}
      <details className="task-fold">
        <summary>History and contributions</summary>
        {t.records
          .filter((r) => !['Open', 'Clarification'].includes(r.state))
          .map((r) => (
            <Answer key={r.id} t={t} r={r} />
          ))}
        {t.history
          .slice()
          .reverse()
          .map((e, i) => (
            <div className="task-slice" key={i}>
              <b>{e.action}</b>
              <small>
                {name(e.actorId)} · {when(e.at)}
              </small>
              {e.text}
            </div>
          ))}
      </details>
      <Link className="text-btn" to="/tasks">
        Return to My Tasks
      </Link>
    </article>
  )
}
