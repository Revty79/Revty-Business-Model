import { basis, worker, monthlyVersion } from '../../../../packages/shared/allocation'
import { HoursWarning } from './HoursWarning'
import { useEffect, useRef, useState } from 'react'
import {
  AlertTriangle,
  ArrowRight,
  ChartNoAxesCombined,
  CheckCircle2,
  ChevronDown,
  Equal,
  LockKeyhole,
  Target,
  TrendingDown,
  TrendingUp,
} from 'lucide-react'
import { roleLabel } from '../../../../packages/shared'
import { type Results, type Scenario } from '../../../../packages/shared/finance'
import { duration, health, labels, money, percent } from './model'
import { MoneyInput } from './Editor'

type Values = { r: Results }
export function Headline({ r, view }: { r?: Results; view?: () => void }) {
  const banner = useRef<HTMLElement>(null)
  const [past, setPast] = useState(false)
  useEffect(() => {
    const observer = new IntersectionObserver(([entry]) => setPast(entry.boundingClientRect.bottom <= 0))
    observer.observe(banner.current!)
    return () => observer.disconnect()
  }, [])
  const Icon = !r || r.profit === '0' ? Equal : r.profit.startsWith('-') ? TrendingDown : TrendingUp
  const figures = r
    ? [
        ['Operating profit / loss', money(r.profit)],
        ['Labor earnings / hour', money(r.laborRate)],
        ['Gross revenue', money(r.revenue)],
        ['Operating expenses', money(r.expenses)],
      ]
    : [
        ['Operating profit / loss', '—'],
        ['Labor earnings / hour', '—'],
        ['Gross revenue', '—'],
        ['Operating expenses', '—'],
      ]
  return (
    <>
      <section ref={banner} className="sim-banner" aria-live="polite" aria-label="Live summary">
        <div className="banner-top">
          <span>
            <Icon size={18} />
            {r?.status ?? 'Check inputs'}
          </span>
          <span>{r ? 'Margin ' + percent(r.margin) : 'Results paused'}</span>
        </div>
        <div className="banner-grid">
          {figures.map(([label, value]) => (
            <div key={label}>
              <span>{label}</span>
              <strong>{value}</strong>
            </div>
          ))}
        </div>
      </section>
      {view && (
        <div className="sim-glance">
          {past && (
            <button onClick={view}>
              {r ? (
                <>
                  <span>
                    Profit / loss<b>{money(r.profit)}</b>
                  </span>
                  <span>
                    Labor / hour<b>{money(r.laborRate)}</b>
                  </span>
                </>
              ) : (
                <span>Check inputs to resume calculations</span>
              )}
              <span>
                Results <ArrowRight size={15} />
              </span>
            </button>
          )}
        </div>
      )}
      {r && r.minutes === 0 && r.distributable !== '0' && (
        <p className="sim-warning">
          <AlertTriangle size={20} />
          No hours were worked. {money(r.undistributed)} remains undistributed. Ownership and reserve
          keep their normal shares. These worker funds stay separate and do not roll forward. This rule
          is provisional.
        </p>
      )}
      {r && r.profit.startsWith('-') && (
        <p className="sim-warning">
          <AlertTriangle size={20} />
          Revenue is {money(r.shortfall)} short of break-even. There are no allocations. Workers owe
          nothing and reserves stay untouched.
        </p>
      )}
    </>
  )
}
function Stats({ items }: { items: Record<string, string> }) {
  return (
    <dl className="sim-stats">
      {Object.entries(items).map(([name, value]) => (
        <div key={name}>
          <dt>{name}</dt>
          <dd>{value}</dd>
        </div>
      ))}
    </dl>
  )
}

