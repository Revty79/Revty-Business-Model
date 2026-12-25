import { useState } from 'react'
import { type Year, type Period, type Annual, reserveFields } from '../../../../packages/shared/annual'
import { type Summary, type Snapshot, amountSchema } from '../../../../packages/shared/finance'
import { reference } from '../../../../packages/shared/allocation'
import { type Definition, RateEditor, Field, Notice, invalidRate } from './FinancialControls'
import { HoursWarning } from './HoursWarning'
import { months, PeriodResult } from './AnnualReport'
import { duration, money } from './model'
import { loadSnapshot } from './Library'
import { message } from '../api'

// Import totals only. Shared owner identity is explicit. A conflicting ID must
// never silently reassign prior annual minutes to a different person.
function imported(s: Year, i: number, t: Snapshot) {
  const next = structuredClone(s),
    owner = next.people.find((p) => p.role === 'OWNER')!
  const read = (v: string) => amountSchema.parse(money(v).replace(/[$,]/g, ''))
  const sales = read(t.results.revenue),
    costs = read(t.results.expenses)
  const m = next.months[i]
  m.time.forEach((p) => (p.minutes = 0))
  for (const p of t.input.participants) {
    const id = p.role === 'OWNER' ? owner.id : p.id
    const found = next.people.find((a) => a.id === id)
    if (!found) {
      if (next.people.length >= 200) throw Error('This import would exceed 200 participants.')
      next.people.push({ id, name: p.name, role: p.role })
      for (const month of next.months) month.time.push({ id, minutes: 0 })
    } else if (p.role !== 'OWNER' && (p.name !== found.name || p.role !== found.role)) {
      throw Error(
        'Conflicting partner ID for ' + p.name + '. Check identities or start a separate year.',
      )
    }
    m.time.find((a) => a.id === id)!.minutes = p.minutes
  }
  return {
    ...next,
    months: next.months.map((v, j) =>
      i === j
        ? {
            ...v,
            sales,
            costs,
            rate: t.allocation ?? reference,
            source: { id: t.scenario.id, revision: t.number },
          }
        : v,
    ),
  }
}
type Props = {
  s: Year
  r?: Annual
  update: (v: Partial<Year>) => void
  index: number
  choose: (j: number) => void
  locked: boolean
  items: Summary[]
  models: Definition[]
  busy: (value: boolean) => void
}
export function Periods({ s, r, update, index: i, choose, locked, items, models, busy }: Props) {
  const [key, refresh] = useState(0),
    [until, end] = useState(11)
  const [pick, select] = useState(''),
    [revision, revise] = useState(''),
    [error, warn] = useState('')
  const m = s.months[i],
    item = items.find((t) => t.id === pick)
  const through = Math.max(i + 1, until)
  function change(v: Partial<Period>) {
    update({ months: s.months.map((a, j) => (i === j ? { ...a, ...v } : a)) })
  }
  function repeat(rate: boolean) {
    if (
      !confirm(
        'Replace ' +
          (rate ? 'allocation' : 'sales, costs and minutes') +
          ' from ' +
          months[i + 1] +
          ' through ' +
          months[through] +
          '?',
      )
    )
      return
    update({
      months: s.months.map((a, j) =>
        j > i && j <= through
          ? { ...a, ...(rate ? { rate: m.rate } : { sales: m.sales, costs: m.costs, time: m.time }) }
          : a,
      ),
    })
  }
  async function bring() {
    if (!item) return
    if (!/^[1-9]\d*$/.test(revision) || Number(revision) > item.revision) {
      warn('Choose an existing revision.')
      return
    }
    warn('')
    busy(true)
    try {
      const t = await loadSnapshot(item.id, Number(revision))
      const next = imported(s, i, t)
      if (
        !confirm(
          'Replace ' +
            months[i] +
            ' revenue, costs, allocation and minutes? Count ' +
            t.input.participants.find((a) => a.role === 'OWNER')!.name +
            ' as ' +
            s.people.find((a) => a.role === 'OWNER')!.name +
            '. Match other workers by ID. Keep annual balances and spending.',
        )
      )
        return
      update(next)
      refresh((k) => k + 1)
    } catch (e) {
      warn(message(e))
    } finally {
      busy(false)
    }
  }
  function editPerson(id: string, patch: Partial<Year['people'][number]>) {
    update({ people: s.people.map((p) => (p.id === id ? { ...p, ...patch } : p)) })
  }
  return (
    <div className="sim-stack">
      <nav className="fin-months" aria-label="Simulated periods">
        {months.map((name, j) => (
          <button
            key={j}
            aria-pressed={i === j}
            onClick={() => {
              choose(j)
              warn('')
            }}
          >
            {name}
            <small>{r ? money(r.months[j].profit) : 'Check inputs'}</small>
          </button>
        ))}
      </nav>
      <fieldset disabled={locked} className="sim-stack">
        <section className="panel sim-block">
          <div className="sim-heading">
            <h2>
              {months[i]} · {s.year}
            </h2>
            {i > 0 && (
              <button
                className="secondary"
                onClick={() => {
                  if (
                    confirm(
                      'Replace this entire month with the previous month, including spending and commitments?',
                    )
                  ) {
                    change({ ...structuredClone(s.months[i - 1]), source: s.months[i - 1].source })
                    refresh((k) => k + 1)
                  }
                }}
              >
                Copy previous month
              </button>
            )}
          </div>
          <div className="fin-grid">
            <Field
              label="Monthly revenue"
              value={m.sales}
              kind="money"
              set={(sales) => change({ sales })}
            />
            <Field
              label="Monthly operating expenses"
              value={m.costs}
              kind="money"
              set={(costs) => change({ costs })}
            />
          </div>
          <RateEditor
            key={i + '-' + key}
            r={m.rate}
            models={models}
            change={(rate) => change({ rate })}
          />
          {i < 11 && (
            <div className="fin-box sim-stack">
              <label className="fin-field">
                Repeat from {months[i + 1]} through
                <select value={through} onChange={(e) => end(Number(e.target.value))}>
                  {months.map(
                    (name, j) =>
                      j > i && (
                        <option key={j} value={j}>
                          {name}
                        </option>
                      ),
                  )}
                </select>
              </label>
              <div className="actions">
                <button className="secondary" onClick={() => repeat(false)}>
                  Repeat revenue, expenses and time
                </button>
                <button
                  className="secondary"
                  disabled={invalidRate(m.rate)}
                  onClick={() => repeat(true)}
                >
                  Repeat configuration
                </button>
              </div>
              <small>Spending, commitments and adjustments stay as entered.</small>
            </div>
          )}
          <details className="fin-details">
            <summary>Import saved monthly inputs</summary>
            <p>
              Copy totals, time and allocation. Legacy months use the original percentages under revised
              rounding. Review shared worker IDs first. Opening balances and detailed lines stay in the
              source.
            </p>
            <label className="fin-field">
              Monthly source
              <select
                value={pick}
                onChange={(e) => {
                  select(e.target.value)
                  revise(String(items.find((t) => t.id === e.target.value)?.revision ?? ''))
                }}
              >
                <option value="">Choose a saved month</option>
                {items.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name} · through r{t.revision}
                  </option>
                ))}
              </select>
            </label>
            {item && (
              <>
                <Field label="Source revision" value={revision} set={revise} />
                <button onClick={bring}>Import into {months[i]}</button>
              </>
            )}
            <Notice text={error} />
          </details>
          {m.source && (
            <small>
              Based on {items.find((t) => t.id === m.source!.id)?.name ?? m.source.id} · r
              {m.source.revision}. Edits stay in this year.
            </small>
          )}
        </section>
        <section className="panel sim-block">
          <h3>Accepted working time · {months[i]}</h3>
          <p>
            Use whole minutes, including teaching and learning. Enter zero outside a person’s active
            months. Names and roles apply across the year. Each minute has equal weight.
          </p>
          {s.people.map((p) => {
            const t = m.time.find((a) => p.id === a.id)!
            return (
              <div className="fin-box" key={p.id}>
                <div className="fin-grid">
                  <Field
                    label="Participant name"
                    max={100}
                    value={p.name}
                    set={(name) => editPerson(p.id, { name })}
                  />
                  <label className="fin-field">
                    Role
                    <select
                      disabled={p.role === 'OWNER'}
                      value={p.role}
                      onChange={(e) => editPerson(p.id, { role: e.target.value as typeof p.role })}
                    >
                      {p.role === 'OWNER' ? (
                        <option value="OWNER">Owner</option>
                      ) : (
                        <>
                          <option value="PARTNER">Working partner</option>
                          <option value="MANAGER">Manager</option>
                        </>
                      )}
                    </select>
                  </label>
                  <Field
                    label={p.name + ' · minutes'}
                    value={Number.isFinite(t.minutes) ? String(t.minutes) : ''}
                    kind="number"
                    set={(v) =>
                      change({
                        time: m.time.map((a) =>
                          p.id === a.id ? { ...a, minutes: /^\d{1,8}$/.test(v) ? Number(v) : NaN } : a,
                        ),
                      })
                    }
                  />
                </div>
                <small>
                  {Number.isFinite(t.minutes) ? duration(t.minutes) : 'Enter whole minutes'} · {p.id}
                </small>
                {s.year >= 1000 && s.year <= 9999 && (
                  <HoursWarning
                    month={s.year + '-' + String(i + 1).padStart(2, '0')}
                    minutes={t.minutes}
                  />
                )}
                {p.role !== 'OWNER' &&
                  s.months.every((a) => a.time.find((t) => t.id === p.id)?.minutes === 0) && (
                    <button
                      className="text-btn"
                      onClick={() =>
                        update({
                          people: s.people.filter((a) => a.id !== p.id),
                          months: s.months.map((a) => ({
                            ...a,
                            time: a.time.filter((t) => p.id !== t.id),
                          })),
                        })
                      }
                    >
                      Remove unused participant
                    </button>
                  )}
              </div>
            )
          })}
          <button
            className="secondary"
            disabled={s.people.length >= 200}
            onClick={() => {
              const id = crypto.randomUUID()
              update({
                people: [...s.people, { id, name: 'Partner ' + s.people.length, role: 'PARTNER' }],
                months: s.months.map((a) => ({ ...a, time: [...a.time, { id, minutes: 0 }] })),
              })
            }}
          >
            Add simulated participant
          </button>
        </section>
        <section className="panel sim-block">
          <h3>Reserve activity · {months[i]}</h3>
          <p>
            Enter new obligations once. Payment reduces the amount due. Exclude these payments from other
            spending. Remaining funds cover growth first, then emergencies, then adjustments out.
          </p>
          <div className="fin-grid">
            {(Object.keys(reserveFields) as (keyof typeof reserveFields)[]).map((k) => (
              <Field
                key={k}
                label={reserveFields[k]}
                kind="money"
                value={m[k]}
                set={(v) => change({ [k]: v })}
              />
            ))}
          </div>
          <Field
            label="Reason for adjustment or cancellation"
            value={m.reason}
            set={(reason) => change({ reason })}
          />
        </section>
      </fieldset>
      {r && <PeriodResult r={r} index={i} />}
    </div>
  )
}
