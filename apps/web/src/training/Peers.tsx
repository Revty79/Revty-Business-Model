import { useState } from 'react'
import { Link } from 'react-router-dom'
import { localInstant } from '../../../../packages/shared/time'
import { useLearn, Choice, Text, Comment } from './common'
export function Peers() {
  const { data, me, own, facts, send, busy, name, when } = useLearn()
  const offer = own.find((f) => f.kind === 'Skills')
  const [topic, edit] = useState(offer?.data.text ?? ''),
    [term, type] = useState(''),
    [user, select] = useState(''),
    [text, set] = useState(''),
    [at, start] = useState('')
  const partners = data.members.filter((m) => m.status === 'ACTIVE' && m.id !== me.id)
  const directory = partners
    .map((m) => ({
      id: m.id,
      name: name(m.id),
      skills:
        facts.find((r) => r.userId === m.id && r.kind === 'Skills' && r.state === 'Share')?.data.text ??
        '',
    }))
    .filter((m) => (m.name + ' ' + m.skills).toLowerCase().includes(term.toLowerCase()))
  const [error, warn] = useState('')
  const request = async () => {
    warn('')
    try {
      if (await send({ op: 'peer', intent: 'Request', user, text, at: localInstant(at, data.zone) })) {
        set('')
        start('')
      }
    } catch {
      warn('Check the session date and local time.')
    }
  }
  return (
    <>
      <section className="panel time-stack">
        <h2>Peer learning</h2>
        <p>
          Share knowledge voluntarily. A listed skill describes what a partner offers to explain. Formal
          verification is separate.
        </p>
        <details className="learn-fold">
          <summary>
            My teaching availability · {offer?.state === 'Share' ? 'Listed' : 'Unlisted'}
          </summary>
          <Text label="Topics I can help with and availability" value={topic} change={edit} />
          <p>Visible to active partners. Keep personal and credential details private.</p>
          <button
            className="secondary"
            disabled={busy || !topic.trim()}
            onClick={() => send({ op: 'peer', intent: 'Share', text: topic })}
          >
            Volunteer to teach
          </button>
          {offer?.state === 'Share' && (
            <button
              className="text-btn"
              disabled={busy}
              onClick={() => send({ op: 'peer', intent: 'Withdraw', text: '' })}
            >
              Withdraw listing
            </button>
          )}
        </details>
        <label>
          Find a partner or skill
          <input type="search" value={term} onChange={(e) => type(e.target.value)} />
        </label>
        <div className="learn-cards">
          {directory.map((m) => (
            <article className="learn-well" key={m.id}>
              <b>{m.name}</b>
              <p>{m.skills || 'No topics listed'}</p>
              <a href="#request" className="learn-link" onClick={() => select(m.id)}>
                Request training
              </a>
            </article>
          ))}
        </div>
      </section>
      <section id="request" className="panel time-stack">
        <h2>Arrange a joint session</h2>
        <Choice
          label="Ask a partner"
          options={[['', 'Choose partner'], ...partners.map((m) => [m.id, m.name] as [string, string])]}
          value={user}
          change={select}
        />
        <Text label="Subject and meeting details" value={text} change={set} />
        <label>
          Proposed time · {data.zone}
          <input type="datetime-local" value={at} onChange={(e) => start(e.target.value)} />
        </label>
        {error && <p role="alert">{error}</p>}
        <button className="primary" disabled={busy || !user || !text.trim() || !at} onClick={request}>
          Send training request
        </button>
      </section>
      <section className="panel time-stack">
        <h2>Joint sessions and history</h2>
        <p>
          Each participant records their own activity on their existing clock. A session adds no hours.
          Normal review and equal time value apply. Keep activity descriptions suitable for shared time
          history.
        </p>
        {facts
          .filter((f) => f.kind === 'Peer' && !f.parentId)
          .map((f) => {
            const teacher = f.userId === me.id,
              other = teacher ? f.actorId : f.userId
            const events = facts.filter((r) => r.parentId === f.id)
            const accepted = events.some((r) => r.state === 'Accept'),
              closed = events.some((r) => r.state === 'Cancel' || r.state === 'Decline')
            return (
              <article className="learn-well time-stack" key={f.id}>
                <h3>
                  {teacher ? 'Teaching' : 'Learning'} with {name(other)}
                </h3>
                <b>{when(f.effective!)}</b>
                <p>{f.data.text}</p>
                <small>
                  Requested by {name(f.actorId)} · {when(f.at)}
                </small>
                {events
                  .slice()
                  .reverse()
                  .map((r) => (
                    <p key={r.id}>
                      {name(r.actorId)} · {r.state} · {when(r.at)} {r.data.text}
                    </p>
                  ))}
                {!closed && (
                  <>
                    <Link className="learn-link" to={'/messages/new?person=' + other}>
                      Discuss details
                    </Link>
                    {!events.some((e) => e.workId) && (
                      <div className="clock-row">
                        {(teacher && !accepted ? ['Accept', 'Decline'] : ['Cancel']).map((intent) => (
                          <button
                            className="secondary"
                            disabled={busy}
                            key={intent}
                            onClick={() => send({ op: 'peer', parent: f.id, text: '', intent })}
                          >
                            {intent} session
                          </button>
                        ))}
                      </div>
                    )}
                    {accepted &&
                      f.effective! <= data.now &&
                      !events.some((e) => e.actorId === me.id && e.workId) && (
                        <Comment
                          label={teacher ? 'Record teaching activity' : 'Record learning activity'}
                          action={(text) => send({ op: 'peer', intent: 'Record', parent: f.id, text })}
                        />
                      )}
                  </>
                )}
              </article>
            )
          })}
      </section>
    </>
  )
}
