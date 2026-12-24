import { useState } from 'react'
import { Link } from 'react-router-dom'
import {
  kinds,
  manual,
  pending,
  documentKind,
  type Fact,
  type Item,
} from '../../../../packages/shared/learning'
import { Choice, choices, Ref, Text, Toggle, useLearn, Comment } from './common'
function Decision({ f }: { f: Fact }) {
  const { find, name, when, send, busy, reviewable, me, admin } = useLearn()
  const v = find(f.revisionId!)!,
    d = v.data
  const attempt = f.kind === 'Attempt'
  const questions = attempt ? d.modules[f.data.index!].questions : []
  const steps = f.state === 'External' ? [] : d.practical
  const [results, set] = useState(() =>
    Array<boolean>(attempt ? questions.length : steps.length).fill(false),
  )
  const [feedback, write] = useState(''),
    [privateNote, notes] = useState('')
  const can =
    f.userId !== me.id &&
    (f.state === 'External'
      ? admin && (!d.reviewer || d.reviewer === me.id)
      : reviewable.includes(v.itemId))
  const checkbox = (label: string, i: number) => (
    <Toggle
      key={i}
      label={label}
      value={results[i]}
      change={(val) => set(results.map((v, j) => (i === j ? val : v)))}
    />
  )
  return (
    <details className="learn-fold">
      <summary>
        {name(f.userId)} · {d.title} ·{' '}
        {f.state === 'External'
          ? 'External verification'
          : attempt
            ? 'Assessment'
            : 'Practical evaluation'}
      </summary>
      <div className="time-stack">
        <small>
          v{v.number} · {when(f.at)}
        </small>
        <p>{f.data.text}</p>
        {f.state === 'External' && (
          <div className="learn-well">
            <b>Private credential information</b>
            <p>
              {f.data.issuer} · {f.data.reference}
            </p>
            <p>
              Effective {f.effective && when(f.effective)} ·{' '}
              {f.until ? 'Expires ' + when(f.until) : 'No supplied end'}
            </p>
            <p>Confirm the original evidence with the issuer before verifying.</p>
          </div>
        )}
        {steps.map(checkbox)}
        {questions.map((q, i) => {
          const a = f.data.answers![i]
          return (
            <section key={i}>
              <b>{q.prompt}</b>
              <p>{typeof a === 'string' ? a : a.map((n) => q.options[n]).join(', ')}</p>
              {manual(q) && checkbox('Response meets requirements', i)}
            </section>
          )
        })}
        {can ? (
          <>
            <Text label="Observations, feedback or further practice" value={feedback} change={write} />
            <Text label="Confidential management notes" value={privateNote} change={notes} />
            <div className="clock-row">
              {[true, false].map((accepted) => (
                <button
                  key={String(accepted)}
                  disabled={busy || !feedback.trim()}
                  className={accepted ? 'primary' : 'secondary'}
                  onClick={() =>
                    send({ op: 'decide', record: f.id, accepted, feedback, privateNote, results })
                  }
                >
                  {accepted
                    ? attempt
                      ? 'Submit evaluation'
                      : 'Verify evidence'
                    : 'Further practice or evidence needed'}
                </button>
              ))}
            </div>
          </>
        ) : (
          <p>Pending independent review. An authorized reviewer must verify this record.</p>
        )}
      </div>
    </details>
  )
}
export function Queue() {
  const { facts, find, me, admin, current } = useLearn()
  const list = facts.filter(
    (r) =>
      r.revisionId &&
      find(r.revisionId) &&
      pending(facts, r) &&
      ((r.kind === 'Attempt' && r.state === 'Pending') ||
        (r.kind === 'Request' && current.some((v) => v.id === r.revisionId))) &&
      (admin || r.userId !== me.id),
  )
  return (
    <section className="panel time-stack">
      <h2>Verification requests · {list.length}</h2>
      {!list.length && <p>No outstanding requests in your scope.</p>}
      {list.map((r) => (
        <Decision key={r.id} f={r} />
      ))}
    </section>
  )
}
function ManageItem({ item }: { item: Item }) {
  const { send, busy, data, me, facts, name, when } = useLearn()
  const v = item.history[0],
    r = item.current
  const [user, select] = useState(''),
    [kind, set] = useState('Required'),
    [date, due] = useState(''),
    [state, act] = useState('Suspended')
  const [text, write] = useState('')
  const available = data.members.filter((p) => p.status === 'ACTIVE'),
    log = facts.filter((f) => f.itemId === item.id)
  const granted = log.find((f) => f.userId === user && f.kind === 'Reviewer')?.state === 'Granted'
  return (
    <details className="learn-fold">
      <summary>
        {v.data.title} · {item.kind} · {item.archived ? 'Archived' : v.stage} · v{v.number}
      </summary>
      <div className="time-stack">
        <Ref id={v.id} />
        <div className="clock-row">
          {!item.archived && (
            <Link className="secondary" to={'/training/edit/' + item.id}>
              Edit latest revision
            </Link>
          )}
          {documentKind(item.kind) && (
            <button
              className="secondary"
              disabled={busy}
              onClick={() =>
                send({ op: 'pin', id: item.id, version: item.version, enabled: !item.pinned })
              }
            >
              {item.pinned ? 'Unpin' : 'Pin article'}
            </button>
          )}
          <button
            className="secondary"
            disabled={busy}
            onClick={() =>
              send({ op: 'archive', id: item.id, version: item.version, enabled: !item.archived })
            }
          >
            {item.archived ? 'Reactivate' : 'Archive'}
          </button>
        </div>
        {r && !item.archived && r.data.ack && (
          <>
            <h3>Acknowledgment · v{r.number}</h3>
            {available
              .filter((m) => !r.data.restricted || m.role !== 'PARTNER')
              .map((m) => {
                const ack = log.find(
                  (f) => f.kind === 'Acknowledgment' && f.userId === m.id && f.revisionId === r.id,
                )
                return (
                  <p key={m.id}>
                    {m.name} ·{' '}
                    {ack && (!ack.until || ack.until > data.now) ? when(ack.at) : 'Outstanding'}
                  </p>
                )
              })}
          </>
        )}
        {r && !item.archived && !documentKind(item.kind) && (
          <>
            <Choice
              label="Partner"
              value={user}
              change={select}
              options={[
                ['', 'Choose partner'],
                ...available.map((p) => [p.id, p.name] as [string, string]),
              ]}
            />
            {user && (
              <>
                {item.kind === 'Course' ? (
                  <>
                    <Choice
                      label="Training request"
                      value={kind}
                      change={set}
                      options={choices(['Required', 'Recommended', 'Retraining'])}
                    />
                    <label>
                      Due date · optional
                      <input type="date" value={date} onChange={(e) => due(e.target.value)} />
                    </label>
                    <Text label="Operational reason" value={text} change={write} />
                    <button
                      disabled={!text.trim() || busy}
                      className="secondary"
                      onClick={async () => {
                        if (await send({ op: 'assign', revision: r.id, user, kind, text, date }))
                          write('')
                      }}
                    >
                      Record training request
                    </button>
                  </>
                ) : (
                  <>
                    <Choice
                      label="Change credential status"
                      options={choices(['Suspended', 'Revoked', 'Renewal required'])}
                      value={state}
                      change={act}
                    />
                    <Comment
                      label="Record status with reason"
                      action={(text) => send({ op: 'status', revision: r.id, user, state, text })}
                    />
                  </>
                )}
                {me.role === 'OWNER' && (
                  <button
                    className="secondary"
                    disabled={busy}
                    onClick={() => send({ op: 'reviewer', revision: r.id, user, enabled: !granted })}
                  >
                    {granted ? 'Remove reviewer scope' : 'Authorize qualified reviewer for this item'}
                  </button>
                )}
              </>
            )}
            <details>
              <summary>Participation and decision history</summary>
              {log
                .filter((f) => f.kind !== 'Viewed' && (!user || user === f.userId))
                .map((f) => (
                  <div className="learn-well" key={f.id}>
                    <b>
                      {name(f.userId)} · {f.kind} · {f.state}
                    </b>
                    <small>
                      {' '}
                      · {name(f.actorId)} · {when(f.at)}
                    </small>
                    <p>
                      {f.data.text} {f.data.feedback} {f.data.privateNote}
                    </p>
                  </div>
                ))}
            </details>
          </>
        )}
      </div>
    </details>
  )
}
function Improvement({ f }: { f: Fact }) {
  const { facts, send, busy, name } = useLearn(),
    [text, set] = useState('')
  const last = facts.find((r) => r.parentId === f.id)
  return (
    <div className="learn-well time-stack">
      <Ref id={f.revisionId!} />
      <b>
        {name(f.userId)} · {last?.state ?? 'Submitted'}
      </b>
      <p>
        {f.data.text} · {f.data.explanation}
      </p>
      <p>{f.data.replacement}</p>
      <p>{last?.data.text}</p>
      {pending(facts, f) && (
        <>
          <Text label="Review explanation" value={text} change={set} />
          <div className="clock-row">
            {['Draft created', 'Clarification', 'Declined', 'Already resolved'].map((state) => (
              <button
                key={state}
                className="secondary"
                disabled={busy || !text.trim()}
                onClick={() => send({ op: 'outcome', record: f.id, state, text })}
              >
                {state === 'Draft created' ? 'Accept into new draft' : state}
              </button>
            ))}
          </div>
        </>
      )}
    </div>
  )
}
export function Management() {
  const { items, facts, categories, send, name, when } = useLearn()
  const [filter, choose] = useState('All')
  return (
    <>
      <section className="panel time-stack">
        <h2>Training management</h2>
        <div className="clock-row">
          {kinds.map((k) => (
            <Link key={k} className="secondary" to={'/training/new/' + k}>
              Create {k.toLowerCase()}
            </Link>
          ))}
        </div>
        <details className="learn-fold">
          <summary>Knowledge categories</summary>
          <Comment
            label="Create category"
            action={(name) => send({ op: 'category', name, retired: false })}
          />
          {categories
            .filter((k) => k.id !== k.name)
            .map((k) => (
              <button
                className="text-btn"
                key={k.id}
                onClick={() => send({ op: 'category', name: k.name, id: k.id, retired: !k.retired })}
              >
                {k.retired ? 'Restore' : 'Retire'} {k.name}
              </button>
            ))}
        </details>
        <Choice
          label="Content"
          value={filter}
          change={choose}
          options={choices(['All', ...kinds, 'Draft', 'Pending review', 'Archived'])}
        />
        {items
          .filter(
            (i) =>
              filter === 'All' ||
              i.kind === filter ||
              i.history[0].stage === filter ||
              (i.archived && filter === 'Archived'),
          )
          .map((i) => (
            <ManageItem key={i.id} item={i} />
          ))}
      </section>
      <Queue />
      <section className="panel time-stack">
        <h2>Questions and instructional improvements</h2>
        {facts
          .filter((f) => f.kind === 'Help')
          .map((f) => (
            <div className="learn-well" key={f.id}>
              {name(f.userId)} · {when(f.at)}
              <Ref id={f.revisionId!} />
              <p>{f.data.text}</p>
              <Link className="learn-link" to={'/messages/new?person=' + f.userId}>
                Contact partner
              </Link>
            </div>
          ))}
        {facts
          .filter((f) => f.kind === 'Suggestion')
          .map((f) => (
            <Improvement f={f} key={f.id} />
          ))}
      </section>
    </>
  )
}
export function Coverage({ user }: { user?: string }) {
  const { current, standing, data, gates, name, when, facts } = useLearn()
  const people = data.members.filter((p) => p.status === 'ACTIVE')
  const skills = current.filter((v) => v.kind === 'Qualification')
  const study = new Set(
    facts
      .filter(
        (f) =>
          f.kind === 'Enrollment' &&
          !facts.some((k) => k.kind === 'Completion' && k.parentId === f.id) &&
          people.some((p) => p.id === f.userId),
      )
      .map((r) => r.userId),
  )
  const work = [
    ...data.schedule.shifts
      .filter((s) => s.end > data.now && s.state === 'Published')
      .map((s) => ({ id: s.id, title: s.title, url: '/schedule/shift/', minimum: s.minimum })),
    ...data.tasks.rows
      .filter((t) => !['Completed', 'Cancelled', 'Draft'].includes(t.state))
      .map((t) => ({ id: t.id, title: t.title, url: '/tasks/item/', minimum: 0 })),
  ]
  return (
    <>
      <section className="panel time-stack">
        <h2>{user ? name(user) : 'Qualification coverage'}</h2>
        <p>
          {study.size} active partners with training in progress ·{' '}
          {
            current.filter(
              (r) =>
                r.kind === 'Course' &&
                r.data.modules.some(
                  (m) => m.exercise || m.questions.some((q) => q.type === 'Practical demonstration'),
                ),
            ).length
          }{' '}
          courses with practical review ·{' '}
          {
            facts.filter((r) => r.kind === 'Request' && r.state === 'External' && pending(facts, r))
              .length
          }{' '}
          outstanding external checks
        </p>
        {skills.map((v) => {
          const count = standing.filter((s) => s.id === v.itemId && s.valid).length
          return (
            <section key={v.id} className="learn-well">
              <Ref id={v.id} />
              <b>
                {count} currently qualified {count === 1 ? '· Single person coverage' : ''}
              </b>
              {people
                .filter((p) => !user || p.id === user)
                .map((p) => {
                  const row = standing.find((s) => s.id === v.itemId && s.userId === p.id)
                  return (
                    <div key={p.id} className="clock-row spread">
                      <span>{p.name}</span>
                      <span>
                        {row?.status} {row?.until && ' · ' + when(row.until)}
                      </span>
                    </div>
                  )
                })}
            </section>
          )
        })}
      </section>
      <section className="panel time-stack">
        <h2>Staffing review</h2>
        {work
          .filter((w) => gates[w.id])
          .map((w) => {
            const rows = gates[w.id],
              count = rows.filter((g) => !g.open && !g.affected && g.mode === 'Independent').length
            return (
              <section className="learn-well" key={w.id}>
                <Link className="learn-link" to={w.url + w.id}>
                  {w.title}
                </Link>
                {count < w.minimum && (
                  <b>
                    Below independent staffing minimum · {count} / {w.minimum}
                  </b>
                )}
                {rows.map((g) => (
                  <p key={g.slot}>
                    {g.label} · {g.mode} ·{' '}
                    {g.affected
                      ? 'Assignment requires review'
                      : !g.open
                        ? 'Assigned'
                        : g.count
                          ? 'Eligible participants · ' + g.eligible?.map(name).join(', ')
                          : 'No eligible participants'}
                  </p>
                ))}
              </section>
            )
          })}
      </section>
      <Queue />
    </>
  )
}
