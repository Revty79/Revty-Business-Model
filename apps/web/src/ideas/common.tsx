import { useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { Text } from '../training/common'
import { useTime, stamp } from '../time/state'
import type { Idea } from '../../../../packages/shared/ideas'
export const view = (id: string) => '/ideas/view/' + id
export function useIdeas(i?: Idea) {
  const t = useTime(),
    { data, me } = t,
    ws = data.ideas
  const send = (command: object) => t.run({ action: 'idea', viewer: me.id, command })
  const change = (op: string, extra: object = {}) =>
    send({ id: i?.id, version: i?.version, op, ...extra })
  const people: [string, string][] = data.members
    .filter((p) => p.status === 'ACTIVE')
    .map((p) => [p.id, p.name])
  const taskOptions: [string, string][] = data.tasks.rows
    .filter((t) => t.state !== 'Draft')
    .map((t) => [t.id, t.title])
  const work: [string, string][] = data.categories.filter((c) => !c.archived).map((c) => [c.id, c.name])
  const learning = data.training.items.flatMap((i) =>
    i.current && !i.archived && !i.current.data.restricted ? [i.current] : [],
  )
  return {
    ...t,
    ...ws,
    send,
    change,
    people,
    taskOptions,
    learning,
    work,
    name: (id: string) => ws.names[id] ?? 'Past partner',
    when: (at: number) => stamp(at, data.zone),
    admin: me.role !== 'PARTNER',
    owner: me.role === 'OWNER',
  }
}
export function Related({ id }: { id: string }) {
  const i = useIdeas().rows.find((v) => v.id === id)
  return i ? (
    <Link to={view(id)} className="learn-link">
      {i.kind} · {i.history[0].data.title}
    </Link>
  ) : null
}
export function Action({
  label,
  children,
  run,
  explain = 'Explanation',
  disabled = false,
  button,
}: {
  label: string
  children?: ReactNode
  run: (text: string) => Promise<boolean>
  explain?: string
  disabled?: boolean
  button?: string
}) {
  const { busy } = useTime(),
    [text, set] = useState(''),
    [done, result] = useState(false)
  return (
    <details className="learn-fold">
      <summary>{label}</summary>
      <form
        className="time-stack"
        onChange={() => result(false)}
        onSubmit={async (e) => {
          e.preventDefault()
          if (await run(text)) {
            set('')
            result(true)
          }
        }}
      >
        {children}
        {explain && <Text label={explain} value={text} change={set} />}
        <button className="secondary" disabled={busy || disabled || (!!explain && !text.trim())}>
          {button ?? label}
        </button>
        {done && <small role="status">Recorded</small>}
      </form>
    </details>
  )
}
export const pairs = (o: Record<string, string>) => Object.entries(o) as [string, string][]
export function Notes({
  labels,
  data,
  set,
}: {
  labels: Record<string, string>
  data: Record<string, string>
  set: (v: Record<string, string>) => void
}) {
  return (
    <>
      {pairs(labels).map(([k, label]) =>
        ['start', 'target', 'review'].includes(k) ? (
          <label key={k}>
            {label}
            <input
              type="date"
              value={data[k] ?? ''}
              onChange={(e) => set({ ...data, [k]: e.target.value })}
            />
          </label>
        ) : (
          <Text
            key={k}
            label={label}
            value={data[k] ?? ''}
            change={(v) => set({ ...data, [k]: v })}
            short={k === 'title'}
          />
        ),
      )}
    </>
  )
}