type Bar = { title: string; value: string; amount: string; second?: string; color?: string }
function Bars({ rows }: { rows: Bar[] }) {
  const largest = rows.reduce((max, row) => {
    const n = BigInt(row.amount) + BigInt(row.second ?? '0')
    return n > max ? n : max
  }, 1n)
  const length = (value: string) => String((BigInt(value) * 10000n) / largest)
  return (
    <ul className="sim-bars">
      {rows.map(({ title, value, amount, second, color }, i) => (
        <li key={i}>
          <div>
            <span>{title}</span>
            <b>{value}</b>
          </div>
          <svg aria-hidden="true" viewBox="0 0 10000 10" preserveAspectRatio="none">
            <rect width={length(amount)} height="10" fill={color ?? 'var(--sim-violet)'} />
            {second && (
              <rect x={length(amount)} width={length(second)} height="10" fill="var(--sim-gold)" />
            )}
          </svg>
        </li>
      ))}
    </ul>
  )
}
export function Split({ r, view }: { r: Results; view?: () => void }) {
  const rate = basis(r),
    shares = { owner: rate.owner / 100, reserve: rate.growth / 100, workers: worker(rate) / 100 }
  const slices = [
    ['Working partners', shares.workers, r.pool, 'var(--sim-violet)'],
    ['Growth & reserve', shares.reserve, r.reserve, 'var(--sim-green)'],
    ['Ownership', shares.owner, r.owner, 'var(--sim-gold)'],
  ] as const
  let start = 0
  return (
    <section className="panel sim-block">
      <div className="sim-heading">
        <h2>Profit distribution</h2>
        <span className="locked">
          <LockKeyhole size={14} />
          {r.version === monthlyVersion ? 'Configured' : 'Fixed'}
        </span>
      </div>
      <div className="distributable">
        <span>Distributable profit</span>
        <b>{money(r.distributable)}</b>
      </div>
      {r.distributable !== '0' && (
        <svg viewBox="0 0 100 10" aria-hidden="true" className="split-graph" preserveAspectRatio="none">
          {slices.map(([label, share, , fill]) => {
            const offset = start
            start += share
            return <rect key={label} fill={fill} x={offset} width={share} height="10" />
          })}
        </svg>
      )}
      <ul className="split-numbers">
        {slices.map(([title, rate, value, fill]) => (
          <li key={title}>
            <svg width="10" height="10" aria-hidden="true">
              <rect width="10" height="10" rx="3" fill={fill} />
            </svg>
            <span>
              {title} · {rate}%
            </span>
            <b>{money(value)}</b>
          </li>
        ))}
      </ul>
      <Stats
        items={{
          'Undistributed funds': money(r.undistributed),
          'Opening reserve': money(r.opening),
          'Closing reserve': money(r.closing),
          'Combined time': duration(r.minutes),
          'Working participants': String(r.workerCount),
        }}
      />
      {view && (
        <button className="text-btn" onClick={view}>
          See individual results <ArrowRight size={17} />
        </button>
      )}
    </section>
  )
}
export function TargetRate({
  r,
  value,
  change,
}: {
  r?: Results
  value: string
  change: (v: string) => void
}) {
  return (
    <section className="panel sim-block">
      <div className="sim-heading">
        <span className="sim-icon">
          <Target />
        </span>
        <h2>Target earnings</h2>
      </div>
      <MoneyInput label="Desired labor earnings / hour" value={value} optional onChange={change} />
      {value && r && (
        <div className="target-answer">
          {r.targetRevenue === null ? (
            'Enter working time to see required revenue.'
          ) : (
            <>
              Required monthly revenue<strong>{money(r.targetRevenue)}</strong>
            </>
          )}
        </div>
      )}
      <p>
        This is a planning estimate, never a guaranteed rate. Changing revenue, expenses or hours affects
        actual earnings.
      </p>
    </section>
  )
}

