import { useState, useEffect, useRef } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import {
  priorities,
  isClosed,
  type Post,
  type Room,
  type Report,
} from '../../../../packages/shared/messages'
import { localInstant, zoned } from '../../../../packages/shared/time'
import { stamp } from '../time/state'
import { message } from '../api'
import { useChat } from './state'

// A lost response must not create another group or publish twice on resubmission.
function useSubmit() {
  const { send } = useChat()
  const pending = useRef<{ payload: string; key: string } | null>(null)
  return async (command: object) => {
    const payload = JSON.stringify(command)
    if (pending.current?.payload !== payload) pending.current = { payload, key: crypto.randomUUID() }
    const result = await send(command, pending.current.key)
    if (result) pending.current = null
    return result
  }
}
export function ComposeRoom() {
  const { busy, inbox } = useChat()
  const send = useSubmit()
  const go = useNavigate()
  const [group, choose] = useState(false),
    [title, name] = useState(''),
    [description, describe] = useState(''),
    [term, find] = useState(''),
    [users, pick] = useState<string[]>([])
  const person = new URLSearchParams(location.search).get('person')
  const people = inbox.people.filter(
    (p) =>
      (!person || p.id === person) &&
      p.id !== inbox.me &&
      p.name.toLowerCase().includes(term.toLowerCase()),
  )
  const start = async (command: object) => {
    const result = await send(command)
    if (result) go('/messages/' + result.room)
  }
  return (
    <div className="chat-pad chat-stack">
      <h2>New conversation</h2>
      <div className="clock-row">
        <button className={group ? 'secondary' : 'primary'} onClick={() => choose(false)}>
          Direct
        </button>
        <button className={group ? 'primary' : 'secondary'} onClick={() => choose(true)}>
          Group
        </button>
      </div>
      {group && (
        <>
          <label>
            Group name
            <input maxLength={90} value={title} onChange={(e) => name(e.target.value)} />
          </label>
          <label>
            Description (optional)
            <textarea maxLength={1000} value={description} onChange={(e) => describe(e.target.value)} />
          </label>
          <p>People you add later can read messages from admission onward.</p>
        </>
      )}
      <label>
        Find a partner
        <input type="search" value={term} onChange={(e) => find(e.target.value)} />
      </label>
      {!people.length && <p>No active partners match.</p>}
      {people.map((p) =>
        group ? (
          <label className="tick" key={p.id}>
            <input
              type="checkbox"
              checked={users.includes(p.id)}
              onChange={() =>
                pick(users.includes(p.id) ? users.filter((id) => id !== p.id) : [...users, p.id])
              }
            />
            {p.name}
          </label>
        ) : (
          <button
            key={p.id}
            className="secondary"
            disabled={busy}
            onClick={() => start({ action: 'direct', user: p.id })}
          >
            {p.name}
          </button>
        ),
      )}
      {group && (
        <button
          disabled={busy || !title.trim() || !users.length}
          className="primary"
          onClick={() => start({ action: 'group', title, description, users })}
        >
          Create group
        </button>
      )}
    </div>
  )
}

