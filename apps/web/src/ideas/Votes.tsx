import { useState } from 'react'
import { formats, type Idea, type Ballot } from '../../../../packages/shared/ideas'
import { localInstant } from '../../../../packages/shared/time'
import { choices, Text, Choice, list } from '../training/common'
import { Action, useIdeas } from './common'
const privacy =
  'Voluntary, nonbinding and equally weighted. Only you can see your selection here. Database administrators can inspect records. Small groups may infer choices from totals.'
const percent = (n: number, total: number) => (total ? ((n * 100) / total).toFixed(1) + '%' : '—')
export function Results({ b }: { b: Ballot }) {
  const r = b.result
  if (!r) return null
  const max = Math.max(...r.counts)
  return (
    <div className="learn-well time-stack">
      <h3>Advisory result</h3>
      <div className="idea-stats">
        <span>
          Eligible<b>{r.eligible}</b>
        </span>
        <span>
          Cast<b>{r.total}</b>
        </span>
        <span>
          Did not vote<b>{r.absent}</b>
        </span>
      </div>
      <p>
        Participation · {percent(r.total, r.eligible)} ({r.total} of {r.eligible} eligible)
      </p>
      {b.choices.map((v, k) => (
        <div key={v}>
          <div className="clock-row spread">
            <b>{v}</b>
            <span>
              {r.counts[k]} of {r.total} cast · {percent(r.counts[k], r.total)}
            </span>
          </div>
          <progress aria-label={v} value={r.counts[k]} max={r.total || 1} />
        </div>
      ))}
      <small>
        {!r.total
          ? 'No votes cast.'
          : r.counts.filter((n) => n === max).length > 1
            ? 'Tied for the most selections.'
            : max === r.total
              ? 'Unanimous among votes cast.'
              : 'No minimum turnout.'}{' '}
        {b.format === formats[1] ? 'An abstention counts as a vote.' : 'No separate abstention choice.'}{' '}
        Decisions remain with the owner.
      </small>
    </div>
  )
}
export function Vote({ b, i }: { b: Ballot; i: Idea }) {
  const { when, data, send, change, admin, busy, name } = useIdeas(i)
  const [selection, pick] = useState(b.mine?.choice ?? -1),
    [version] = useState(b.mine?.version ?? 0)
  const v = i.history.find((v) => v.number === b.number)!
  const active = b.state === 'Open'
  return (
    <section id={'ballot-' + b.id} className="panel time-stack">
      <span className="learn-kind">
        Advisory ballot · {b.state} · v{b.number}
      </span>
      <h2>{b.title}</h2>
      <b>
        {v.data.title} · prepared by {name(b.actorId)}
      </b>
      <p>{b.explanation}</p>
      {b.supporting && <p>{b.supporting}</p>}
      <small>
        Opens {when(b.opens)}
        <br />
        Deadline {when(b.closes)}
        {b.ended && (
          <>
            <br />
            {b.state} {when(b.ended)}
          </>
        )}
      </small>
      {b.result ? (
        <Results b={b} />
      ) : active && b.included ? (
        <fieldset className="time-stack">
          <legend>Your confidential selection</legend>
          <p>{privacy}</p>
          {b.choices.map((o, k) => (
            <label className="idea-radio" key={k}>
              <input type="radio" name={b.id} checked={selection === k} onChange={() => pick(k)} />
              {o}
            </label>
          ))}
          <small>
            {b.eligible} eligible ·{' '}
            {b.mine ? 'Your recorded choice · ' + b.choices[b.mine.choice] : 'No selection recorded.'}{' '}
            You may change it before closing.
          </small>
          <button
            className="primary"
            disabled={busy || selection === -1 || selection === b.mine?.choice || data.now >= b.closes}
            onClick={() =>
              send({ op: 'Vote', ballot: b.id, revision: v.id, choice: selection, version })
            }
          >
            {b.mine ? 'Change my vote' : 'Record my vote'}
          </button>
        </fieldset>
      ) : (
        <p>
          {b.choices.join(' · ')}
          <br />
          {active
            ? 'You were outside the opening roster.'
            : b.state === 'Scheduled'
              ? 'Eligibility is fixed at opening.'
              : 'Cancelled. No result issued.'}
        </p>
      )}
      {admin && ['Scheduled', 'Open'].includes(b.state) && (
        <>
          <Action
            label="Cancel ballot"
            run={(text) => change('Cancel ballot', { text, ballot: b.id })}
          />
          {active && (
            <Action
              label="Close ballot early"
              run={(text) => change('Close ballot', { text, ballot: b.id })}
            />
          )}
        </>
      )}
    </section>
  )
}
export function Prepare({ i }: { i: Idea }) {
  const { change, data } = useIdeas(i),
    [format, set] = useState<string>(formats[0]),
    [title, name] = useState(i.history[0].data.title),
    [options, write] = useState(''),
    [opens, start] = useState(''),
    [closes, end] = useState(''),
    [supporting, add] = useState(''),
    [error, warn] = useState('')
  return (
    <Action
      label="Prepare advisory ballot"
      button={opens ? 'Schedule ballot' : 'Open ballot now'}
      explain="Ballot explanation"
      run={async (explanation) => {
        try {
          return await change('Ballot', {
            details: {
              format,
              title,
              explanation,
              supporting,
              choices: format === formats[2] ? list(options) : [],
              opens: opens ? localInstant(opens, data.zone) : null,
              closes: localInstant(closes, data.zone),
            },
          })
        } catch {
          warn('Choose an unambiguous deadline and opening in the business time zone.')
          return false
        }
      }}
      disabled={!title || !closes}
    >
      <p>
        Locks v{i.history[0].number} and its wording until closed or cancelled. Cancel with an
        explanation to replace a deadline. {privacy}
      </p>
      <Text label="Ballot title" short value={title} change={name} />
      <Choice label="Format" options={choices(formats)} value={format} change={set} />
      {format === formats[2] && (
        <Text label="Alternatives · one per line" value={options} change={write} />
      )}
      <Text label="Supporting information (optional)" value={supporting} change={add} />
      <small>Business time · {data.zone}</small>
      <label>
        Open at (blank for now)
        <input type="datetime-local" value={opens} onChange={(e) => start(e.target.value)} />
      </label>
      <label>
        Close at
        <input type="datetime-local" value={closes} onChange={(e) => end(e.target.value)} />
      </label>
      {error && <p role="alert">{error}</p>}
    </Action>
  )
}
