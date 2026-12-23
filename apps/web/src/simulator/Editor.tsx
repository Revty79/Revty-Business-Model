import { HoursWarning } from './HoursWarning'
import { useState } from 'react'
import {
  ArrowDownLeft,
  ArrowUpRight,
  ChevronDown,
  Copy,
  Plus,
  Trash2,
  UsersRound,
  Clock3,
  NotebookPen,
} from 'lucide-react'
import {
  amountSchema,
  categories,
  maxRows,
  type Results,
  type Expense,
} from '../../../../packages/shared/finance'
import { roleLabel, type Role } from '../../../../packages/shared'
import { duration, money, percent, validTime, type Entry, type Draft } from './model'

type Props = { d: Draft; change: (delta: Partial<Draft>) => void; r?: Results }

export function MoneyInput({
  label,
  value,
  onChange,
  optional = false,
}: {
  label: string
  value: string
  onChange: (v: string) => void
  optional?: boolean
}) {
  const invalid = !(optional && !value) && !amountSchema.safeParse(value).success
  return (
    <label className="sim-field">
      {label}
      <span className="money-field">
        <span aria-hidden="true">$</span>
        <input
          inputMode="decimal"
          aria-label={label}
          value={value}
          placeholder={optional ? 'Optional' : '0.00'}
          aria-invalid={invalid}
          maxLength={33}
          onChange={(e) => onChange(e.target.value)}
        />
      </span>
      {invalid && <small className="danger">Use 0 or more, up to 2 decimals.</small>}
    </label>
  )
}
function Lines({ d, change, r, expense }: { expense: boolean } & Props) {
  const entries = expense ? d.expenses : d.revenue
  const noun = expense ? 'expense' : 'revenue'
  const Icon = expense ? ArrowUpRight : ArrowDownLeft
  const update = (id: string, patch: Partial<Expense>) => {
    if (expense)
      change({ expenses: d.expenses.map((row) => (row.id === id ? { ...row, ...patch } : row)) })
    else change({ revenue: d.revenue.map((row) => (row.id === id ? { ...row, ...patch } : row)) })
  }
  function add() {
    const item = { id: crypto.randomUUID(), description: '', amount: '0' }
    if (expense) change({ expenses: [...d.expenses, { ...item, category: 'Other' }] })
    else change({ revenue: [...d.revenue, item] })
  }
  return (
    <section className="panel sim-block">
      <div className="sim-heading">
        <span className={'sim-icon ' + (expense ? 'cost' : 'income')}>
          <Icon />
        </span>
        <h2>{expense ? 'Operating expenses' : 'Revenue'}</h2>
        <strong>{r ? money(expense ? r.expenses : r.revenue) : '—'}</strong>
      </div>
      {expense && <p>Enter hypothetical costs only. Leave out all profit distributions.</p>}
      {entries.map(({ id, description, amount }, i) => {
        const title = (expense ? 'Expense' : 'Revenue') + ' ' + (i + 1)
        return (
          <div key={id} className="line-item">
            {expense && (
              <div className="category-row">
                <label className="sim-field">
                  Category
                  <select
                    aria-label={title + ' category'}
                    value={d.expenses[i].category}
                    onChange={(e) => update(id, { category: e.target.value as Expense['category'] })}
                  >
                    {categories.map((c) => (
                      <option key={c}>{c}</option>
                    ))}
                  </select>
                </label>
                <small>
                  {r ? percent(r.expenseShares.find((p) => p.id === id)!.percent) : '—'} of expenses
                </small>
              </div>
            )}
            <div className="line-fields">
              <label className="sim-field">
                Description
                <input
                  placeholder={expense ? 'e.g. Tools' : 'e.g. Sales'}
                  aria-label={title + ' description'}
                  value={description}
                  maxLength={140}
                  onChange={(e) => update(id, { description: e.target.value })}
                />
              </label>
              <MoneyInput
                label={title + ' amount'}
                value={amount}
                onChange={(value) => update(id, { amount: value })}
              />
              <button
                className="icon-button danger"
                aria-label={'Remove ' + title.toLowerCase()}
                onClick={() =>
                  expense
                    ? change({ expenses: d.expenses.filter((e) => e.id !== id) })
                    : change({ revenue: d.revenue.filter((e) => e.id !== id) })
                }
              >
                <Trash2 size={18} />
              </button>
            </div>
          </div>
        )
      })}
      {!entries.length && !expense && <p>Add sales or other income for the month.</p>}
      <button className="text-btn" disabled={entries.length >= maxRows} onClick={add}>
        <Plus size={17} />
        Add {noun}
      </button>
    </section>
  )
}
function People({ d, change, r }: Props) {
  const [hours, setHours] = useState('100')
  const [extra, setExtra] = useState('0')
  const people = d.participants
  const owner = people.find((p) => p.role === 'OWNER')!
  const update = (id: string, patch: Partial<Entry>) =>
    change({ participants: people.map((p) => (p.id === id ? { ...p, ...patch } : p)) })
  function assign(id: string, role: Role) {
    if (role === 'OWNER') {
      const previous = people.find((p) => p.id === id)!.role
      change({
        participants: people.map((p) =>
          p.id === id ? { ...p, role } : p.role === 'OWNER' ? { ...p, role: previous } : p,
        ),
      })
    } else update(id, { role })
  }
  function add(person?: Entry) {
    const copy: Entry = {
      id: crypto.randomUUID(),
      role: person?.role === 'MANAGER' ? 'MANAGER' : 'PARTNER',
      name: person ? person.name.slice(0, 93) + ' (copy)' : 'Partner ' + people.length,
      hours: person?.hours ?? '0',
      extra: person?.extra ?? '0',
    }
    change({ participants: [...people, copy] })
  }
  return (
    <section className="panel sim-block">
      <div className="sim-heading">
        <span className="sim-icon">
          <UsersRound />
        </span>
        <h2>Working partners</h2>
        <strong>{r ? duration(r.minutes) : '—'}</strong>
      </div>
      <p>Fictional people only. Choosing a new owner swaps their role with the previous owner.</p>
      <details className="sim-details">
        <summary>
          <Clock3 size={17} />
          Set equal time for everyone
          <ChevronDown size={16} />
        </summary>
        <div className="time-row">
          <label className="sim-field">
            Hours each
            <input
              inputMode="numeric"
              maxLength={6}
              value={hours}
              onChange={(e) => setHours(e.target.value)}
            />
          </label>
          <label className="sim-field">
            Minutes each
            <input
              inputMode="numeric"
              maxLength={2}
              value={extra}
              onChange={(e) => setExtra(e.target.value)}
            />
          </label>
          <button
            className="secondary"
            disabled={!validTime(hours, extra)}
            onClick={() => change({ participants: people.map((p) => ({ ...p, hours, extra })) })}
          >
            Apply to all
          </button>
        </div>
      </details>
      {people.map((p, i) => {
        const title = 'Person ' + (i + 1)
        const result = r?.participants.find((row) => row.id === p.id)
        return (
          <div key={p.id} className="sim-person">
            <div className="two-fields">
              <label className="sim-field">
                Name
                <input
                  aria-label={title + ' name'}
                  maxLength={100}
                  value={p.name}
                  onChange={(e) => update(p.id, { name: e.target.value })}
                />
              </label>
              <label className="sim-field">
                Role
                <select
                  aria-label={title + ' role'}
                  value={p.role}
                  disabled={p.id === owner.id}
                  onChange={(e) => assign(p.id, e.target.value as Role)}
                >
                  {Object.entries(roleLabel).map(([key, label]) => (
                    <option key={key} value={key}>
                      {label}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            <div className="time-row">
              <label className="sim-field">
                Hours
                <input
                  aria-label={title + ' hours'}
                  inputMode="numeric"
                  maxLength={6}
                  value={p.hours}
                  onChange={(e) => update(p.id, { hours: e.target.value })}
                />
              </label>
              <label className="sim-field">
                Minutes
                <input
                  aria-label={title + ' minutes'}
                  inputMode="numeric"
                  maxLength={2}
                  value={p.extra}
                  onChange={(e) => update(p.id, { extra: e.target.value })}
                />
              </label>
              <button
                className="icon-button"
                title="Duplicate person"
                aria-label={'Duplicate ' + title.toLowerCase()}
                disabled={people.length >= maxRows}
                onClick={() => add(p)}
              >
                <Copy size={18} />
              </button>
              {p.role !== 'OWNER' && (
                <button
                  className="icon-button danger"
                  title="Remove person"
                  aria-label={'Remove ' + title.toLowerCase()}
                  onClick={() => change({ participants: people.filter((row) => row.id !== p.id) })}
                >
                  <Trash2 size={18} />
                </button>
              )}
            </div>
            {!validTime(p.hours, p.extra) && (
              <p className="danger">Enter whole hours and 0–59 minutes.</p>
            )}
            {validTime(p.hours, p.extra) && (
              <HoursWarning month={d.month} minutes={Number(p.hours) * 60 + Number(p.extra)} />
            )}
            {result && (
              <small>
                {p.id === owner.id ? (result.minutes ? 'Owner worked · ' : 'Owner did not work · ') : ''}
                {money(result.labor)} for work
              </small>
            )}
          </div>
        )
      })}
      <button className="text-btn" onClick={() => add()} disabled={people.length >= maxRows}>
        <Plus size={17} />
        Add partner
      </button>
    </section>
  )
}

export function Editor({ d, change, r }: Props) {
  return (
    <div className="sim-stack">
      <section className="panel sim-block">
        <div className="two-fields intro-fields">
          <label className="sim-field">
            Simulation name
            <input value={d.name} maxLength={100} onChange={(e) => change({ name: e.target.value })} />
          </label>
          <label className="sim-field">
            Month
            <input type="month" value={d.month} onChange={(e) => change({ month: e.target.value })} />
          </label>
        </div>
        <details className="sim-details">
          <summary>
            <NotebookPen size={17} />
            Business details &amp; balances
            <ChevronDown size={16} />
          </summary>
          <div className="two-fields">
            <MoneyInput
              label="Opening reserve"
              value={d.reserve}
              onChange={(reserve) => change({ reserve })}
            />
            <MoneyInput
              label="Operating cash"
              value={d.cash}
              optional
              onChange={(cash) => change({ cash })}
            />
          </div>
          <small>Opening cash is recorded for context. It does not change profit.</small>
          <label className="sim-field">
            Business description
            <textarea
              maxLength={1000}
              value={d.description}
              onChange={(e) => change({ description: e.target.value })}
            />
          </label>
          <label className="sim-field">
            Notes
            <textarea
              maxLength={4000}
              value={d.notes}
              onChange={(e) => change({ notes: e.target.value })}
            />
          </label>
        </details>
      </section>
      <Lines d={d} change={change} r={r} expense={false} />
      <Lines d={d} change={change} r={r} expense />
      <People d={d} change={change} r={r} />
    </div>
  )
}