export function RoomInfo({ room: r }: { room: Room }) {
  const { inbox, send, busy } = useChat()
  const go = useNavigate()
  const [title, name] = useState(r.title),
    [description, describe] = useState(r.description),
    [user, pick] = useState('')
  const prefs = (data: object) =>
    send({
      action: 'preferences',
      room: r.id,
      pinned: r.pinned,
      archived: r.archived,
      alerts: r.alerts,
      ...data,
    })
  const change = (action: string, user: string) => {
    if (action === 'add' || confirm('Confirm this group membership change?'))
      void send({ action, room: r.id, user }).then((result) => {
        if (result) pick('')
      })
  }
  return (
    <div className="chat-stack chat-pad">
      <div className="clock-row">
        <button className="secondary" disabled={busy} onClick={() => prefs({ pinned: !r.pinned })}>
          {r.pinned ? 'Unpin conversation' : 'Pin conversation'}
        </button>
        <button className="secondary" disabled={busy} onClick={() => prefs({ archived: !r.archived })}>
          {r.archived ? 'Restore to inbox' : 'Archive for me'}
        </button>
      </div>
      <label>
        Conversation notifications
        <select value={r.alerts} disabled={busy} onChange={(e) => prefs({ alerts: e.target.value })}>
          <option>All</option>
          <option value="Mentions">Mentions and replies</option>
          <option>Muted</option>
        </select>
      </label>
      <p>{r.description}</p>
      {r.shift && (
        <>
          <p>
            {stamp(r.shift.start, inbox.zone)} – {stamp(r.shift.end, inbox.zone)} · {r.shift.location}
          </p>
          <p>Participants · {r.shift.partners.join(', ') || 'None yet'}</p>
          <Link className="text-btn" to={'/schedule/shift/' + r.shift.id}>
            Open shift details
          </Link>
        </>
      )}
      {r.kind === 'Group' && (
        <p>
          Created by {r.creator}. New members see only messages after joining. A removed member
          immediately loses access.
        </p>
      )}
      {r.kind === 'Group' && r.admin && (
        <>
          <label>
            Group name
            <input maxLength={90} value={title} onChange={(e) => name(e.target.value)} />
          </label>
          <label>
            Description
            <textarea maxLength={1000} value={description} onChange={(e) => describe(e.target.value)} />
          </label>
          <button
            disabled={busy || !title.trim()}
            className="secondary"
            onClick={() => send({ action: 'rename', room: r.id, title, description })}
          >
            Save group details
          </button>
          <label>
            Add a member
            <select value={user} onChange={(e) => pick(e.target.value)}>
              <option value="">Choose a partner</option>
              {inbox.people
                .filter((p) => !r.members.some((m) => m.id === p.id))
                .map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
            </select>
          </label>
          <button className="secondary" disabled={busy || !user} onClick={() => change('add', user)}>
            Add member
          </button>
        </>
      )}
      <h3>Conversation members</h3>
      {r.members.map((p) => (
        <div key={p.id} className="clock-row spread">
          <b>
            {p.name} {p.admin && '· Group admin'}
          </b>
          {r.kind === 'Group' && r.admin && p.id !== inbox.me && (
            <div className="clock-row">
              {!p.admin && (
                <button className="text-btn" disabled={busy} onClick={() => change('promote', p.id)}>
                  Make admin
                </button>
              )}
              <button className="text-btn" disabled={busy} onClick={() => change('transfer', p.id)}>
                Transfer admin
              </button>
              <button className="text-btn" disabled={busy} onClick={() => change('removeMember', p.id)}>
                Remove member
              </button>
            </div>
          )}
        </div>
      ))}
      {r.kind === 'Group' && (
        <button
          disabled={busy}
          className="secondary"
          onClick={async () => {
            if (
              confirm('Leave and lose access to this group?') &&
              (await send({ action: 'leave', room: r.id }))
            )
              go('/messages')
          }}
        >
          Leave group
        </button>
      )}
    </div>
  )
}

const toClock = (n: number | null) =>
  n === null ? '' : String(Math.floor(n / 60)).padStart(2, '0') + ':' + String(n % 60).padStart(2, '0')
const toMinutes = (s: string) => (s ? Number(s.slice(0, 2)) * 60 + Number(s.slice(3)) : null)
export function Preferences() {
  const {
    inbox: { quiet, zone },
    send,
    busy,
  } = useChat()
  const [start, from] = useState(toClock(quiet.quietStart)),
    [end, until] = useState(toClock(quiet.quietEnd)),
    [news, toggle] = useState(quiet.announcements),
    [saved, show] = useState(false)
  return (
    <form
      className="chat-pad"
      onChange={() => show(false)}
      onSubmit={async (e) => {
        e.preventDefault()
        show(
          !!(await send({
            action: 'quiet',
            quietStart: toMinutes(start),
            quietEnd: toMinutes(end),
            announcements: news,
          })),
        )
      }}
    >
      <h2>Message alerts</h2>
      <p>
        Quiet hours use {zone}. Clear both times to disable. You can always check the inbox. Clock and
        scheduling notices remain active.
      </p>
      <label>
        Quiet from
        <input type="time" value={start} onChange={(e) => from(e.target.value)} />
      </label>
      <label>
        Quiet until
        <input type="time" value={end} onChange={(e) => until(e.target.value)} />
      </label>
      <label className="tick">
        <input type="checkbox" checked={news} onChange={() => toggle(!news)} />
        Announcement notifications
      </label>
      <button className="primary" disabled={busy}>
        Save alerts
      </button>
      {saved && <p role="status">Preferences saved</p>}
    </form>
  )
}

export function Publish({ post, close }: { post?: Post; close?: () => void }) {
  const { inbox, busy, warn } = useChat()
  const send = useSubmit()
  const go = useNavigate(),
    old = post?.announcement
  const [version] = useState(post?.version)
  const [title, name] = useState(old?.title ?? ''),
    [body, type] = useState(post?.body ?? ''),
    [priority, level] = useState<string>(old?.priority ?? priorities[0]),
    [ack, requireAck] = useState(!!old?.requiresAck),
    [pin, toggle] = useState(false)
  const [expiry, expire] = useState(
    old?.expiresAt
      ? zoned(old.expiresAt, inbox.zone).toPlainDateTime().toString({ smallestUnit: 'minute' })
      : '',
  )
  const [link, attach] = useState(old?.link ?? ''),
    [audience, target] = useState('Company'),
    [shift, pick] = useState('')
  const [choices, set] = useState<{ id: string; title: string; start: number }[]>([])
  useEffect(() => {
    if (audience === 'Shift')
      void import('../api')
        .then(async ({ api }) => {
          const { schedule } = await api<import('../../../../packages/shared/time').TimeData>(
            'time',
            undefined,
            'GET',
          )
          set(schedule.shifts.filter((s) => s.state === 'Published'))
        })
        .catch((e) => warn(message(e)))
  }, [audience])
  return (
    <form
      className="chat-pad"
      onSubmit={async (e) => {
        e.preventDefault()
        let expiresAt = null
        try {
          expiresAt = expiry ? localInstant(expiry, inbox.zone) : null
        } catch {
          warn('Choose a valid, unambiguous time.')
          return
        }
        const announcement = { title, priority, requiresAck: ack, link, expiresAt }
        const result = await send(
          post
            ? { action: 'revise', room: post.roomId, message: post.id, version, announcement, body }
            : {
                action: 'publish',
                audience,
                shift: audience === 'Shift' ? shift : undefined,
                announcement,
                body,
                pinned: pin,
              },
        )
        if (result) {
          close?.()
          go('/messages/' + result.room)
        }
      }}
    >
      <h2>{post ? 'Revise announcement' : 'Publish announcement'}</h2>
      {post ? (
        <p>Publishing creates a new version. Required acknowledgment starts again.</p>
      ) : (
        <>
          <label>
            Audience
            <select value={audience} onChange={(e) => target(e.target.value)}>
              <option>Company</option>
              <option>Management</option>
              <option>Shift</option>
            </select>
          </label>
          {audience === 'Shift' && (
            <label>
              Shift occurrence
              <select value={shift} required onChange={(e) => pick(e.target.value)}>
                <option value="">Choose a shift</option>
                {choices.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.title} · {stamp(s.start, inbox.zone)}
                  </option>
                ))}
              </select>
            </label>
          )}
        </>
      )}
      <label>
        Announcement title
        <input required maxLength={90} value={title} onChange={(e) => name(e.target.value)} />
      </label>
      <label>
        Announcement text
        <textarea
          required
          rows={5}
          maxLength={inbox.limit}
          value={body}
          onChange={(e) => type(e.target.value)}
        />
      </label>
      <label>
        Priority
        <select value={priority} onChange={(e) => level(e.target.value)}>
          {priorities.map((v) => (
            <option key={v}>{v}</option>
          ))}
        </select>
      </label>
      <label>
        Expires (optional) · {inbox.zone}
        <input type="datetime-local" value={expiry} onChange={(e) => expire(e.target.value)} />
      </label>
      <label>
        Link inside Revty
        <select value={link} onChange={(e) => attach(e.target.value)}>
          <option value="">None</option>
          {['/schedule', '/time', '/partners', '/schedule/available', '/schedule/requests'].map((v) => (
            <option key={v}>{v}</option>
          ))}
        </select>
      </label>
      <label className="tick">
        <input type="checkbox" checked={ack} onChange={() => requireAck(!ack)} />
        Require acknowledgment
      </label>
      {!post && (
        <label className="tick">
          <input type="checkbox" checked={pin} onChange={() => toggle(!pin)} />
          Pin announcement
        </label>
      )}
      <button disabled={busy || !title.trim() || !body.trim()} className="primary">
        {post ? 'Publish revision' : 'Publish now'}
      </button>
    </form>
  )
}

