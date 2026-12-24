import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Choice, choices, Checks, Toggle } from '../training/common'
import {
  outcomeLabels,
  outcomes,
  planLabels,
  progressLabels,
  approved,
  implemented,
  latest,
  type Idea,
} from '../../../../packages/shared/ideas'
import { status } from '../../../../packages/shared/tasks'
import { useIdeas, Action, Notes } from './common'

export function Plan({ i }: { i: Idea }) {
  const { change, admin, work, taskOptions, me, people, learning, data, busy, name } = useIdeas(i)
  const plan = latest(i, 'Plan'),
    d = plan?.data,
    reply = i.events.find((e) => plan && e.data.plan === plan.id)
  const running = approved.includes(i.state),
    accepted = reply?.kind === 'Accept coordination'
  const [details, edit] = useState<Record<string, string>>(
      () =>
        Object.fromEntries(Object.entries(d ?? {}).filter(([, v]) => typeof v === 'string')) as Record<
          string,
          string
        >,
    ),
    [skills, set] = useState<string[]>(Array.isArray(d?.skills) ? d.skills : []),
    [progress, update] = useState<Record<string, string>>({}),
    [outcome, report] = useState<Record<string, string>>({}),
    [result, pick] = useState<string>(outcomes[0]),
    [confirm, agree] = useState(false),
    [task, select] = useState('')
  const send = (action: string, fields: object = {}) =>
    change('Implementation', { command: { action, ...fields } })
  const items = i.tasks.map((id) => data.tasks.rows.find((t) => t.id === id)!).filter(Boolean)
  if (!plan && !running && !implemented.includes(i.state)) return null
  return (
    <section className="panel time-stack">
      <h2>Implementation · {i.state}</h2>
      {d && (
        <>
          <h3>{d.title}</h3>
          <p>
            Coordinator · {name(String(d.user))} ·{' '}
            {accepted ? 'Accepted' : reply ? 'Declined' : 'Awaiting consent'}
          </p>
          <p>{d.steps}</p>
          {d.target && (
            <small>
              Target {d.target} · Review {d.review || 'unscheduled'}
            </small>
          )}
          {running && !reply && me.id === d.user && (
            <div className="clock-row">
              <button className="primary" disabled={busy} onClick={() => send('Accept coordination')}>
                Accept coordination
              </button>
              <button className="secondary" disabled={busy} onClick={() => send('Decline coordination')}>
                Decline coordination
              </button>
            </div>
          )}
          {items.length ? (
            <>
              <b>
                {items.filter((t) => t.state === 'Completed').length} of {items.length} visible tasks
                completed
              </b>
              {items.map((t) => (
                <Link key={t.id} className="learn-link" to={'/tasks/item/' + t.id}>
                  {t.title} · {status(t, data.now)}
                  {t.people.length ? ' · ' + t.people.map(name).join(', ') : ''}
                </Link>
              ))}
            </>
          ) : (
            <small>No published implementation tasks yet.</small>
          )}
        </>
      )}
      {running && admin && (
        <>
          <Action
            label={plan ? 'Revise plan' : 'Create plan'}
            explain="Implementation notes"
            run={(text) => send('Plan', { text, details: { ...details, skills } })}
            disabled={!details.title || !details.user || !details.steps || !details.category}
          >
            <p>
              Each step can become a draft with the previous step as its prerequisite. Changes require
              fresh consent and leave existing tasks intact.
            </p>
            <Choice
              label="Proposed coordinator"
              value={details.user ?? ''}
              change={(user) => edit({ ...details, user })}
              options={[['', 'Select a partner'], ...people]}
            />
            <Choice
              label="Work category"
              value={details.category ?? ''}
              change={(category) => edit({ ...details, category })}
              options={[['', 'Select category'], ...work]}
            />
            <Notes labels={planLabels} data={details} set={edit} />
            <Choice
              label="Team procedure"
              value={details.procedure ?? ''}
              change={(procedure) => edit({ ...details, procedure })}
              options={[
                ['', 'None'],
                ...learning
                  .filter((v) => v.kind === 'Procedure')
                  .map((v) => [v.id, v.data.title] as [string, string]),
              ]}
            />
            <Checks
              label="Required qualifications"
              value={skills}
              change={set}
              options={learning
                .filter((v) => v.kind === 'Qualification')
                .map((v) => [v.itemId, v.data.title])}
            />
          </Action>
          {d && (
            <>
              {!i.generated && accepted && (
                <Action
                  label="Generate draft tasks"
                  explain=""
                  run={() => send('Generate', { confirm })}
                  disabled={!confirm}
                >
                  <Toggle
                    label="Create one voluntary, unassigned draft per step. I will review and publish each separately."
                    value={confirm}
                    change={agree}
                  />
                </Action>
              )}
              <Action
                label="Link existing task"
                explain=""
                button="Confirm task link"
                disabled={!task}
                run={() => send('Link task', { task, confirm: true })}
              >
                <Choice
                  label="Published task"
                  value={task}
                  change={select}
                  options={[['', 'Choose task'], ...taskOptions.filter(([id]) => !i.tasks.includes(id))]}
                />
              </Action>
              <Action
                label="Record implementation complete"
                run={(text) => send('Implemented', { text })}
              />
            </>
          )}
        </>
      )}
      {d && running && (admin || (accepted && d.user === me.id)) && (
        <Action
          label="Update progress"
          explain="Update"
          run={(text) => send('Progress', { text, details: progress })}
        >
          <Notes labels={progressLabels} data={progress} set={update} />
        </Action>
      )}
      {d && admin && (running || implemented.includes(i.state)) && (
        <Action
          label="Record outcome"
          explain="Actual observations"
          run={(text) => send('Outcome', { text, details: { ...outcome, result } })}
          disabled={!outcome.expectations || !outcome.followup}
        >
          <p>
            Manually reported. Include expectations, observations and follow-up. Record completion first
            unless work failed or stopped.
          </p>
          <Choice label="Reported result" options={choices(outcomes)} value={result} change={pick} />
          <Notes labels={outcomeLabels} data={outcome} set={report} />
        </Action>
      )}
      {admin && i.state === 'Outcome review' && (
        <Action label="Close implementation" run={(text) => send('Close', { text })} />
      )}
    </section>
  )
}
