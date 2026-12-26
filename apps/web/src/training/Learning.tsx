import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  manual,
  pending,
  documentKind,
  external,
  type Revision,
  type Fact,
  type Question,
} from '../../../../packages/shared/learning'
import { useLearn, Text, Toggle, Comment, Ref, Body, route, Choice } from './common'

function order(length: number, shuffle: boolean) {
  const a = Array.from({ length }, (_, i) => i)
  if (shuffle)
    for (let i = length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1))
      ;[a[i], a[j]] = [a[j], a[i]]
    }
  return a
}
function Answer({
  q,
  value,
  set,
  shuffle,
}: {
  q: Question
  value: string | number[]
  set: (v: number[] | string) => void
  shuffle: boolean
}) {
  const [keys] = useState(() => order(q.options.length, shuffle))
  const multi = q.type === 'Multiple choice'
  return (
    <fieldset className="learn-well">
      <legend>
        {q.prompt} {q.required ? '· Required' : ''}
      </legend>
      {typeof value === 'string' ? (
        <Text label={q.type} value={value} change={set} />
      ) : (
        keys.map((i) => (
          <label key={i} className="tick">
            <input
              type={multi ? 'checkbox' : 'radio'}
              checked={value.includes(i)}
              onChange={() =>
                set(!multi ? [i] : value.includes(i) ? value.filter((n) => n !== i) : [...value, i])
              }
            />
            {q.options[i]}
          </label>
        ))
      )}
    </fieldset>
  )
}
function Module({ v, index, en }: { v: Revision; index: number; en: Fact }) {
  const { own, send, busy, when, data } = useLearn()
  const d = v.data,
    m = d.modules[index]
  const [keys] = useState(() => order(m.questions.length, d.shuffle))
  const [answers, write] = useState<(string | number[])[]>(() =>
    m.questions.map((q) => (manual(q) ? '' : [])),
  )
  const [text, type] = useState('')
  const events = own.filter((r) => r.parentId === en.id && r.data.index === index)
  const tries = events.filter((r) => r.kind === 'Attempt')
  const done = events.some((r) => r.kind === 'Module')
  const prior = tries[0],
    decision = prior && own.find((f) => f.parentId === prior.id && f.kind === 'Decision')
  const waiting = prior?.state === 'Pending' && !decision,
    review = !!m.exercise || m.questions.some(manual)
  const locked =
    d.sequential &&
    index > 0 &&
    !own.some((f) => f.parentId === en.id && f.kind === 'Module' && f.data.index === index - 1)
  const limit = d.attempts > 0 && tries.length >= d.attempts
  const next = prior && (decision ?? prior).at + d.wait * 60000
  const needsReading = m.reading.some(
    (id) =>
      !own.some(
        (f) => f.revisionId === id && f.kind === 'Acknowledgment' && (!f.until || f.until > data.now),
      ),
  )
  return (
    <details className="learn-fold" open={!locked && !done}>
      <summary>
        {index + 1}. {m.title} ·{' '}
        {done ? 'Completed' : waiting ? 'Review pending' : locked ? 'Earlier module required' : 'Open'}
      </summary>
      <div className="time-stack">
        <p>{m.body}</p>
        {m.reading.map((id) => (
          <Ref key={id} id={id} />
        ))}
        {needsReading && <b>Review and acknowledge the reading above.</b>}
        {tries.map((r) => {
          const result = own.find((f) => f.parentId === r.id && f.kind === 'Decision') ?? r
          return (
            <div className="learn-well" key={r.id}>
              Attempt {r.data.number} · {when(r.at)} · {result.state}{' '}
              {result.data.score !== undefined && Math.round(result.data.score * 100) / 100 + '%'}
              <p>{result.data.feedback}</p>
            </div>
          )
        })}
        {!done &&
          !waiting &&
          !locked &&
          !needsReading &&
          (limit ? (
            <p>Attempt limit reached. Contact management for review.</p>
          ) : next && next > data.now ? (
            <p>Retake available {when(next)}</p>
          ) : (
            <>
              {keys.map((i) => (
                <Answer
                  key={i}
                  q={m.questions[i]}
                  value={answers[i]}
                  set={(val) => write(answers.map((a, j) => (i === j ? val : a)))}
                  shuffle={d.shuffleAnswers}
                />
              ))}
              {m.exercise && <Text label={m.exercise} value={text} change={type} />}
              <button
                className="primary"
                disabled={busy}
                onClick={() => send({ op: 'submit', revision: v.id, index, answers, text })}
              >
                {review
                  ? 'Request practical or written review'
                  : m.questions.length
                    ? 'Submit assessment'
                    : 'Complete module'}
              </button>
            </>
          ))}
      </div>
    </details>
  )
}
function Course({ v, current }: { v: Revision; current: boolean }) {
  const { own, send, busy, needs, when, items, data } = useLearn()
  const d = v.data,
    history = own.filter((r) => r.revisionId === v.id)
  const en = history.find((r) => r.kind === 'Enrollment'),
    done = en && history.find((r) => r.parentId === en.id && r.kind === 'Completion')
  const modules = history.filter((f) => f.kind === 'Module' && f.parentId === en?.id)
  const pending = !!needs[v.itemId]?.length
  const qualifications = items.filter(
    (i) => !i.archived && i.kind === 'Qualification' && i.current?.data.prerequisites.includes(v.itemId),
  )
  return (
    <>
      <p>{d.objectives}</p>
      <small>
        {d.audience} {d.minutes > 0 && '· ' + d.minutes + ' estimated minutes'} ·{' '}
        {d.sequential ? 'In order' : 'Any order'} · Passing score {d.pass}% and required answers
      </small>
      {qualifications.map((q) => (
        <Ref key={q.id} id={q.id} />
      ))}
      {done && (
        <p className="time-tip">
          Completed {when(done.at)} {done.until && ' · Renewal ' + when(done.until)}
        </p>
      )}
      {!en && (
        <ol>
          {d.modules.map((m, i) => (
            <li key={i}>{m.title}</li>
          ))}
        </ol>
      )}
      {en && (
        <b>
          {modules.length} of {d.modules.length} modules complete
        </b>
      )}
      {current &&
        !pending &&
        (!en ||
          (done?.until && done.until <= data.now) ||
          qualifications.some(
            (q) =>
              q.current?.data.retrain &&
              own.some((r) => r.itemId === q.id && r.kind === 'Credential' && r.at > en.at),
          ) ||
          history.some((r) => r.kind === 'Assignment' && r.state === 'Retraining' && r.at > en.at)) && (
          <button
            className="primary"
            disabled={busy}
            onClick={() => send({ op: 'enroll', revision: v.id })}
          >
            {en ? 'Begin retraining' : 'Enroll in course'}
          </button>
        )}
      {en &&
        !pending &&
        d.modules.map((_, index) => <Module key={en.id + index} index={index} en={en} v={v} />)}
    </>
  )
}
function Qualification({ v }: { v: Revision }) {
  const { send, busy, own, standing, needs, name, when, me } = useLearn(),
    d = v.data
  const [isExternal, toggle] = useState(external(d)),
    [issuer, set] = useState(isExternal ? d.issuer : ''),
    [reference, ref] = useState(''),
    [date, start] = useState(''),
    [until, end] = useState(''),
    [text, type] = useState('')
  const history = own.filter((f) => f.itemId === v.itemId),
    s = standing.find((s) => s.id === v.itemId && s.userId === me.id)
  const waiting = history.some(
    (f) => f.kind === 'Request' && f.revisionId === v.id && pending(history, f),
  )
  return (
    <>
      <b>
        {d.credential} · {s?.status ?? 'Not started'}
      </b>
      <p>{d.responsibilities}</p>
      <p>
        {d.issuer} {d.renew ? ' · Renewal every ' + d.renew + ' days' : ' · No standard renewal period'}
      </p>
      {d.practical.length > 0 && (
        <>
          <h3>Demonstration checklist</h3>
          <ol>
            {d.practical.map((k) => (
              <li key={k}>{k}</li>
            ))}
          </ol>
        </>
      )}
      {d.automatic && <p>Recorded after the listed requirements are met.</p>}
      {s?.valid && s.until && (
        <p>Validity ends {when(s.until)}. Submit renewed evidence before this time.</p>
      )}
      {waiting ? (
        <p className="time-tip">
          Verification pending. Only an independent authorized reviewer may decide.
        </p>
      ) : (
        !needs[v.itemId]?.length && (
          <details className="learn-fold">
            <summary>{s?.valid ? 'Request renewal' : 'Request verification'}</summary>
            <div className="time-stack">
              <p>
                Revty records a review. It does not issue external certificates. Provide a private
                reference only. Do not upload documents.
              </p>
              {!external(d) && d.practical.length > 0 && (
                <Toggle
                  label="Submit independent external evidence"
                  value={isExternal}
                  change={(v) => {
                    toggle(v)
                    set('')
                    ref('')
                    start('')
                    end('')
                  }}
                />
              )}
              {isExternal && (
                <>
                  <Text short label="Issuer" value={issuer} change={set} />
                  <Text short label="Private credential reference" value={reference} change={ref} />
                  <div className="time-pair">
                    <label>
                      Effective date
                      <input type="date" value={date} onChange={(e) => start(e.target.value)} />
                    </label>
                    <label>
                      Valid through
                      <input type="date" value={until} onChange={(e) => end(e.target.value)} />
                    </label>
                  </div>
                </>
              )}
              <Text
                label="Verification details or practical evaluation request"
                value={text}
                change={type}
              />
              <button
                className="primary"
                disabled={busy || !text.trim()}
                onClick={() =>
                  send({
                    op: 'request',
                    revision: v.id,
                    issuer,
                    reference,
                    text,
                    date,
                    until,
                    external: isExternal,
                  })
                }
              >
                {isExternal ? 'Submit credential information' : 'Request practical evaluation'}
              </button>
            </div>
          </details>
        )
      )}
      <h3>My verification history</h3>
      {history
        .filter((f) => ['Credential', 'Request', 'Evaluation', 'Supervision'].includes(f.kind))
        .map((f) => (
          <div key={f.id} className="learn-well">
            <b>{f.state}</b> · {name(f.actorId)} · {when(f.at)}
            <p>
              {f.data.text} {f.data.feedback}
            </p>
            {f.effective && <small>Effective {when(f.effective)} </small>}
            {f.until && <small>Expires {when(f.until)}</small>}
          </div>
        ))}
    </>
  )
}
function Article({ v }: { v: Revision }) {
  const { send, busy, own, data } = useLearn()
  const [text, type] = useState(''),
    [explanation, set] = useState(''),
    [replacement, write] = useState('')
  const acknowledged = own.find(
    (f) => f.kind === 'Acknowledgment' && f.revisionId === v.id && (!f.until || f.until > data.now),
  )
  const work = [
    ...data.tasks.rows.map((t) => ({ id: t.id, title: t.title, url: '/tasks/item/' + t.id })),
    ...data.schedule.shifts.map((s) => ({ id: s.id, title: s.title, url: '/schedule/shift/' + s.id })),
  ]
  return (
    <>
      <p>{v.data.responsibilities}</p>
      <Body d={v.data} />
      {work
        .filter((w) => v.data.work.includes(w.id))
        .map((w) => (
          <Link key={w.id} className="learn-link" to={w.url}>
            {w.title}
          </Link>
        ))}
      <div className="learn-well time-stack">
        <p>
          Confirm only that you reviewed this version. This does not establish competence, accept a shift
          or change compensation.
        </p>
        {acknowledged ? (
          <b>Reviewed · v{v.number}</b>
        ) : (
          <button
            className="secondary"
            disabled={busy}
            onClick={() => send({ op: 'ack', revision: v.id })}
          >
            Acknowledge this version
          </button>
        )}
      </div>
      <details className="learn-fold">
        <summary>Suggest an instructional correction</summary>
        <div className="time-stack">
          <Text label="Suggested correction" value={text} change={type} />
          <Text label="Explanation" value={explanation} change={set} />
          <Text label="Proposed wording · optional" value={replacement} change={write} />
          <button
            className="secondary"
            disabled={busy || !text.trim() || !explanation.trim()}
            onClick={async () => {
              if (await send({ op: 'suggest', revision: v.id, text, explanation, replacement })) {
                type('')
                set('')
                write('')
              }
            }}
          >
            Send correction
          </button>
        </div>
      </details>
      {own
        .filter((f) => f.kind === 'Suggestion' && f.revisionId === v.id)
        .map((f) => {
          const reply = own.find((r) => r.parentId === f.id)
          return (
            <div key={f.id}>
              {f.data.text} · {reply?.state ?? 'Submitted'}
              <p>{reply?.data.text}</p>
              {reply?.state === 'Clarification' && (
                <Comment
                  label="Reply to clarification"
                  action={(text) => send({ op: 'outcome', record: f.id, state: 'Reply', text })}
                />
              )}
            </div>
          )
        })}
    </>
  )
}
export function Reader({ v }: { v: Revision }) {
  const { send, own, admin, busy, items, find, when, name, needs, mine, data } = useLearn()
  const item = items.find((i) => i.id === v.itemId)!,
    current = item.current?.id === v.id && !item.archived
  const d = v.data,
    clock = mine.find((e) => !e.end)
  const [other, select] = useState(''),
    compare = find(other)
  const bookmark = own.find((f) => f.kind === 'Bookmark' && f.itemId === v.itemId)?.state === 'On'
  const published = v.stage === 'Published' && !item.archived
  useEffect(() => {
    if (published) void send({ op: 'view', revision: v.id })
  }, [v.id])
  return (
    <article className="panel time-stack">
      <div className="clock-row spread">
        <b>
          {v.kind} · {d.category} · v{v.number}
        </b>
        <small>
          {current
            ? 'Current'
            : item.archived
              ? 'Archived'
              : published && v.effective <= data.now
                ? 'Superseded'
                : v.stage}
        </small>
      </div>
      <h2>{d.title}</h2>
      <Link className="resource-link" to={'/inventory?training=' + v.itemId}>
        Applicable equipment
      </Link>
      {current && !d.restricted && (
        <Link className="learn-link" to={'/ideas/new/Proposal?material=' + v.id}>
          Propose a change
        </Link>
      )}
      <p>{d.description}</p>
      <small>
        By {name(v.authorId)} · Revised {when(v.at)} · Effective {when(v.effective)}{' '}
        {d.review && ' · Review by ' + d.review}
      </small>
      <small>
        Created {when(item.history.at(-1)!.at)} · {d.tags.join(' · ')}
      </small>
      {(v.reason || d.ack || v.change !== 'Minor clarification') && (
        <div className="time-tip">
          <b>{v.change}</b> {v.reason} {d.ack && ' · Acknowledgment required'}{' '}
          {d.deadline && ' · Due ' + d.deadline}
        </div>
      )}
      {!current && item.current && !item.archived && (
        <Link className="learn-link" to={route(item.current)}>
          Read current version
        </Link>
      )}
      {published && (
        <button
          disabled={busy}
          className="secondary"
          onClick={() => send({ op: 'bookmark', revision: v.id })}
        >
          {bookmark ? 'Remove bookmark' : 'Bookmark'}
        </button>
      )}
      {d.prerequisites.length > 0 && (
        <section className="learn-well">
          <h3>Prerequisites</h3>
          {d.prerequisites.map((id) => (
            <div className="clock-row spread" key={id}>
              <Ref id={id} />
              <b>{needs[v.itemId]?.includes(id) ? 'Outstanding' : 'Satisfied'}</b>
            </div>
          ))}
        </section>
      )}
      {published && documentKind(v.kind) ? (
        <Article v={v} />
      ) : v.kind === 'Course' && published ? (
        <Course v={v} current={current} />
      ) : v.kind === 'Qualification' && current ? (
        <Qualification v={v} />
      ) : (
        <Body d={d} />
      )}
      {d.related.map((id) => (
        <Ref key={id} id={id} />
      ))}
      {published && (
        <details className="learn-fold">
          <summary>Training time and questions</summary>
          <div className="time-stack">
            <p>
              Use your normal clock for actual work. Completed activity descriptions appear in team
              history. Keep them free of private details. Reading or completing a course creates no
              hours. Unscheduled training follows the normal review process.
            </p>
            <Link className="learn-link" to="/">
              {clock ? 'Continue current working session' : 'Clock in for training'}
            </Link>
            {clock && (
              <Comment
                label="Record training activity"
                optional
                action={(text) => send({ op: 'activity', revision: v.id, text })}
              />
            )}
            <Link className="learn-link" to="/time/manual">
              Request approval for unscheduled training
            </Link>
            <Link to="/training/peers" className="learn-link">
              Arrange training with a partner
            </Link>
            <Comment
              label="Request help from management"
              action={(text) => send({ op: 'help', revision: v.id, text })}
            />
            <Link className="learn-link" to="/messages/new">
              Ask a question in Messages
            </Link>
            {d.reviewer && (
              <Link to={'/messages/new?person=' + d.reviewer} className="learn-link">
                Contact {name(d.reviewer)}
              </Link>
            )}
          </div>
        </details>
      )}
      <details className="learn-fold">
        <summary>Revision history · {item.history.length}</summary>
        {item.history.map((h) => (
          <div key={h.id} className="clock-row spread">
            <Ref id={h.id} />
            <span>
              {h.stage} · {h.change} · {h.reason}
            </span>
          </div>
        ))}
        <Choice
          label="Compare with"
          value={other}
          change={select}
          options={[
            ['', 'Choose revision'],
            ...item.history
              .filter((r) => r.id !== v.id)
              .map((r) => [r.id, 'Version ' + r.number] as [string, string]),
          ]}
        />
        {compare && (
          <div className="learn-compare">
            {[compare, v].map((r) => (
              <section key={r.id}>
                <b>
                  v{r.number} · {r.data.title}
                </b>
                <p>{r.data.description}</p>
                <Body d={r.data} />
                {r.data.modules.map((m, i) => (
                  <p key={i}>
                    {m.title} · {m.body}
                  </p>
                ))}
              </section>
            ))}
          </div>
        )}
        {admin && !item.archived && (
          <Comment
            label="Restore this version as a draft"
            action={(text) =>
              send({
                op: 'save',
                id: item.id,
                version: item.version,
                kind: item.kind,
                stage: 'Draft',
                change: v.change,
                reason: text,
                data: d,
                restore: v.id,
              })
            }
          />
        )}
      </details>
      {admin && !item.archived && (
        <Link className="learn-link" to={'/training/edit/' + item.id}>
          Edit latest revision
        </Link>
      )}
    </article>
  )
}
