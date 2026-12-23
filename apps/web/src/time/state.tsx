import {
  createContext,
  useContext,
  useCallback,
  useState,
  useRef,
  useEffect,
  type ReactNode,
} from 'react'
import { Link } from 'react-router-dom'
import { Bell } from 'lucide-react'
import { api, message } from '../api'
import { duration, lastPause, type Entry, type TimeData } from '../../../../packages/shared/time'
import './time.css'

function useSource(user: string) {
  const [data, set] = useState<TimeData>()
  const [error, setError] = useState('')
  const [offline, disconnect] = useState(false)
  const [busy, wait] = useState(false)
  const sequence = useRef(0),
    timestamp = useRef(0),
    lock = useRef(false)
  const revision = useRef('')
  const refresh = useCallback(
    async (light = false) => {
      const n = ++sequence.current
      try {
        const next = await api<TimeData & { revision: string }>(
          'time',
          undefined,
          'GET',
          light && revision.current ? { 'X-Revty-Revision': revision.current } : undefined,
        )
        if (n !== sequence.current) return
        if (user !== next.me) {
          window.location.reload()
          return
        }
        timestamp.current = performance.now()
        revision.current = next.revision
        set((old) => (next.members ? next : old ? { ...old, now: next.now } : undefined))
        disconnect(false)
      } catch {
        if (n === sequence.current) disconnect(true)
      }
    },
    [user],
  )
  useEffect(() => {
    const sync = () => {
      if (!document.hidden) void refresh()
    }
    sync()
    const interval = setInterval(() => {
      if (!document.hidden) void refresh(true)
    }, 15000)
    document.addEventListener('visibilitychange', sync)
    window.addEventListener('focus', sync)
    window.addEventListener('online', sync)
    return () => {
      clearInterval(interval)
      document.removeEventListener('visibilitychange', sync)
      window.removeEventListener('focus', sync)
      window.removeEventListener('online', sync)
    }
  }, [refresh])
  async function run(input: object) {
    if (lock.current) return false
    lock.current = true
    wait(true)
    setError('')
    try {
      await api('time', { key: crypto.randomUUID(), input })
      await refresh()
      return true
    } catch (e) {
      setError(message(e) + ' Refresh and check the recorded status before trying again.')
      await refresh()
      return false
    } finally {
      lock.current = false
      wait(false)
    }
  }
  return {
    data,
    error,
    busy,
    run,
    offline,
    timestamp,
    refresh: () => {
      setError('')
      void refresh()
    },
  }
}
const Source = createContext<ReturnType<typeof useSource> | null>(null)
export function TimeProvider({ user, children }: { user: string; children: ReactNode }) {
  const state = useSource(user)
  return <Source.Provider value={state}>{children}</Source.Provider>
}
export function useTime() {
  const source = useContext(Source)!
  const data = source.data!
  const me = data.members.find((m) => m.id === data.me)!
  return {
    ...source,
    data,
    me,
    mine: data.entries.filter((r) => r.userId === data.me),
    person: (id: string) => data.members.find((m) => m.id === id)!,
  }
}
export function TimeGate({ children }: { children: ReactNode }) {
  const { data, error, offline, refresh } = useContext(Source)!
  return (
    <>
      {(error || offline) && (
        <div className="clock-alert panel" role="alert">
          {error || 'Connection lost. Timer status is unconfirmed. Reconnect and refresh.'}{' '}
          <button className="secondary" onClick={refresh}>
            Refresh status
          </button>
        </div>
      )}
      {data ? children : !offline && <p>Checking the time clock…</p>}
    </>
  )
}
export function useNow() {
  const { data, timestamp, offline } = useContext(Source)!
  const [, tick] = useState(0)
  useEffect(() => {
    const timer = setInterval(() => tick((n) => n + 1), 1000)
    return () => clearInterval(timer)
  }, [])
  return data!.now + (offline ? 0 : Math.max(0, Math.floor(performance.now() - timestamp.current)))
}
export function BellLink() {
  const count = useContext(Source)?.data?.notices.filter((n) => !n.read).length ?? 0
  return (
    <Link
      to="/time/notifications"
      className="icon-button time-bell"
      aria-label={'Notifications, ' + count + ' unread'}
    >
      <Bell size={20} />
      {count > 0 && <b>{count > 99 ? '99+' : count}</b>}
    </Link>
  )
}
export const refOf = ({ id, version }: Entry) => ({ id, version })
export const statusOf = (r: Entry) => (r.end === null ? (lastPause(r) ? 'Paused' : 'Working') : r.state)
export const pad = (n: number) => String(n).padStart(2, '0')
export function lengthOf(ms: number, live = false) {
  const sec = Math.floor(Math.abs(ms) / 1000),
    h = Math.floor(sec / 3600),
    m = Math.floor(sec / 60) % 60
  return (
    (ms < 0 ? '−' : '') +
    (live
      ? pad(h) + ':' + pad(m) + ':' + pad(sec % 60)
      : h + 'h ' + pad(m) + 'm' + (sec % 60 ? ' ' + (sec % 60) + 's' : ''))
  )
}
export const stamp = (ms: number, zone: string) =>
  new Date(ms).toLocaleString('en-US', {
    timeZone: zone,
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    second: '2-digit',
    timeZoneName: 'short',
  })
export function Measures({ items }: { items: [string, ReactNode][] }) {
  return (
    <dl className="time-measures">
      {items.map(([name, value]) => (
        <div key={name}>
          <dt>{name}</dt>
          <dd>{value}</dd>
        </div>
      ))}
    </dl>
  )
}
export function Stats({ row, now }: { row: Entry; now: number }) {
  const t = duration(row, now)
  return (
    <Measures
      items={[
        ['Elapsed', lengthOf(t.elapsed)],
        ['Paused', lengthOf(t.pause)],
        ['Working', lengthOf(t.net)],
      ]}
    />
  )
}
