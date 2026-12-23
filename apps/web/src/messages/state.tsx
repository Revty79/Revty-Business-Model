import {
  useCallback,
  useContext,
  useEffect,
  useState,
  useRef,
  createContext,
  type ReactNode,
} from 'react'
import { Link, useLocation } from 'react-router-dom'
import { MessageSquare } from 'lucide-react'
import type { Inbox, Post } from '../../../../packages/shared/messages'
import { api, message } from '../api'

type Draft = {
  body: string
  mentions: string[]
  handover: boolean
  reply?: Pick<Post, 'id' | 'name'>
  retry?: string
}
function useConnection(user: string) {
  const active = useLocation().pathname.startsWith('/messages')
  const [data, put] = useState<Inbox>(),
    [unread, count] = useState(0),
    [offline, setOffline] = useState(false),
    [error, warn] = useState('')
  const drafts = useRef(new Map<string, Draft>())
  const rev = useRef(''),
    seq = useRef(0)
  const [reload, retry] = useState(0)
  const read = useCallback(
    <T,>(input: object) => api<T>('messages/read', input, 'POST', { 'X-Revty-Viewer': user }),
    [user],
  )
  const refresh = useCallback(
    async (force = false) => {
      const n = ++seq.current
      try {
        const next = await read<Inbox & { unchanged?: boolean }>({
          view: 'inbox',
          summary: !active,
          revision: force ? undefined : rev.current || undefined,
        })
        if (n !== seq.current) return
        if (next.me !== user) {
          window.location.reload()
          return
        }
        if (!next.unchanged) {
          rev.current = next.revision
          count(next.unread)
          if (active) {
            const valid = new Set(next.rooms.map((r) => r.id + '/' + r.boundary))
            for (const key of drafts.current.keys()) if (!valid.has(key)) drafts.current.delete(key)
            put(next)
          }
        } else if (active) put((old) => old && { ...old, now: next.now })
        setOffline(false)
      } catch (e) {
        if (n !== seq.current) return
        if (e instanceof Error && /unavailable|Sign in/.test(e.message)) {
          drafts.current.clear()
          put(undefined)
          count(0)
          window.location.reload()
        }
        setOffline(true)
      }
    },
    [active, user, read],
  )
  useEffect(() => {
    rev.current = ''
    if (!active) put(undefined)
    const sync = () => {
      if (!document.hidden) void refresh()
    }
    const clear = () => {
      rev.current = ''
      seq.current++
      drafts.current.clear()
      put(undefined)
      count(0)
    }
    sync()
    const reconnect = () => {
      retry((n) => n + 1)
      void refresh(true)
    }
    const timer = setInterval(sync, active ? 4000 : 15000)
    window.addEventListener('focus', sync)
    window.addEventListener('online', reconnect)
    window.addEventListener('pageshow', sync)
    window.addEventListener('pagehide', clear)
    document.addEventListener('visibilitychange', sync)
    return () => {
      seq.current++
      clearInterval(timer)
      window.removeEventListener('pageshow', sync)
      window.removeEventListener('pagehide', clear)
      window.removeEventListener('focus', sync)
      window.removeEventListener('online', reconnect)
      document.removeEventListener('visibilitychange', sync)
    }
  }, [refresh, active])
  const busyRef = useRef(false),
    [busy, wait] = useState(false)
  async function send(command: object, key: string = crypto.randomUUID()) {
    if (busyRef.current) return null
    busyRef.current = true
    wait(true)
    warn('')
    try {
      const result = await api<{ room: string }>('messages', { viewer: user, key, command })
      await refresh(true)
      return result
    } catch (e) {
      warn(message(e))
      await refresh()
      return null
    } finally {
      busyRef.current = false
      wait(false)
    }
  }
  return {
    data,
    unread,
    offline,
    error,
    warn,
    busy,
    send,
    read,
    refresh,
    drafts,
    reload,
    reconnect: () => {
      retry((n) => n + 1)
      void refresh(true)
    },
  }
}
const Connection = createContext<ReturnType<typeof useConnection> | null>(null)
export function MessageProvider({ user, children }: { user: string; children: ReactNode }) {
  const value = useConnection(user)
  return <Connection.Provider value={value}>{children}</Connection.Provider>
}
export const useConnectionState = () => useContext(Connection)!
export function useChat() {
  const { data, ...rest } = useConnectionState()
  return { ...rest, inbox: data! }
}
export function MessageLink() {
  const { unread } = useConnectionState()
  return (
    <Link
      to="/messages"
      className="icon-button time-bell chat-link"
      aria-label={'Messages, ' + unread + ' unread conversations'}
    >
      <MessageSquare size={20} />
      {unread > 0 && <b>{unread > 99 ? '99+' : unread}</b>}
    </Link>
  )
}
