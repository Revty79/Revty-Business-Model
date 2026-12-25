import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { api, message } from '../api'
import {
  allocation,
  parseRate,
  rateText,
  rateLabel,
  reference,
  worker,
  monthlyVersion,
  type Model,
  type Allocation,
} from '../../../../packages/shared/allocation'
import type { Annual, Year } from '../../../../packages/shared/annual'
import { configurations } from '../../../../packages/shared/financial-examples'
import { money, percent } from './model'
import { percentage } from '../../../../packages/shared/finance'
import './simulator.css'
import './financial.css'

export type Edition<T> = {
  id: string
  author: string
  version: string
  createdAt: string
  number: number
  experimentId: string
  sourceId?: string
  experiment: { revision: number; archived: boolean; fixture: boolean }
  input: T
  result: T extends Year ? Annual : { workers: number }
}
export type Definition = Edition<Model>
export type SavedYear = Edition<Year>
export const stamp = (d: string) => new Date(d).toLocaleString()
export function invalidRate(r: Allocation) {
  return !allocation.safeParse(r).success
}
export function Notice({ text }: { text: string }) {
  return text ? (
    <p className="error" role="alert">
      {text}
    </p>
  ) : null
}
export function Field({
  label,
  value,
  set,
  kind = 'text',
  max = 1000,
}: {
  label: string
  value: string
  set: (s: string) => void
  kind?: string
  max?: number
}) {
  return (
    <label className="fin-field">
      {label}
      {kind === 'long' ? (
        <textarea value={value} rows={3} maxLength={max} onChange={(e) => set(e.target.value)} />
      ) : (
        <input
          inputMode={kind === 'money' ? 'decimal' : undefined}
          type={kind === 'money' ? 'text' : kind}
          value={value}
          maxLength={max}
          onChange={(e) => set(e.target.value)}
        />
      )}
    </label>
  )
}
export function Bar({ r }: { r: Allocation }) {
  if (invalidRate(r)) return null
  const rows = [
    ['Ownership', r.owner, 'var(--sim-gold)'],
    ['Growth & emergency', r.growth, 'var(--sim-green)'],
    ['Working partners', worker(r), 'var(--sim-violet)'],
  ] as const
  let x = 0
  return (
    <div className="fin-split">
      <svg viewBox="0 0 10000 12" aria-hidden="true" preserveAspectRatio="none">
        {rows.map(([key, w, color]) => {
          const start = x
          x += w
          return <rect key={key} x={start} y={0} height="12" width={w} fill={color} />
        })}
      </svg>
      <div className="fin-key">
        {rows.map(([key, v, color]) => (
          <span key={key}>
            <svg width="10" height="10" aria-hidden="true">
              <circle cx="5" cy="5" r="5" fill={color} />
            </svg>
            {key} <b>{rateText(v)}%</b>
          </span>
        ))}
      </div>
    </div>
  )
}
export function options(models: Definition[]) {
  return [
    ...configurations.map(([name, r], j) => ({
      value: 'sample' + j,
      label: name + ' · ' + rateLabel(r),
      rate: r,
    })),
    ...models.map((m) => ({
      value: m.id,
      label:
        m.input.name +
        ' · r' +
        m.number +
        ' · ' +
        rateLabel(m.input.rate) +
        (m.experiment.archived ? ' · Archived' : ''),
      rate: { ...m.input.rate, model: m.id },
    })),
  ]
}
export function RateEditor({
  r,
  change,
  models = [],
  title = 'Allocation',
  preset = true,
}: {
  r: Allocation
  change: (r: Allocation) => void
  models?: Definition[]
  title?: string
  preset?: boolean
}) {
  const [text, set] = useState({
    owner: Number.isFinite(r.owner) ? rateText(r.owner) : '',
    growth: Number.isFinite(r.growth) ? rateText(r.growth) : '',
  })
  const list = options(models)
  const edited = (key: 'owner' | 'growth', v: string) => {
    set({ ...text, [key]: v })
    change({ owner: r.owner, growth: r.growth, [key]: parseRate(v) })
  }
  const load = (rate: Allocation) => {
    set({ owner: rateText(rate.owner), growth: rateText(rate.growth) })
    change({ ...rate })
  }
  const bad = invalidRate(r)
  return (
    <section className="fin-rates sim-stack">
      <div className="sim-heading">
        <h3>{title}</h3>
        <button type="button" className="text-btn" onClick={() => load(reference)}>
          Restore 10/20/70
        </button>
      </div>
      {preset && (
        <label className="fin-field">
          Model version
          <select
            value={r.model ?? ''}
            onChange={(e) => {
              const v = list.find((x) => x.value === e.target.value)
              if (v) load(v.rate)
            }}
          >
            <option value="" disabled>
              Inline · saved with this period
            </option>
            {list.map((v) => (
              <option key={v.value} value={v.value}>
                {v.label}
              </option>
            ))}
          </select>
        </label>
      )}
      <div className="fin-grid">
        {(['owner', 'growth'] as const).map((key) => {
          const label = key === 'owner' ? 'Ownership' : 'Growth & emergency'
          return (
            <div key={key}>
              <Field label={label + ' (%)'} kind="money" value={text[key]} set={(s) => edited(key, s)} />
              <input
                className="fin-range"
                type="range"
                aria-label={label + ' slider'}
                aria-valuetext={text[key] + ' percent'}
                min={0}
                max={5000}
                step={1}
                value={Number.isFinite(r[key]) ? Math.min(r[key], 5000) : 0}
                onChange={(e) => edited(key, rateText(Number(e.target.value)))}
              />
            </div>
          )
        })}
      </div>
      {bad ? (
        <Notice text="Enter nonnegative percentages with up to two decimals. Ownership and growth together cannot exceed 50%." />
      ) : (
        <Bar r={r} />
      )}
    </section>
  )
}

