import { useState } from 'react'
import { Link } from 'react-router-dom'
import {
  categories,
  webAddress,
  reactions,
  type Post,
  type Room,
} from '../../../../packages/shared/messages'
import { stamp } from '../time/state'
import { useChat } from './state'
import { Publish } from './Tools'

function Body({ text }: { text: string }) {
  return (
    <p className="chat-text">
      {text.split(/(https?:\/\/[^\s<>"']+)/gi).map((part, i) => {
        const href = webAddress(part)
        return href ? (
          <a key={i} target="_blank" rel="noopener noreferrer nofollow" href={href}>
            {part}
          </a>
        ) : (
          part
        )
      })}
    </p>
  )
}
function Announcement({ p }: { p: Post }) {
  const n = p.announcement!,
    { inbox, busy, send } = useChat()
  const expired = !!n.expiresAt && n.expiresAt <= inbox.now
  return (
    <>
      <b className="bulletin-label">
        {n.priority} · Version {p.version}
      </b>
      <h3>{n.title}</h3>
      {n.expiresAt && (
        <small>
          {expired ? 'Expired' : 'Expires'} · {stamp(n.expiresAt, inbox.zone)}
        </small>
      )}
      <Body text={p.body} />
      {n.link && (
        <Link className="text-btn" to={n.link}>
          Open {n.link.slice(1)}
        </Link>
      )}
      {n.requiresAck && (
        <div className="chat-stack">
          <small>Acknowledgment confirms review only. It does not imply agreement or accept work.</small>
          {n.acknowledged ? (
            <b>Acknowledged</b>
          ) : (
            !expired && (
              <button
                disabled={busy}
                className="primary"
                onClick={() =>
                  send({ action: 'ack', room: p.roomId, message: p.id, version: p.version })
                }
              >
                Acknowledge
              </button>
            )
          )}
          {n.receipts && (
            <details>
              <summary>
                Acknowledgments · {n.receipts.filter((a) => a.at).length} of {n.receipts.length}
              </summary>
              {n.receipts.map((a, i) => (
                <p key={i}>
                  {a.name} · {a.at ? stamp(a.at, inbox.zone) : 'Awaiting acknowledgment'}
                </p>
              ))}
            </details>
          )}
        </div>
      )}
      {!!n.history.length && (
        <details>
          <summary>Previous versions</summary>
          {n.history.map((h) => (
            <div key={h.version}>
              <b>
                Version {h.version} · {h.title}
              </b>
              <Body text={h.body} />
            </div>
          ))}
        </details>
      )}
    </>
  )
}

export function Bubble({
  p,
  r,
  reply,
  jump,
}: {
  p: Post
  r: Room
  reply: (p: Post) => void
  jump: (seq: number) => void
}) {
  const { send, busy, inbox, warn } = useChat()
  const mine = p.authorId === inbox.me,
    news = !!p.announcement
  const [version, record] = useState(p.version)
  const [action, choose] = useState(''),
    [text, write] = useState(''),
    [category, pick] = useState<string>(categories[0]),
    [feedback, show] = useState('')
  const shared = !['Group', 'Direct'].includes(r.kind)
  const key = { message: p.id, room: r.id }
  const change = async (cmd: object) => {
    const result = await send({ ...key, ...cmd })
    if (result) {
      choose('')
      show(action === 'report' ? 'Report submitted' : '')
    }
  }
  const form = (mode: string) => {
    record(p.version)
    choose(mode)
    write(mode === 'edit' ? p.body : '')
    show('')
  }
  const react = (emoji: string) =>
    change({ action: 'react', emoji, enabled: !p.reactions.some((v) => v.emoji === emoji && v.mine) })
  if (p.kind === 'System')
    return (
      <p className="chat-event">
        {p.body} · {stamp(p.at, inbox.zone)}
      </p>
    )
  return (
    <article className={'bubble' + (mine && !news ? ' sent' : '') + (news ? ' news' : '')}>
      <div className="clock-row spread">
        <b>
          {p.name}
          {mine ? ' · You' : ''}
        </b>
        <small>
          {new Date(p.at).toLocaleTimeString('en-US', {
            timeZone: inbox.zone,
            hour: 'numeric',
            minute: '2-digit',
          })}
          {p.edited ? ' · Edited' : ''}
          {p.pinned ? ' · Pinned' : ''}
        </small>
      </div>
      {p.removed ? (
        <p>Message removed</p>
      ) : (
        <>
          {p.task && (
            <Link className="text-btn" to={'/tasks/item/' + p.task.id}>
              Open task · {p.task.title}
            </Link>
          )}
          {p.kind === 'Handover' && <strong className="bulletin-label">Shift handover</strong>}
          {p.reply === false ? (
            <small>Original unavailable</small>
          ) : (
            p.reply && (
              <button
                className="quoted"
                onClick={() => {
                  if (p.reply) jump(p.reply.seq)
                }}
              >
                <b>{p.reply.name}</b> · {p.reply.preview}
              </button>
            )
          )}
          {p.mentions.length > 0 && <b>{p.mentions.map((n) => '@' + n).join(' ')}</b>}
          {news ? <Announcement p={p} /> : <Body text={p.body} />}
          <div className="chat-actions">
            {p.reactions.map((v) => (
              <button aria-pressed={v.mine} disabled={busy} key={v.emoji} onClick={() => react(v.emoji)}>
                {v.emoji} {v.count}
              </button>
            ))}
            {!news && !r.shift?.cancelled && <button onClick={() => reply(p)}>Reply</button>}
            <button onClick={() => choose(action === 'react' ? '' : 'react')}>React</button>
            <button aria-expanded={action === 'more'} onClick={() => form(action ? '' : 'more')}>
              {action ? 'Close' : 'More'}
            </button>
          </div>
          {feedback && <small role="status">{feedback}</small>}
          {action === 'react' && (
            <div className="chat-actions">
              {reactions.map((v) => (
                <button key={v} disabled={busy} aria-label={'React ' + v} onClick={() => react(v)}>
                  {v}
                </button>
              ))}
            </div>
          )}
          {action === 'more' && (
            <div className="chat-actions">
              <button
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(p.body)
                    show('Copied')
                  } catch {
                    warn('Select the message text to copy it manually.')
                  }
                }}
              >
                Copy
              </button>
              {mine && !news && !r.shift?.cancelled && inbox.now - p.at <= 1800000 && (
                <button onClick={() => form('edit')}>Edit</button>
              )}
              {news && inbox.manager && <button onClick={() => form('revise')}>Revise</button>}
              {r.admin && (
                <button disabled={busy} onClick={() => change({ action: 'pin', enabled: !p.pinned })}>
                  {p.pinned ? 'Unpin message' : 'Pin message'}
                </button>
              )}
              {((mine && !news) || (shared && inbox.manager)) && (
                <button onClick={() => form('remove')}>Remove</button>
              )}
              {!mine && <button onClick={() => form('report')}>Report</button>}
            </div>
          )}
          {action === 'revise' && <Publish post={p} close={() => choose('')} />}
          {['report', 'remove', 'edit'].includes(action) && (
            <form
              onSubmit={(e) => {
                e.preventDefault()
                void change({
                  action,
                  version,
                  ...(action === 'edit'
                    ? { body: text }
                    : action === 'report'
                      ? { category, explanation: text }
                      : { reason: text }),
                })
              }}
            >
              {action === 'report' && (
                <>
                  <p>
                    Independent management reviewers will see this message, its author, the category and
                    your explanation. No surrounding chat is shared. Keep unrelated details private.
                  </p>
                  <label>
                    Report category
                    <select value={category} onChange={(e) => pick(e.target.value)}>
                      {categories.map((k) => (
                        <option key={k}>{k}</option>
                      ))}
                    </select>
                  </label>
                </>
              )}
              {action === 'remove' && (
                <p>
                  Removal replaces this message with a placeholder. Protected revisions and report
                  evidence remain stored.
                </p>
              )}
              {(action !== 'remove' || !mine || news) && (
                <label>
                  {action === 'edit' ? 'Edit message' : 'Explanation'}
                  <textarea
                    required
                    maxLength={action === 'edit' ? inbox.limit : 1000}
                    value={text}
                    onChange={(e) => write(e.target.value)}
                  />
                </label>
              )}
              <button className="primary" disabled={busy}>
                {action === 'edit'
                  ? 'Save edit'
                  : action === 'remove'
                    ? 'Confirm removal'
                    : 'Submit report'}
              </button>
            </form>
          )}
        </>
      )}
    </article>
  )
}
