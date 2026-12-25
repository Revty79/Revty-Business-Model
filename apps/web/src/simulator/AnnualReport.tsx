import { cents } from '../../../../packages/shared/finance'
import { type Year, type Annual, reserveFields } from '../../../../packages/shared/annual'
import { rateLabel } from '../../../../packages/shared/allocation'
import { money, duration, percent } from './model'
import { Amounts, Differences } from './FinancialControls'
import { roleLabel } from '../../../../packages/shared'
import { useState } from 'react'

export const months = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
]
export function Highlights({ r }: { r: Annual }) {
  return (
    <div className="sim-stack">
      <div className="fin-totals">
        {Object.entries({
          'Operating result': r.profit,
          'Monthly labor paid': r.monthly,
          'Year-end surplus paid': r.surplus,
          'Closing protection': r.protectedClosing,
        }).map(([k, v]) => (
          <div key={k}>
            <span>{k}</span>
            <b>{money(v)}</b>
          </div>
        ))}
      </div>
      {r.shortfall !== '0' && (
        <div className="sim-warning" role="status">
          Funding unresolved · {money(r.shortfall)}. Operating losses {money(r.loss)}, planned spending{' '}
          {money(r.unfunded)}, commitments {money(r.commitmentGap)}, protection {money(r.protectionGap)}.
          No funding is assumed.
        </div>
      )}
      {(r.pending !== '0' || r.undistributed !== '0') && (
        <p className="sim-warning">
          No working time for some funds. Monthly labor held separately · {money(r.undistributed)}.
          Annual surplus pending · {money(r.pending)}.
        </p>
      )}
    </div>
  )
}
export function PeriodResult({ r, index }: { r: Annual; index: number }) {
  const m = r.months[index]
  return (
    <section className="panel sim-block">
      <h3>
        {months[index]} · {rateLabel(m.rate)}
      </h3>
      <Amounts
        values={{
          'Operating result': money(m.profit),
          'Positive profit': money(m.distributable),
          Ownership: money(m.owner),
          'Growth added': money(m.reserve),
          'Worker pool': money(m.pool),
          'Worker funds held': money(m.undistributed),
          'Labor paid': money(m.distributed),
          'Accepted time': duration(m.minutes),
          'Starting reserve': money(m.start),
          'Growth spending funded': money(m.growth),
          'Emergency funded': money(m.emergency),
          'Commitments paid': money(m.settlement),
          'Payment still due': money(m.unpaid),
          'Outstanding commitments': money(m.due),
          'Funded adjustment out': money(m.removed),
          'Unfunded plans': money(m.unfunded),
          'Reserve before retention': money(m.end),
          'Available after commitments': money(m.free),
        }}
      />
      {m.profit.startsWith('-') && (
        <p className="sim-warning">
          Operating loss remains unfunded. No automatic use of cash or reserves.
        </p>
      )}
      <small>
        Monthly engine {m.version} · {m.rate.model ?? 'Inline version in this snapshot'}
      </small>
    </section>
  )
}
export function Statements({ r }: { r: Annual }) {
  return (
    <section className="panel sim-block">
      <h2>Partner statements</h2>
      <p>
        Each month uses that month’s accepted minutes. Annual shares use all {duration(r.minutes)},
        including zero-pay months, teaching, learning and time before departure. Earnings per hour
        exclude ownership.
      </p>
      {r.statements.map((p) => (
        <details key={p.id} className="fin-details">
          <summary>
            {p.name} · {money(p.combined)} combined
          </summary>
          <small>
            {roleLabel[p.role]} · {p.id}
          </small>
          <Amounts
            values={{
              'Annual accepted time': duration(p.minutes),
              'Annual participation': percent(p.participation),
              'Monthly labor paid': money(p.monthly),
              'Ownership only': money(p.ownership),
              'Annual surplus': money(p.surplus),
              'Total labor': money(p.labor),
              'Annual total': money(p.combined),
              'Labor per hour before surplus': money(p.hourly),
              'Labor per hour with surplus': money(p.withSurplus),
            }}
          />
          <p>
            {r.minutes
              ? money(r.eligible) +
                ' × ' +
                p.minutes +
                ' / ' +
                r.minutes +
                ' accepted minutes, reconciled to ' +
                money(p.surplus) +
                '.'
              : 'No annual minutes. Surplus remains separate.'}{' '}
            Whole cents first, then largest remainders with stable IDs breaking ties.
          </p>
          <div className="fin-grid">
            {r.months.map((m, j) => {
              const a = m.participants.find((a) => a.id === p.id)!
              return (
                <article key={j} className="fin-box">
                  <b>
                    {months[j]} · {duration(a.minutes)}
                  </b>
                  <p>
                    {percent(a.participation)} · {money(a.labor)} labor
                  </p>
                  {a.minutes > 0 && a.labor === '0' && (
                    <strong>Worked with zero monthly labor pay</strong>
                  )}
                  <small>
                    {m.minutes
                      ? money(m.pool) + ' × ' + a.minutes + ' / ' + m.minutes + ' min'
                      : 'No monthly minutes'}{' '}
                    · {money(a.hourly)}/hour
                  </small>
                  {a.role === 'OWNER' && (
                    <p>
                      Ownership {money(a.ownership)} · Combined {money(a.combined)}
                    </p>
                  )}
                </article>
              )
            })}
          </div>
        </details>
      ))}
    </section>
  )
}
export function Protection({ r }: { r: Annual }) {
  return (
    <section className="panel sim-block">
      <h3>Protection calculation</h3>
      <Amounts
        values={{
          'Opening protection': money(String(BigInt(r.prior) + BigInt(r.release))),
          'Explicit release': money(r.release),
          'Still protected': money(r.prior),
          'Available after commitments': money(r.base),
          'Total desired balance': money(r.target),
          'Additional amount needed': money(r.needed),
          'Additional protection funded': money(r.extra),
          'Protection shortfall': money(r.protectionGap),
          'Closing protected reserve': money(r.protectedClosing),
          'Eligible annual surplus': money(r.eligible),
          'Distributed by time': money(r.surplus),
          'Undistributed surplus': money(r.pending),
        }}
      />
      <small>
        Average · {money(r.average)} from {money(r.monthly)} across all 12 months, January through
        December. Zero-distribution months ·{' '}
        {r.zeroMonths.map((i) => months[i - 1]).join(', ') || 'None'}. Enter explicit zeros for inactive
        months. No partial years or annualization.
      </small>
    </section>
  )
}
export function Reconciliation({ r, s }: { r: Annual; s: Year }) {
  return (
    <>
      <section className="panel sim-block">
        <h2>Annual flow · {s.year}</h2>
        <p>
          {r.version} · Simulated USD. Each positive month stands alone. Losses remain visible without
          offsetting another month’s allocation.
        </p>
        <div className="fin-flow">
          {[
            ['Gross revenue', r.revenue],
            ['Less operating expenses', r.expenses],
            ['Net result', r.profit],
            ['Plus losses shown apart', r.loss],
            ['Positive monthly profits', r.distributable],
          ].map(([k, v]) => (
            <div key={k}>
              {k}
              <b>{money(v)}</b>
            </div>
          ))}
        </div>
        <div className="fin-two">
          <div>
            <h3>Positive profits</h3>
            <Amounts
              values={{
                Ownership: money(r.owner),
                'Monthly worker pool': money(r.pool),
                'Monthly labor paid': money(r.monthly),
                'Monthly labor undistributed': money(r.undistributed),
                'Growth contributions': money(r.reserve),
                'Operating cash · reference only': s.cash ? money(String(cents(s.cash))) : 'Unspecified',
              }}
            />
          </div>
          <div>
            <h3>Reserve movements</h3>
            <Amounts
              values={{
                'Opening available': money(r.opening),
                'Protection released': money(r.release),
                'Growth contributions': money(r.reserve),
                'Adjustments in': money(r.added),
                'Growth spending': money(r.growth),
                'Emergency spending': money(r.emergency),
                'Commitments paid': money(r.settled),
                'Adjustments out': money(r.removed),
                'Remaining resources': money(r.remaining),
                'Outstanding commitments': money(r.due),
                'Funded commitments held': money(r.held),
                'Available before retention': money(r.base),
              }}
            />
          </div>
        </div>
        <div className="fin-flow">
          {[
            ['Uncommitted', r.base],
            ['Less new protection', r.extra],
            ['Eligible surplus', r.eligible],
            ['Distributed', r.surplus],
            ['Pending', r.pending],
          ].map(([k, v]) => (
            <div key={k}>
              {k}
              <b>{money(v)}</b>
            </div>
          ))}
        </div>
        <Amounts
          values={{
            'Closing nonprotected reserve': money(r.closing),
            'Closing available after holds': money(r.freeClosing),
            'Closing protection': money(r.protectedClosing),
            'Surplus from current contributions': money(r.fromProfit),
            'Surplus from opening, released or adjusted funds': money(r.priorSurplus),
            'Labor including surplus': money(r.labor),
            'Total compensation': money(r.combined),
          }}
        />
        <h3>Effective shares</h3>
        <p>
          Denominator · {money(r.distributable)} of positive monthly profits. Shares are omitted if the
          annual operating result is zero or negative. Only current-year profit is counted. At each use,
          existing funds and adjustments are attributed first.
        </p>
        <Amounts
          values={{
            Ownership: percent(r.effective.ownership),
            'Labor including current-funded surplus': percent(r.effective.labor),
            'Growth reinvestment': percent(r.effective.reinvestment),
            'Retained reserves including holds': percent(r.effective.retained),
            'Emergency, commitments and adjustments out': percent(r.effective.other),
            'Undistributed monthly pool': percent(r.effective.undistributed),
          }}
        />
        <small>
          Surplus draws on the reserve. It is never added to profit again. Neither ownership nor growth
          is deducted a second time.
        </small>
      </section>
      <Protection r={r} />
      <details className="panel sim-block fin-details">
        <summary>Inspect each month</summary>
        <div className="fin-grid">
          {months.map((m, j) => (
            <PeriodResult r={r} index={j} key={m} />
          ))}
        </div>
      </details>
      <Statements r={r} />
    </>
  )
}
export type Choice = { id: string; s: Year; r: Annual; caption: string }
function stable(value: unknown) {
  return JSON.stringify(value, (_, v) =>
    v && typeof v === 'object' && !Array.isArray(v)
      ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => a.localeCompare(b)))
      : v,
  )
}
function differs(s: Year, b: Year) {
  const changes = new Set<string>()
  for (const key of [
    'year',
    'opening',
    'protected',
    'release',
    'releaseReason',
    'cash',
    'notes',
    'people',
    'retention',
  ] as const)
    if (stable(s[key]) !== stable(b[key]))
      changes.add(
        (
          {
            opening: 'opening growth',
            protected: 'opening protection',
            people: 'participants',
          } as Record<string, string>
        )[key] ?? key,
      )
  for (const k of [
    'rate',
    'sales',
    'costs',
    'time',
    'reason',
    ...Object.keys(reserveFields),
  ] as (keyof Year['months'][number])[]) {
    const changed = s.months.flatMap((m, j) =>
      stable(m[k]) !== stable(b.months[j][k]) ? [months[j].slice(0, 3)] : [],
    )
    if (changed.length)
      changes.add(
        (
          {
            rate: 'allocation',
            time: 'accepted time',
            sales: 'revenue',
            costs: 'expenses',
            ...reserveFields,
          } as Record<string, string>
        )[k] +
          ' · ' +
          (changed.length === 12 ? 'all months' : changed.join(', ')),
      )
  }
  return [...changes].join(' / ') || 'Same financial assumptions'
}
function annualMetrics(r: Annual) {
  const owner = r.statements.find((p) => p.role === 'OWNER')!
  return {
    Revenue: r.revenue,
    Expenses: r.expenses,
    'Net operating result': r.profit,
    'Positive monthly profits': r.distributable,
    'Monthly labor total': r.monthly,
    'Annual surplus': r.surplus,
    'Combined labor': r.labor,
    'Ownership only': r.owner,
    'Owner combined': owner.combined,
    'Growth contributions': r.reserve,
    'Growth spending': r.growth,
    'Emergency spending': r.emergency,
    'Closing reserves before protection': r.remaining,
    'Closing nonprotected': r.closing,
    'Protected closing': r.protectedClosing,
    'Unfunded total': r.shortfall,
    'Labor per hour': r.hourly,
    'With surplus per hour': r.withSurplus,
    ...Object.fromEntries(r.months.map((m, j) => [months[j] + ' labor', m.distributed])),
    ...Object.fromEntries(
      r.statements.flatMap((p) => [
        [p.name + ' · ' + p.id + ' labor', p.labor],
        [p.name + ' · ' + p.id + ' surplus', p.surplus],
      ]),
    ),
  }
}
export function AnnualComparison({
  rows,
  copy,
}: {
  rows: Choice[]
  copy: (s: Year, id: string) => void
}) {
  const [selected, set] = useState([rows[0].id, rows[1].id, rows[2].id])
  const picks = selected.map((id) => rows.find((r) => r.id === id) ?? rows[0])
  return (
    <div className="sim-stack">
      <div className="panel sim-block">
        <h2>Compare annual scenarios</h2>
        <p>
          Use a copy of any column and edit just the assumption you want to test. All other inputs are
          retained.
        </p>
        <div className="fin-grid">
          {picks.map((v, j) => (
            <div className="sim-stack" key={j}>
              <label className="fin-field">
                Year {j + 1}
                <select
                  value={v.id}
                  onChange={(e) => set(selected.map((id, k) => (k === j ? e.target.value : id)))}
                >
                  {rows.map((x) => (
                    <option key={x.id} value={x.id}>
                      {x.s.name} · {x.caption}
                    </option>
                  ))}
                </select>
              </label>
              <button className="secondary" onClick={() => copy(v.s, v.id)}>
                Copy inputs
              </button>
            </div>
          ))}
        </div>
      </div>
      <Differences
        columns={picks.map((v, j) => ({
          label: v.s.name,
          caption:
            v.caption +
            ' · ' +
            v.s.retention.method +
            ' · ' +
            (j ? differs(v.s, picks[0].s) : 'Reference') +
            ' · ' +
            [...new Set(v.s.months.map((m) => rateLabel(m.rate)))].join(', '),
          values: annualMetrics(v.r),
        }))}
      />
    </div>
  )
}