export function useArchive(refresh: () => Promise<void>) {
  const [error, warn] = useState('')
  async function archive(item: Definition | SavedYear) {
    try {
      await api('experiments/archive', {
        id: item.experimentId,
        expected: item.experiment.revision,
        archive: !item.experiment.archived,
      })
      await refresh()
      warn('')
    } catch (e) {
      warn(message(e))
    }
  }
  return { archive, error }
}
export function Shelf({
  rows,
  open,
  duplicate,
  refresh,
}: {
  rows: (Definition | SavedYear)[]
  open: (id: string) => void
  duplicate: (id: string) => void
  refresh: () => Promise<void>
}) {
  const { error, archive } = useArchive(refresh)
  const [filter, set] = useState('Current')
  const shown = rows.filter((r) =>
    filter === 'Current'
      ? r.number === r.experiment.revision && !r.experiment.archived
      : filter === 'Archived'
        ? r.experiment.archived
        : r.number !== r.experiment.revision,
  )
  return (
    <section className="panel sim-block">
      <div className="sim-heading">
        <h2>Saved versions</h2>
        <select aria-label="Show versions" value={filter} onChange={(e) => set(e.target.value)}>
          {['Current', 'History', 'Archived'].map((k) => (
            <option key={k}>{k}</option>
          ))}
        </select>
      </div>
      <Notice text={error} />
      {!shown.length && <p>No matching versions.</p>}
      {shown.map((r) => (
        <article key={r.id} className="fin-saved">
          <div>
            <b>
              {r.input.name} · r{r.number}
            </b>
            <p>
              {'rate' in r.input
                ? rateLabel(r.input.rate) +
                  ' · ' +
                  (r.input.published ? 'Published simulation' : 'Private draft')
                : r.input.year + ' · ' + r.input.retention.method}{' '}
              {r.experiment.fixture ? '· Example' : ''}
            </p>
            <small>
              {r.author} · {stamp(r.createdAt)} · {r.version}
              {r.number !== r.experiment.revision ? ' · Historical' : ''}
            </small>
          </div>
          <div className="actions">
            <button className="secondary" onClick={() => open(r.id)}>
              Open
            </button>
            <button className="text-btn" onClick={() => duplicate(r.id)}>
              Duplicate
            </button>
            {!r.experiment.fixture && r.number === r.experiment.revision && (
              <button className="text-btn" onClick={() => archive(r)}>
                {r.experiment.archived ? 'Restore' : 'Archive'}
              </button>
            )}
          </div>
        </article>
      ))}
    </section>
  )
}
export function Amounts({ values }: { values: Record<string, string> }) {
  return (
    <dl className="fin-amounts">
      {Object.entries(values).map(([k, v]) => (
        <div key={k}>
          <dt>{k}</dt>
          <dd>{v}</dd>
        </div>
      ))}
    </dl>
  )
}
type Column = { label: string; caption: string; values: Record<string, string | null> }
export function Differences({ columns }: { columns: Column[] }) {
  const base = columns[0].values
  const keys = [...new Set(columns.flatMap((c) => Object.keys(c.values)))]
  return (
    <div className="sim-stack">
      <small>
        Changes use the first column as the reference. Percent change divides the difference by its
        positive reference value. A dash indicates no comparable amount.
      </small>
      <div className="fin-columns">
        {columns.map((col, j) => (
          <article className="panel sim-block" key={j}>
            <h3>{col.label}</h3>
            <small>{col.caption}</small>
            {keys.map((key) => {
              const v = col.values[key],
                b = base[key],
                diff = b != null && v != null ? String(BigInt(v) - BigInt(b)) : null
              return (
                <div key={key} className="fin-delta">
                  <span>{key}</span>
                  <b>{v == null ? '—' : money(v)}</b>
                  {j > 0 && (
                    <small>
                      {diff === null
                        ? '—'
                        : money(diff) +
                          (b != null && BigInt(b) > 0n
                            ? ' · ' + percent(percentage(BigInt(diff), BigInt(b)))
                            : '')}
                    </small>
                  )}
                </div>
              )
            })}
          </article>
        ))}
      </div>
    </div>
  )
}
export function Published() {
  type Public = Pick<Definition, 'id' | 'author' | 'input' | 'createdAt' | 'number' | 'version'> & {
    archived: boolean
    historical: boolean
  }
  const [rows, set] = useState<Public[]>(),
    [error, warn] = useState('')
  useEffect(() => {
    void api<Public[]>('financial-models?view=published')
      .then(set)
      .catch((e) => warn(message(e)))
  }, [])
  return (
    <div className="page simulator sim-stack">
      <h1>Published financial models</h1>
      <section className="panel sim-block">
        <h2>Original reference · 10/20/70</h2>
        <Bar r={reference} />
        <p>
          These are simulation scenarios only. Operating costs come out first. On positive profit,
          workers receive the remainder, at least half including the last odd cent. Every accepted minute
          counts equally, including an owner’s working time. Any eligible year-end surplus follows annual
          minutes without another ownership deduction. No earnings are guaranteed.
        </p>
        <small>Revised monthly engine · {monthlyVersion} · No operational changes</small>
      </section>
      <Notice text={error} />
      {rows && !rows.length && <p>No published scenarios yet.</p>}
      {rows?.map((v) => (
        <section key={v.id} className="panel sim-block">
          <h2>
            {v.input.name} · r{v.number}
            {v.historical ? ' · Historical' : ''}
            {v.archived ? ' · Archived' : ''}
          </h2>
          <small>
            {v.author} · {stamp(v.createdAt)} · {v.version}
          </small>
          <p>{v.input.description}</p>
          <Bar r={v.input.rate} />
          {v.input.effective && (
            <b>
              Simulated from {v.input.effective} · Previously {rateLabel(v.input.existing)}
            </b>
          )}
          <p>{v.input.explanation}</p>
          <p>{v.input.notice}</p>
        </section>
      ))}
      <Link className="text-btn" to="/">
        Home
      </Link>
    </div>
  )
}
