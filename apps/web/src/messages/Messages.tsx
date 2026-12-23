import { useState, useEffect, useRef } from 'react'
import { Link, useParams, useNavigate } from 'react-router-dom'
import {
  ArrowLeft,
  BookMarked,
  CheckCheck,
  ChevronRight,
  MessageSquarePlus,
  Pin,
  Search,
  Settings2,
  ShieldCheck,
  VolumeX,
} from 'lucide-react'
import type { Page, Room } from '../../../../packages/shared/messages'
import { dayOf } from '../../../../packages/shared/time'
import { Avatar } from '../ui'
import { message } from '../api'
import { useConnectionState, useChat } from './state'
import { ComposeRoom, Preferences, Publish, Reports } from './Tools'
import { Thread } from './Thread'
import './messages.css'

const filters = ['All', 'Unread', 'Direct', 'Groups', 'Shifts', 'Announcements', 'Archived']
function List({ selected }: { selected: string }) {
  const {
    inbox: { rooms, zone, manager },
    busy,
    send,
    warn,
  } = useChat()
  const [filter, choose] = useState('All'),
    [term, set] = useState('')
  const rows = rooms.filter(
    (r) =>
      r.archived === (filter === 'Archived') &&
      (filter === 'All' ||
        filter === 'Archived' ||
        (filter === 'Unread' && r.unread) ||
        filter === r.kind ||
        filter === r.kind + 's') &&
      r.title.toLowerCase().includes(term.toLowerCase()),
  )
  return (
    <section className="chat-list" aria-label="Conversations">
      <div className="chat-pad chat-stack">
        <div className="clock-row spread">
          <h1>Messages</h1>
          <Link className="primary" aria-label="New conversation" to="/messages/new">
            <MessageSquarePlus size={19} /> New
          </Link>
        </div>
        <div className="chat-filter">
          <input
            type="search"
            placeholder="Find conversation"
            aria-label="Find conversation"
            value={term}
            onChange={(e) => set(e.target.value)}
          />
          <select aria-label="Inbox filter" value={filter} onChange={(e) => choose(e.target.value)}>
            {filters.map((v) => (
              <option key={v}>{v}</option>
            ))}
          </select>
        </div>
        <div className="chat-tools">
          <Link to="/messages/search">
            <Search />
            Search
          </Link>
          <Link to="/messages/reports">
            <ShieldCheck />
            Reports
          </Link>
          <Link to="/messages/preferences">
            <Settings2 />
            Alerts
          </Link>
          <button disabled={busy} onClick={() => send({ action: 'readAll' })}>
            <CheckCheck />
            Read all
          </button>
        </div>
        {manager && (
          <Link className="chat-announce" to="/messages/publish">
            <BookMarked size={17} />
            Publish announcement
          </Link>
        )}
      </div>
      <div className="room-list">
        {filter === 'Shifts' && (
          <Link className="text-btn chat-pad" to="/schedule">
            Open a discussion from My Schedule
          </Link>
        )}
        {rows.length ? (
          rows.map((r) => (
            <Link
              key={r.id}
              className={'room-item' + (r.id === selected ? ' current' : '')}
              to={'/messages/' + r.id}
              onClick={() => warn('')}
            >
              <Avatar name={r.title} />
              <div>
                <div className="spread clock-row">
                  <small>
                    {r.kind} {r.pinned && <Pin size={14} aria-label="Pinned" />}{' '}
                    {r.alerts === 'Muted' && <VolumeX size={14} aria-label="Muted" />}
                  </small>
                  <time>
                    {new Date(r.at).toLocaleString('en-US', {
                      month: 'short',
                      day: 'numeric',
                      hour: 'numeric',
                      minute: '2-digit',
                      timeZone: zone,
                    })}
                  </time>
                </div>
                <div className="room-title">
                  <b>{r.title}</b>
                  {r.unread > 0 && (
                    <span className="chat-unread" aria-label={r.unread + ' unread'}>
                      {r.unread}
                    </span>
                  )}
                </div>
                {r.shift && (
                  <small>
                    {dayOf(r.shift.start, zone)} · {r.shift.location}
                  </small>
                )}
                <p>{r.preview || 'No messages yet'}</p>
              </div>
            </Link>
          ))
        ) : (
          <p className="chat-pad">No matching conversations.</p>
        )}
      </div>
    </section>
  )
}
function SearchHistory() {
  const { inbox, read, warn, reload } = useChat()
  const [text, set] = useState(''),
    [type, kind] = useState(''),
    [sender, who] = useState(''),
    [first, from] = useState(''),
    [last, to] = useState(''),
    [room, pick] = useState('')
  const [page, put] = useState<Page>(),
    [before, prior] = useState<number>()
  const [query, search] = useState<object>()
  useEffect(() => {
    if (!query) return
    let current = true
    void read<Page>({ ...query, view: 'search', before })
      .then((p) => {
        if (current) put(p)
      })
      .catch((e) => {
        if (current) {
          put(undefined)
          warn(message(e))
        }
      })
    return () => {
      current = false
    }
  }, [query, before, inbox.revision, read, reload])
  return (
    <div className="chat-pad chat-stack">
      <h2>Search messages</h2>
      <form
        onSubmit={(e) => {
          e.preventDefault()
          prior(undefined)
          put(undefined)
          search({
            text,
            type,
            sender: sender || undefined,
            room: room || undefined,
            first: first || undefined,
            last: last || undefined,
          })
        }}
      >
        <label>
          Text or conversation name
          <input type="search" value={text} maxLength={180} onChange={(e) => set(e.target.value)} />
        </label>
        <div className="time-pair">
          <label>
            Conversation type
            <select value={type} onChange={(e) => kind(e.target.value)}>
              <option value="">All types</option>
              {[...new Set(inbox.rooms.map((r) => r.kind))].map((k) => (
                <option key={k}>{k}</option>
              ))}
            </select>
          </label>
          <label>
            Sender
            <select value={sender} onChange={(e) => who(e.target.value)}>
              <option value="">Everyone</option>
              {inbox.people.map((p) => (
                <option value={p.id} key={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </label>
          <label>
            From
            <input type="date" value={first} onChange={(e) => from(e.target.value)} />
          </label>
          <label>
            Through
            <input type="date" min={first} value={last} onChange={(e) => to(e.target.value)} />
          </label>
        </div>
        <label>
          Within
          <select value={room} onChange={(e) => pick(e.target.value)}>
            <option value="">All accessible conversations</option>
            {inbox.rooms.map((r) => (
              <option value={r.id} key={r.id}>
                {r.title}
              </option>
            ))}
          </select>
        </label>
        <button className="primary">Search history</button>
      </form>
      {page && !page.posts.length && <p>No matches in accessible history.</p>}
      {page?.posts.map((p) => {
        const r = inbox.rooms.find((r) => r.id === p.roomId)
        return r && p.seq > r.boundary ? (
          <Link key={p.id} className="time-block" to={'/messages/' + r.id + '/' + p.seq}>
            <b>
              {r.title} · {p.name}
            </b>{' '}
            · {dayOf(p.at, inbox.zone)}
            <p>{p.body.slice(0, 180)}</p>
          </Link>
        ) : null
      })}
      {page?.older && (
        <button className="secondary" onClick={() => prior(page.posts.at(-1)?.seq)}>
          Older matches
        </button>
      )}
    </div>
  )
}
function OpenShift({ id }: { id: string }) {
  const { send } = useChat()
  const sent = useRef(false)
  const [failed, fail] = useState(false)
  const navigate = useNavigate()
  useEffect(() => {
    if (sent.current) return
    sent.current = true
    let active = true
    void send({ action: 'shift', shift: id }).then((result) => {
      if (!result && active) fail(true)
      if (result && active) navigate('/messages/' + result.room, { replace: true })
    })
    return () => {
      active = false
    }
  }, [id])
  return (
    <p className="chat-pad">
      {failed
        ? 'Shift discussion unavailable. Check your assignment or reopen the shift to retry.'
        : 'Checking shift access…'}
    </p>
  )
}
function Panel({ room, selected, id }: { room?: Room; selected: string; id?: string }) {
  const { inbox } = useChat()
  if (room)
    return (
      <Thread
        room={room}
        target={Number(id) || undefined}
        key={room.id + '/' + room.boundary + '/' + id}
      />
    )
  return (
    <div className="chat-panel">
      <Link className="text-btn chat-pad" to="/messages">
        <ArrowLeft size={18} />
        Inbox
      </Link>
      {selected === 'new' ? (
        <ComposeRoom />
      ) : selected === 'shift' && id ? (
        <OpenShift key={id} id={id} />
      ) : selected === 'reports' ? (
        <Reports
          key={JSON.stringify([
            inbox.manager,
            ...inbox.rooms.map((r) => r.id + '/' + r.boundary).sort(),
          ])}
        />
      ) : selected === 'publish' && inbox.manager ? (
        <Publish />
      ) : selected === 'preferences' ? (
        <Preferences />
      ) : selected === 'search' ? (
        <SearchHistory />
      ) : (
        <div className="chat-blank">
          <MessageSquarePlus size={42} />
          <h2>{selected ? 'Conversation unavailable' : 'Stay in touch'}</h2>
          <p>
            {selected
              ? 'Check your current membership or choose another conversation.'
              : 'Select a conversation or start a new one. No personal phone number needed.'}
          </p>
          <Link className="primary" to="/messages/new">
            Start conversation <ChevronRight size={16} />
          </Link>
        </div>
      )}
    </div>
  )
}
export default function Messages() {
  const { room: selected = '', id } = useParams()
  const { data, offline, error, reconnect, warn } = useConnectionState()
  const room = data?.rooms.find((r) => r.id === selected)
  useEffect(() => {
    warn('')
  }, [selected])
  return (
    <div className="time-ui chat-area">
      {(offline || error) && (
        <div role="alert" className="chat-warning">
          {offline ? 'Connection interrupted. Reconnect to check delivery. ' : ''}
          {error}
          <button
            className="text-btn"
            onClick={() => {
              warn('')
              reconnect()
            }}
          >
            Reconnect
          </button>
        </div>
      )}
      {data ? (
        <div className={'panel chat-shell ' + (selected ? 'in-thread' : 'in-list')}>
          <List selected={selected} />
          <Panel room={room} selected={selected} id={id} />
        </div>
      ) : (
        !offline && <p>Loading conversations…</p>
      )}
    </div>
  )
}
