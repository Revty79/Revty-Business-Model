import { Fragment, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { ArrowLeft, Info, Send, Pin } from 'lucide-react'
import { Link, useNavigate } from 'react-router-dom'
import { dayOf } from '../../../../packages/shared/time'
import type { Room, Page } from '../../../../packages/shared/messages'
import { message } from '../api'
import { stamp } from '../time/state'
import { useChat } from './state'
import { RoomInfo } from './Tools'
import { Bubble } from './Bubble'

export function Thread({ room: r, target }: { room: Room; target?: number }) {
  const { inbox, send, busy, read, warn, drafts, reload } = useChat()
  const go = useNavigate()
  const [info, show] = useState(false),
    [page, put] = useState<Page>(),
    [before, older] = useState<number>(),
    [bottom, atBottom] = useState(true)
  const [anchor, freeze] = useState<number>()
  const [status, feedback] = useState(''),
    [options, more] = useState(false)
  const key = r.id + '/' + r.boundary
  const blank = { body: '', mentions: [] as string[], handover: false }
  const [draft, set] = useState(
    () => drafts.current.get(key) ?? (blank as NonNullable<ReturnType<typeof drafts.current.get>>),
  )
  const input = useRef<HTMLTextAreaElement>(null),
    list = useRef<HTMLDivElement>(null)
  const follow = useRef(true),
    last = useRef(0),
    lock = useRef(false)
  const newest = page?.posts[0]?.seq ?? 0
  const request = useRef(0)
  const change = (d: Partial<typeof draft>) => {
    const next = { ...draft, retry: undefined, ...d }
    drafts.current.set(key, next)
    set(next)
    feedback('')
  }
  // Only this page refreshes. Keep a fixed cursor when reading older messages.
  useEffect(() => {
    const n = ++request.current
    void read<Page>({
      view: 'page',
      room: r.id,
      before,
      through: before ? undefined : (target ?? anchor),
    })
      .then((data) => {
        if (n === request.current) put(data)
      })
      .catch((e) => {
        if (n === request.current) {
          warn(message(e))
          put(undefined)
        }
      })
    return () => {
      request.current++
    }
  }, [r.id, r.version, r.admin, read, target, before, anchor, reload])
  useLayoutEffect(() => {
    const el = list.current
    if (!el || !page) return
    if (follow.current) el.scrollTop = el.scrollHeight
    else if (last.current !== newest) atBottom(false)
    last.current = newest
  }, [page, info])
  const latest = () => {
    if (target) {
      go('/messages/' + r.id)
      return
    }
    follow.current = true
    freeze(undefined)
    older(undefined)
    atBottom(true)
    if (list.current) list.current.scrollTop = list.current.scrollHeight
  }
  const jump = (seq: number) => go('/messages/' + r.id + '/' + seq)
  const submit = async () => {
    if (!draft.body.trim() || busy || lock.current) return
    lock.current = true
    const requestId = draft.retry ?? crypto.randomUUID()
    feedback('Sending…')
    const result = await send(
      {
        action: 'send',
        room: r.id,
        body: draft.body,
        mentions: draft.mentions,
        reply: draft.reply?.id,
        handover: draft.handover,
      },
      requestId,
    )
    lock.current = false
    if (result) {
      drafts.current.delete(key)
      set(blank)
      more(false)
      feedback('Sent')
      latest()
    } else {
      change({ retry: requestId })
      feedback('Delivery unconfirmed. Retry safely with the same request.')
    }
  }
  const quick = (body: string, handover = false) => {
    change({ body: draft.body || body, handover })
    input.current?.focus()
  }
  const ordered = page?.posts.slice().reverse() ?? []
  const firstUnread = ordered.find((p) => p.seq > r.readThrough && p.authorId !== inbox.me && !p.removed)
  const desc = r.idea
    ? 'Team discussion · comments are separate from advisory votes'
    : r.kind === 'General'
      ? 'Visible to all active partners'
      : r.kind === 'Direct'
        ? 'Private · Two participants'
        : r.kind === 'Group'
          ? 'Private group · History starts when you join'
          : r.kind === 'Management'
            ? 'Current owners and managers only'
            : r.kind === 'Announcements'
              ? r.shift
                ? 'Official · Shift assignees and management'
                : r.title.startsWith('Management')
                  ? 'Official · Management only'
                  : 'Official · All active partners'
              : 'Current assignees and management see prior coordination'
  const readOnly = r.kind === 'Announcements' || r.shift?.cancelled
  return (
    <section className="active-chat" aria-label="Active conversation">
      <header className="chat-head">
        <Link to="/messages" className="icon-button" aria-label="Back to inbox">
          <ArrowLeft />
        </Link>
        <div>
          <h2>{r.title}</h2>
          {r.idea && (
            <Link className="text-btn" to={'/ideas/view/' + r.idea}>
              View idea and decisions
            </Link>
          )}
          <small>{desc}</small>
          {r.shift && (
            <>
              <Link className="text-btn" to={'/tasks/shift/' + r.shift.id}>
                Shift tasks
              </Link>
              <Link to={'/schedule/shift/' + r.shift.id}>
                {stamp(r.shift.start, inbox.zone)} · {r.shift.location} · Shift details
              </Link>
            </>
          )}
        </div>
        <button
          className="icon-button"
          aria-label="Conversation information"
          aria-expanded={info}
          onClick={() => show(!info)}
        >
          <Info />
        </button>
      </header>
      {info ? (
        <div className="chat-panel">
          <RoomInfo room={r} />
        </div>
      ) : (
        <>
          <div className="chat-strip">
            <small>
              {r.unread
                ? r.unread + ' unread'
                : r.readThrough
                  ? 'Read through latest activity'
                  : 'No unread messages'}
            </small>
            {r.unread > 0 && (
              <button
                disabled={busy}
                onClick={() => send({ action: 'read', room: r.id, through: r.latest })}
              >
                Mark as read
              </button>
            )}
            {!!page?.pins.length && (
              <details>
                <summary>
                  <Pin size={14} /> Pinned ({page.pins.length})
                </summary>
                {page.pins.map((p) => (
                  <button key={p.id} onClick={() => jump(p.seq)}>
                    {p.announcement?.title || p.body.slice(0, 72)}
                  </button>
                ))}
              </details>
            )}
          </div>
          <div
            className="chat-history"
            ref={list}
            role="region"
            tabIndex={0}
            aria-label="Message history"
            onScroll={(e) => {
              const el = e.currentTarget
              follow.current = el.scrollHeight - el.scrollTop - el.clientHeight < 32
              atBottom(follow.current)
              if (!before && !target && newest) {
                if (!follow.current) freeze((v) => v ?? newest)
                else if (newest === r.latest) freeze(undefined)
              }
            }}
          >
            {page?.older && (
              <button
                className="secondary history-button"
                onClick={() => {
                  follow.current = true
                  older(page.posts.at(-1)!.seq)
                }}
              >
                Load older messages
              </button>
            )}
            {!page ? (
              <p>Loading messages…</p>
            ) : !ordered.length ? (
              <div className="chat-blank">
                <h3>No messages yet</h3>
                <p>{desc}</p>
              </div>
            ) : (
              ordered.map((p, i) => {
                const day = dayOf(p.at, inbox.zone)
                return (
                  <Fragment key={p.id}>
                    {(!i || dayOf(ordered[i - 1].at, inbox.zone) !== day) && (
                      <div className="day-label">
                        {day} · {inbox.zone}
                      </div>
                    )}
                    {p === firstUnread && <div className="day-label unread-line">Unread messages</div>}
                    {p.seq === r.readThrough && <div className="day-label">Last read position</div>}
                    <Bubble
                      r={r}
                      p={p}
                      jump={jump}
                      reply={(p) => {
                        change({ reply: { id: p.id, name: p.name } })
                        input.current?.focus()
                      }}
                    />
                  </Fragment>
                )
              })
            )}
          </div>
          {(before ||
            target ||
            (anchor && r.latest > anchor) ||
            (!bottom && r.latest > r.readThrough)) && (
            <button className="secondary chat-jump" onClick={latest}>
              {(anchor ? r.latest > anchor : !bottom && r.latest > r.readThrough)
                ? 'New messages · '
                : ' '}
              Back to latest
            </button>
          )}
          {readOnly ? (
            <div className="chat-pad">
              {r.kind === 'Announcements' && inbox.manager ? (
                <Link className="text-btn" to="/messages/publish">
                  New announcement
                </Link>
              ) : r.shift?.cancelled ? (
                'Cancelled shift · Read only'
              ) : (
                'Only management can publish.'
              )}
            </div>
          ) : (
            <div className="composer">
              {r.idea && (
                <select
                  aria-label="Discussion topic"
                  value=""
                  disabled={!!draft.body}
                  onChange={(e) => quick(e.target.value + ' · ')}
                >
                  <option disabled value="">
                    Optional topic
                  </option>
                  {[
                    'Support',
                    'Concern',
                    'Question',
                    'Alternative',
                    'Additional information',
                    'Suggested revision',
                  ].map((t) => (
                    <option key={t}>{t}</option>
                  ))}
                </select>
              )}
              {draft.reply && (
                <div className="chat-strip">
                  <b>Replying to {draft.reply.name}</b>
                  <button onClick={() => change({ reply: undefined })}>Cancel reply</button>
                </div>
              )}
              {options && (
                <div className="compose-options">
                  <label>
                    Mention a participant
                    <select
                      value=""
                      disabled={draft.mentions.length >= 5}
                      onChange={(e) => {
                        if (e.target.value) change({ mentions: [...draft.mentions, e.target.value] })
                      }}
                    >
                      <option value="">Select a name</option>
                      {r.members
                        .filter((m) => m.id !== inbox.me && !draft.mentions.includes(m.id))
                        .map((m) => (
                          <option key={m.id} value={m.id}>
                            {m.name}
                          </option>
                        ))}
                    </select>
                  </label>
                  {r.shift && (
                    <>
                      <div className="chat-actions">
                        <button onClick={() => quick('I need help with ')}>Request assistance</button>
                        <button onClick={() => quick('I am delayed. My expected arrival is ')}>
                          Report delay
                        </button>
                        <button onClick={() => quick('Could someone cover this shift? ')}>
                          Ask for coverage
                        </button>
                        <button onClick={() => quick('Question for management · ')}>
                          Ask management
                        </button>
                        <button onClick={() => quick('Handover · ', true)}>Handover note</button>
                      </div>
                      <small>
                        Messages never transfer a position or change recorded time.{' '}
                        <Link to={'/schedule/shift/' + r.shift.id}>Manage this shift</Link>
                      </small>
                    </>
                  )}
                </div>
              )}
              <div className="chat-actions">
                {draft.mentions.map((id) => (
                  <button
                    key={id}
                    onClick={() => change({ mentions: draft.mentions.filter((v) => v !== id) })}
                  >
                    @{r.members.find((m) => m.id === id)?.name ?? 'Unavailable'} ×
                  </button>
                ))}
                {draft.handover && (
                  <button onClick={() => change({ handover: false })}>Handover ×</button>
                )}
              </div>
              <div className="compose-row">
                <button
                  className="secondary"
                  aria-label="Mention and message options"
                  aria-expanded={options}
                  onClick={() => more(!options)}
                >
                  @
                </button>
                <textarea
                  ref={input}
                  rows={2}
                  disabled={busy}
                  placeholder="Write a message…"
                  aria-label="Message text"
                  maxLength={inbox.limit}
                  value={draft.body}
                  onChange={(e) => change({ body: e.target.value })}
                  onKeyDown={(e) => {
                    if (
                      e.key === 'Enter' &&
                      !e.shiftKey &&
                      !e.nativeEvent.isComposing &&
                      (!matchMedia('(pointer: coarse)').matches || e.ctrlKey || e.metaKey)
                    ) {
                      e.preventDefault()
                      void submit()
                    }
                  }}
                />
                <button
                  className="primary"
                  disabled={!draft.body.trim() || busy}
                  aria-label={draft.retry ? 'Retry delivery' : 'Send message'}
                  onClick={submit}
                >
                  <Send size={20} />
                  {draft.retry ? 'Retry' : ''}
                </button>
              </div>
              <div className="clock-row spread">
                <small role="status">{status || 'Draft stays in this tab'}</small>
                <small>
                  {draft.body.length} / {inbox.limit}
                </small>
              </div>
            </div>
          )}
        </>
      )}
    </section>
  )
}
