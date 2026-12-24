import { useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { ChevronRight, ArrowUp, ArrowDown, Trash2 } from 'lucide-react'
import { stamp, useTime } from '../time/state'
import { safeLink, type Revision, type Content } from '../../../../packages/shared/learning'
import './training.css'
export function useLearn() {
  const t = useTime()
  const { me, data } = t
  const { items, facts, names } = data.training
  const current = items.flatMap((i) => (i.current && !i.archived ? [i.current] : []))
  const send = (command: object) => t.run({ action: 'learn', viewer: me.id, command })
  return {
    ...t,
    ...data.training,
    current,
    send,
    admin: me.role !== 'PARTNER',
    own: facts.filter((f) => f.userId === me.id),
    name: (id: string) => names[id] ?? 'Historical partner',
    when: (v: number) => stamp(v, data.zone),
    find: (id: string) =>
      items.flatMap((i) => i.history).find((r) => r.id === id) ?? current.find((v) => v.itemId === id),
  }
}
export const route = (v: Revision) => '/training/read/' + v.id
export function Ref({ id }: { id: string }) {
  const { find } = useLearn(),
    v = find(id)
  if (!v) return <small>Reference unavailable</small>
  return (
    <Link className="learn-link" to={route(v)}>
      {v.data.title} · v{v.number}
      <ChevronRight size={16} />
    </Link>
  )
}
export function Choice({
  label,
  options,
  value,
  change,
}: {
  label: string
  options: [string, string][]
  value: string
  change: (v: string) => void
}) {
  return (
    <label>
      {label}
      <select value={value} onChange={(e) => change(e.target.value)}>
        {options.map(([id, name]) => (
          <option key={id} value={id}>
            {name}
          </option>
        ))}
      </select>
    </label>
  )
}
export const choices = (labels: readonly string[]): [string, string][] => labels.map((t) => [t, t])
export const list = (s: string) =>
  s
    .split('\n')
    .map((k) => k.trim())
    .filter(Boolean)
export function Checks({
  label,
  options,
  value,
  change,
}: {
  label: string
  options: [string, string][]
  value: string[]
  change: (v: string[]) => void
}) {
  return (
    <details className="learn-fold">
      <summary>
        {label} · {value.length}
      </summary>
      {!options.length && <p>No applicable records.</p>}
      {options.map(([id, name]) => (
        <label key={id} className="tick">
          <input
            type="checkbox"
            checked={value.includes(id)}
            onChange={() => change(value.includes(id) ? value.filter((k) => k !== id) : [...value, id])}
          />
          {name}
        </label>
      ))}
    </details>
  )
}
export function Toggle({
  label,
  value,
  change,
}: {
  label: string
  value: boolean
  change: (v: boolean) => void
}) {
  return (
    <label className="tick">
      <input type="checkbox" checked={value} onChange={() => change(!value)} />
      {label}
    </label>
  )
}
export function Text({
  label,
  value,
  change,
  short = false,
}: {
  label: string
  value: string
  change: (v: string) => void
  short?: boolean
}) {
  return (
    <label>
      {label}
      {short ? (
        <input maxLength={160} value={value} onChange={(e) => change(e.target.value)} />
      ) : (
        <textarea rows={3} maxLength={3000} value={value} onChange={(e) => change(e.target.value)} />
      )}
    </label>
  )
}
export function EditList<T>({
  rows,
  set,
  render,
  create,
  label,
}: {
  rows: T[]
  set: (rows: T[]) => void
  render: (v: T, update: (patch: Partial<T>) => void, i: number) => ReactNode
  create: () => T
  label: string
}) {
  const swap = (i: number, j: number) => {
    const next = [...rows]
    ;[next[i], next[j]] = [rows[j], rows[i]]
    set(next)
  }
  return (
    <>
      {rows.map((v, i) => (
        <section key={i} className="learn-well time-stack">
          <div className="clock-row spread">
            <b>
              {label} {i + 1}
            </b>
            <div className="clock-row">
              {[ArrowUp, ArrowDown, Trash2].map((Icon, j) => (
                <button
                  key={j}
                  type="button"
                  aria-label={['Move up', 'Move down', 'Remove'][j] + ' ' + label + ' ' + (i + 1)}
                  className="icon-button"
                  disabled={(j === 0 && !i) || (j === 1 && i === rows.length - 1)}
                  onClick={() =>
                    j === 2 ? set(rows.filter((_, k) => k !== i)) : swap(i, j === 0 ? i - 1 : i + 1)
                  }
                >
                  <Icon size={18} />
                </button>
              ))}
            </div>
          </div>
          {render(v, (patch) => set(rows.map((old, k) => (k === i ? { ...old, ...patch } : old))), i)}
        </section>
      ))}
      <button className="secondary" type="button" onClick={() => set([...rows, create()])}>
        Add {label.toLowerCase()}
      </button>
    </>
  )
}
export function Body({ d }: { d: Content }) {
  return (
    <div className="learn-body">
      {d.blocks.map(({ type, text, href }, i) => {
        const lines = list(text),
          heading = [
            'Paragraph',
            'Link',
            'Heading',
            'Table',
            'Bullets',
            'Numbered instructions',
            'Checklist',
          ].includes(type) ? null : (
            <h3>{type}</h3>
          )
        if (type === 'Heading') return <h3 key={i}>{text}</h3>
        if (type === 'Link')
          return safeLink(href) ? (
            <a key={i} className="learn-link" href={href} rel="noreferrer">
              {text || href}
            </a>
          ) : (
            <p key={i}>Check link address.</p>
          )
        if (type === 'Table')
          return (
            <div key={i} className="learn-table">
              <table>
                <tbody>
                  {lines.map((row, k) => (
                    <tr key={k}>
                      {row.split('|').map((s, j) => (k ? <td key={j}>{s}</td> : <th key={j}>{s}</th>))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )
        const items = lines.map((s, j) => <li key={j}>{s}</li>)
        return (
          <section key={i} className={type === 'Warning' || type === 'Important' ? 'time-tip' : ''}>
            {heading}
            {['Numbered instructions', 'Ordered steps'].includes(type) ? (
              <ol>{items}</ol>
            ) : ['Checklist', 'Required checks', 'Optional checks'].includes(type) ? (
              lines.map((s, j) => (
                <label className="tick" key={j}>
                  <input type="checkbox" />
                  {s}
                </label>
              ))
            ) : type === 'Bullets' ? (
              <ul>{items}</ul>
            ) : (
              <p>{text}</p>
            )}
          </section>
        )
      })}
    </div>
  )
}
export function Comment({
  label,
  action,
  optional = false,
}: {
  label: string
  action: (text: string) => Promise<boolean>
  optional?: boolean
}) {
  const [text, set] = useState(''),
    { busy } = useTime()
  return (
    <div className="time-stack">
      <Text label={label} value={text} change={set} />
      <button
        type="button"
        className="secondary"
        disabled={busy || (!optional && !text.trim())}
        onClick={async () => {
          if (await action(text)) set('')
        }}
      >
        {label}
      </button>
    </div>
  )
}