function WorkCharts({ r }: Values) {
  return (
    <div className="sim-pair">
      <section className="panel sim-block">
        <h2>Work participation</h2>
        <p>
          Each bar shows time relative to the longest entry. Percentages use everyone’s combined time.
        </p>
        <Bars
          rows={r.participants.map((p) => ({
            title: p.name,
            value: duration(p.minutes) + ' · ' + percent(p.participation),
            amount: String(p.minutes),
            color: 'var(--sim-green)',
          }))}
        />
      </section>
      <section className="panel sim-block">
        <h2>Compensation by person</h2>
        <p>Each total includes labor and any ownership income.</p>
        <div className="bar-key">
          <span>Labor</span>
          <span>Ownership</span>
        </div>
        <Bars
          rows={r.participants.map((p) => ({
            title: p.name,
            value: money(p.combined),
            amount: p.labor,
            second: p.ownership,
          }))}
        />
      </section>
    </div>
  )
}
function How({ r }: Values) {
  const rate = basis(r),
    shares = { owner: rate.owner / 100, reserve: rate.growth / 100, workers: worker(rate) / 100 }
  return (
    <details className="panel sim-block sim-details explain">
      <summary>
        How this was calculated
        <ChevronDown size={18} />
      </summary>
      <p>
        Engine {r.version} · {r.currency} · One hypothetical month
      </p>
      <ol>
        <li>
          Revenue {money(r.revenue)} minus expenses {money(r.expenses)} gives {money(r.profit)}. Only
          positive profit is shared, leaving {money(r.distributable)} to allocate.
        </li>
        <li>
          Apply {shares.owner}% for ownership, {shares.reserve}% for reserve and {shares.workers}% for
          workers. The reconciled amounts are {money(r.owner)} + {money(r.reserve)} + {money(r.pool)} ={' '}
          {money(r.distributable)}.
        </li>
        <li>
          Profit margin divides the operating result by revenue ({percent(r.margin)}). Expenses use{' '}
          {percent(r.expenseRatio)} of revenue. Both are N/A when revenue is zero. Break-even revenue
          equals expenses of {money(r.breakEven)}.
        </li>
        <li>
          The reserve moves from {money(r.opening)} to {money(r.closing)} by adding {money(r.reserve)}.
          No money is withdrawn automatically.
        </li>
        <li>
          {r.minutes
            ? `The distributed pool of ${money(r.distributed)} × 60 ÷ ${r.minutes.toLocaleString('en-US')} minutes gives an average of ${money(r.laborRate)} for one hour of work.`
            : 'There are no working minutes, so no labor rate can be calculated.'}{' '}
          Ownership is separate.
        </li>
        <li>
          At each split, whole cents go first. Leftover cents go to the largest fractional remainders.
          Ties use ascending stable IDs.{' '}
          {r.version === monthlyVersion &&
            'The worker pool always receives at least half, rounding its floor up to the next cent.'}{' '}
          Displayed percentages are rounded only for reading.
        </li>
      </ol>
      {r.participants.map((p) => (
        <div key={p.id} className="equation">
          <b>{p.name}</b> <small>({p.id})</small>
          <p>
            {r.minutes
              ? `${p.minutes} ÷ ${r.minutes} minutes × ${money(r.pool)} → ${money(p.labor)} for work.`
              : 'No time recorded.'}{' '}
            {p.role === 'OWNER' && `Plus ${money(p.ownership)} for ownership = ${money(p.combined)}.`}
          </p>
        </div>
      ))}
      <p className="reconciled">
        <CheckCircle2 size={19} />
        Reconciled to the cent
      </p>
      <p>
        Combined compensation {money(r.paid)} + reserve {money(r.reserve)} + undistributed funds{' '}
        {money(r.undistributed)} = {money(r.distributable)}.
      </p>
    </details>
  )
}
export function Report({ input, r }: { input: Pick<Scenario, 'target' | 'month'>; r: Results }) {
  const owner = r.participants.find((p) => p.role === 'OWNER')!
  return (
    <div className="sim-stack">
      <div className="sim-pair">
        <section className="panel sim-block">
          <div className="sim-heading">
            <span className="sim-icon">
              <ChartNoAxesCombined />
            </span>
            <h2>Monthly performance</h2>
          </div>
          <Bars
            rows={[
              {
                title: 'Gross revenue',
                amount: r.revenue,
                value: money(r.revenue),
                color: 'var(--sim-green)',
              },
              {
                title: 'Operating expenses',
                amount: r.expenses,
                value: money(r.expenses),
                color: 'var(--sim-gold)',
              },
            ]}
          />
          <Stats items={health(r)} />
        </section>
        <Split r={r} />
      </div>
      <section className="panel sim-block">
        <h2>Individual results</h2>
        <p>
          {owner.minutes
            ? 'The owner worked ' + duration(owner.minutes) + '.'
            : 'The owner did not work.'}{' '}
          Hourly earnings include only labor. N/A means the calculation has no valid denominator.
        </p>
        <div className="pay-list">
          {r.participants.map((p) => (
            <article key={p.id}>
              <HoursWarning month={input.month} minutes={p.minutes} />
              <div className="who">
                <div>
                  <h3>{p.name}</h3>
                  <small>
                    {roleLabel[p.role]} · {duration(p.minutes)} · {percent(p.participation)}
                  </small>
                </div>
                <div>
                  <small>Total</small>
                  <b>{money(p.combined)}</b>
                </div>
              </div>
              <Stats
                items={{
                  Labor: money(p.labor),
                  Ownership: money(p.ownership),
                  'Labor / hour': money(p.hourly),
                }}
              />
            </article>
          ))}
        </div>
      </section>
      <WorkCharts r={r} />
      {input.target && (
        <section className="panel sim-block">
          <h2>Target analysis</h2>
          <Stats
            items={{
              'Desired labor earnings / hour': '$' + input.target,
              'Required revenue': money(r.targetRevenue),
            }}
          />
          <p>Assumes the same expenses and time. A target never changes the distribution.</p>
        </section>
      )}
      <How r={r} />
    </div>
  )
}
export function comparisonRows(r: Results) {
  return { ...labels(r), ...health(r), 'Revenue for target': money(r.targetRevenue) }
}