function Case({ r }: { r: Report }) {
  const { busy, send, inbox } = useChat()
  const [text, write] = useState(''),
    [decision, pick] = useState('Clarification')
  return (
    <article className="time-block chat-stack">
      <b>
        {r.category} · {r.status}
      </b>
      <small>
        {stamp(r.at, inbox.zone)} · {r.name}
      </small>
      <blockquote>{r.evidence}</blockquote>
      <p>{r.explanation}</p>
      {r.steps.map((s, i) => (
        <p key={i}>
          {s.action} · {stamp(s.at, inbox.zone)} · {s.text}
        </p>
      ))}
      {r.waiting && <p>Unresolved · No independent manager available</p>}
      {!isClosed(r.status) && (r.reviewer || r.status === 'Clarification') && (
        <form
          onSubmit={async (e) => {
            e.preventDefault()
            if (
              await send({
                action: 'review',
                report: r.id,
                version: r.version,
                decision: r.reviewer ? decision : 'Reply',
                explanation: text,
              })
            )
              write('')
          }}
        >
          {r.reviewer && (
            <label>
              Moderation decision
              <select value={decision} onChange={(e) => pick(e.target.value)}>
                {[
                  'Clarification',
                  'Escalated',
                  'Dismissed',
                  'Resolved',
                  ...(!r.privateRoom ? ['Removed'] : []),
                ].map((o) => (
                  <option key={o}>{o}</option>
                ))}
              </select>
            </label>
          )}
          <label>
            Explanation
            <textarea required maxLength={1000} value={text} onChange={(e) => write(e.target.value)} />
          </label>
          <button disabled={busy || !text.trim()} className="primary">
            {r.reviewer ? 'Record decision' : 'Send clarification'}
          </button>
        </form>
      )}
    </article>
  )
}
export function Reports() {
  const { inbox, read, warn, reload } = useChat()
  const [rows, set] = useState<Report[]>()
  useEffect(() => {
    let current = true
    void read<Report[]>({ view: 'reports' })
      .then((r) => {
        if (current) set(r)
      })
      .catch((e) => {
        if (current) {
          set(undefined)
          warn(message(e))
        }
      })
    return () => {
      current = false
    }
  }, [inbox.revision, read, reload])
  return (
    <div className="chat-pad chat-stack">
      <h2>{inbox.manager ? 'Moderation & my reports' : 'My reports'}</h2>
      <p>
        Only a reported message and the report details are shared for review. Decisions here have no
        financial or disciplinary effect.
      </p>
      {rows?.length === 0 && <p>No reports available.</p>}
      {rows?.map((r) => (
        <Case key={r.id} r={r} />
      ))}
    </div>
  )
}
