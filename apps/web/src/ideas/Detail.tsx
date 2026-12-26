import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Text, Choice, choices, Ref } from '../training/common'
import {
  ongoing,
  latest,
  decisions,
  review,
  invitation,
  fields,
  prices,
  planLabels,
  outcomeLabels,
  progressLabels,
  type Idea,
  type Entry,
} from '../../../../packages/shared/ideas'
import { Action, Related, useIdeas } from './common'
import { Body } from './Editor'
import { Prepare, Vote } from './Votes'
import { Plan } from './Plan'
const labels: Record<string, string> = {
  ...planLabels,
  ...outcomeLabels,
  ...progressLabels,
  conditions: 'Conditions',
  recommendation: 'Recommendation',
  result: 'Reported result',
  disposition: 'Disposition',
}
function History({ i, e }: { i: Idea; e: Entry }) {
  const { name, when, find, work } = useLabels()
  const decision = e.kind === 'Decision',
    d = e.data
  const results = Array.isArray(d.ballots) ? d.ballots : []
  return (
    <article className={'learn-well time-stack' + (decision ? ' learn-intro' : '')}>
      <small>
        {e.scope === 'Management' ? 'Management only · ' : ''}
        {name(e.actorId)} · {when(e.at)} · v{e.number}
      </small>
      <h3>
        {decision
          ? 'Owner decision · ' + d.decision
          : e.kind === 'Outcome'
            ? 'Outcome · manually reported'
            : e.kind}{' '}
        · {e.state}
      </h3>
      {e.text && <p>{e.text}</p>}
      {decision && (
        <>
          <b>{i.history.find((v) => v.number === e.number)?.data.title}</b>
          {results.length ? (
            results.map((id) => (
              <a className="learn-link" key={id} href={'#ballot-' + id}>
                Advisory result · {i.ballots.find((b) => b.id === id)?.title}
              </a>
            ))
          ) : (
            <small>No completed advisory vote on this version at decision time.</small>
          )}
          {i.events
            .filter((r) => Array.isArray(d.recommendations) && d.recommendations.includes(r.id))
            .map((r) => (
              <p key={r.id}>
                Recommendation · {r.data.recommendation} · {r.text}
              </p>
            ))}
        </>
      )}
      {Object.entries(d).map(([k, v]) =>
        v && labels[k] ? (
          <p key={k}>
            <b>{labels[k]}</b> · {v}
          </p>
        ) : null,
      )}
      {d.user && <b>{name(String(d.user))}</b>}
      {d.category && (
        <small>Work · {work.find(([id]) => id === d.category)?.[1] ?? 'Historical category'}</small>
      )}
      {d.procedure && <Ref id={String(d.procedure)} />}
      {Array.isArray(d.skills) &&
        d.skills.map((id) => <small key={id}>Qualification · {find(id)}</small>)}
      {d.related && <Related id={String(d.related)} />}
    </article>
  )
}
function useLabels() {
  const t = useIdeas()
  return {
    ...t,
    find: (id: string) =>
      t.learning.find((v) => v.itemId === id)?.data.title ?? 'Historical requirement',
  }
}
function Review({ i }: { i: Idea }) {
  const { change, rows, owner } = useIdeas(i),
    proposal = i.kind === 'Proposal',
    open = ongoing(i)
  const [state, set] = useState<string>(review[0]),
    [recommendation, suggest] = useState('Further research'),
    [decision, choose] = useState(''),
    [conditions, add] = useState(''),
    [date, pick] = useState(''),
    [related, link] = useState(''),
    [disposition, resolve] = useState('No action')
  return (
    <section className="panel time-stack">
      <h2>Management review</h2>
      {open && (
        <>
          <Action label="Review submission" run={(text) => change('Review', { state, text })}>
            <Choice
              label="New stage"
              value={state}
              change={set}
              options={choices(proposal ? review : review.slice(0, 3))}
            />
          </Action>
          <Action
            label="Link similar idea"
            run={(text) => change('Link', { related, text })}
            disabled={!related}
          >
            <Choice
              label="Related submission"
              options={[
                ['', 'Select idea'],
                ...rows
                  .filter((r) => r.submittedAt && r.id !== i.id)
                  .map((r) => [r.id, r.history[0].data.title] as [string, string]),
              ]}
              value={related}
              change={link}
            />
          </Action>
          <Action
            label="Record recommendation"
            run={(text) => change('Recommend', { recommendation, text })}
          >
            <Choice
              label="Recommendation"
              value={recommendation}
              change={suggest}
              options={choices(['Accept', 'Reject', 'Further research'])}
            />
          </Action>
          {proposal && <Prepare i={i} />}
          {owner && (
            <Action
              label="Record owner decision"
              explain="Decision explanation"
              disabled={!decision}
              run={(text) => change('Decision', { decision, text, conditions, review: date })}
            >
              <p>
                {i.history[0].data.title} · v{i.history[0].number}. Only the owner decides. Approval
                creates no spending authority or change to financial rules.
              </p>
              {i.events
                .filter((e) => e.kind === 'Recommendation' && e.number === i.history[0].number)
                .map((e) => (
                  <History key={e.id} i={i} e={e} />
                ))}
              {!i.ballots.some((b) => b.result && b.number === i.history[0].number) && (
                <small>No completed advisory vote for this version.</small>
              )}
              <Choice
                label="Decision"
                options={[['', 'Select decision'], ...choices(decisions)]}
                value={decision}
                change={choose}
              />
              <Text label="Conditions (optional)" value={conditions} change={add} />
              <label>
                Expected review (optional)
                <input type="date" value={date} onChange={(e) => pick(e.target.value)} />
              </label>
            </Action>
          )}
        </>
      )}
      <Action label="Private management note" run={(text) => change('Private note', { text })} />
      <Action label="Append a public correction" run={(text) => change('Correction', { text })} />
      {['Closed', 'Declined', 'Withdrawn', 'Implemented', 'Converted to proposal'].includes(i.state) && (
        <Action label="Archive" run={(text) => change('Archive', { text })} />
      )}
      {i.events
        .filter((r) => r.kind === 'Report' && !i.events.some((e) => e.data.report === r.id))
        .map((r) => (
          <Action
            key={r.id}
            label="Resolve report"
            explain="Private rationale"
            run={(text) => change('Resolve', { text, report: r.id, disposition })}
          >
            <p>{r.text}</p>
            <Choice
              label="Shared disposition"
              value={disposition}
              change={resolve}
              options={choices(['No action', 'Request correction', 'Escalated'])}
            />
          </Action>
        ))}
    </section>
  )
}
function Compare({ i }: { i: Idea }) {
  const { name, when } = useIdeas(i),
    [other, pick] = useState(i.history[1]?.id ?? '')
  const old = i.history.find((v) => v.id === other),
    d = i.history[0].data
  const compare = {
    title: 'Title',
    summary: 'Summary',
    categoryName: 'Category',
    templateName: 'Template',
    ...fields,
    ...prices,
  }
  return (
    <details className="panel time-stack">
      <summary>Versions and comparison · {i.history.length}</summary>
      {old && (
        <>
          <Choice
            label="Compare with current"
            options={i.history.slice(1).map((v) => [v.id, 'v' + v.number + ' · ' + v.reason])}
            value={other}
            change={pick}
          />
          {(Object.keys(compare) as (keyof typeof compare)[])
            .filter((k) => d[k] !== old.data[k])
            .map((k) => (
              <div key={k}>
                <b>{compare[k]}</b>
                <div className="learn-compare">
                  <p>
                    v{old.number} · {old.data[k] || '—'}
                  </p>
                  <p>Now · {d[k] || '—'}</p>
                </div>
              </div>
            ))}
        </>
      )}
      {i.history.map((v) => (
        <details key={v.id} className="learn-fold">
          <summary>
            v{v.number} · {name(v.authorId)} · {v.reason}
          </summary>
          <small>{when(v.at)}</small>
          <h3>{v.data.title}</h3>
          <Body d={v.data} proposal={i.kind === 'Proposal'} />
        </details>
      ))}
    </details>
  )
}
export function Detail({ i }: { i: Idea }) {
  const { admin, me, when, name, people, change, busy, rows } = useIdeas(i),
    v = i.history[0],
    author = i.authorId === me.id,
    proposal = i.kind === 'Proposal',
    membership = invitation(i, me.id),
    collaborator = author || membership === 'Joined',
    open = ongoing(i)
  const [user, select] = useState(''),
    featured = ['Decision', 'Outcome', 'Progress']
      .map((k) => latest(i, k))
      .filter((e): e is Entry => !!e)
  const privateNotes = i.events.filter((e) => e.scope === 'Management')
  return (
    <>
      <article className="panel time-stack learn-intro">
        <span className="learn-kind">
          {i.kind} · v{v.number} · {i.state}
        </span>
        <h2>{v.data.title || 'Untitled draft'}</h2>
        <Link className="resource-link" to={'/inventory?proposal=' + i.id}>
          Related resource requests
        </Link>
        <small>
          {name(i.authorId)} · {i.submittedAt ? when(i.submittedAt) : 'Private draft'}{' '}
          {v.data.categoryName && ' · ' + v.data.categoryName}
        </small>
        {i.events
          .filter((e) => e.kind === 'Joined')
          .map((e) => (
            <small key={e.id}>Contributor · {name(e.actorId)}</small>
          ))}
        <Body d={v.data} proposal={proposal} />
        <div className="clock-row">
          {i.roomId && (
            <Link className="secondary" to={'/messages/' + i.roomId}>
              Open discussion
            </Link>
          )}
          {collaborator && (open || !i.submittedAt) && (
            <Link className="secondary" to={'/ideas/edit/' + i.id}>
              {i.submittedAt ? 'Revise' : 'Edit draft'}
            </Link>
          )}
        </div>
        {rows
          .filter((r) => r.id !== i.id && r.events.some((e) => e.data.related === i.id))
          .map((r) => (
            <Related id={r.id} key={r.id} />
          ))}
      </article>
      <Compare i={i} />
      {featured.map((e) => (
        <History key={e.id} i={i} e={e} />
      ))}
      {i.ballots.map((b) => (
        <Vote i={i} key={b.id + '-' + (b.mine?.version ?? 0)} b={b} />
      ))}
      {open && (
        <section className="panel time-stack">
          <h2>Contribution and review</h2>
          {membership === 'Invited' && (
            <div className="clock-row">
              <button
                className="primary"
                disabled={busy}
                onClick={() => change('Respond', { accept: true })}
              >
                Accept invitation
              </button>
              <button
                className="secondary"
                disabled={busy}
                onClick={() => change('Respond', { accept: false })}
              >
                Decline invitation
              </button>
            </div>
          )}
          {author && proposal && (
            <Action
              label="Invite contributor"
              explain=""
              disabled={!user}
              run={() => change('Invite', { user })}
            >
              <Choice
                label="Partner"
                value={user}
                change={select}
                options={[
                  ['', 'Choose partner'],
                  ...people.filter(
                    ([id]) => id !== me.id && !['Invited', 'Joined'].includes(invitation(i, id) ?? ''),
                  ),
                ]}
              />
            </Action>
          )}
          {collaborator && (
            <Action label="Provide clarification" run={(text) => change('Clarify', { text })} />
          )}
          {author && !proposal && (
            <Action
              label="Convert to proposal"
              explain="Why develop this into a proposal?"
              button="Publish linked proposal"
              run={(text) => change('Convert', { text })}
            />
          )}
          {proposal && (
            <Action label="Request advisory vote" run={(text) => change('Request vote', { text })} />
          )}
          {author && <Action label="Withdraw submission" run={(text) => change('Withdraw', { text })} />}
        </section>
      )}
      <Plan i={i} key={latest(i, 'Plan')?.id} />
      {i.submittedAt && (
        <>
          {admin && <Review i={i} />}
          {privateNotes.length > 0 && (
            <details className="panel time-stack">
              <summary>Private management history</summary>
              {privateNotes.map((e) => (
                <History key={e.id} e={e} i={i} />
              ))}
            </details>
          )}
          <section className="panel time-stack">
            <h2>Shared history</h2>
            {i.events
              .filter((e) => e.scope === 'Team')
              .map((e) => (
                <History key={e.id} i={i} e={e} />
              ))}
            <Action
              label="Report inappropriate content"
              explain="Private description for management"
              run={(text) => change('Report', { text })}
            >
              <p>
                Disagreement is welcome. Identify the version or entry and explain the concern. Report
                individual messages in the discussion.
              </p>
            </Action>
          </section>
        </>
      )}
    </>
  )
}
