import { Link } from 'react-router-dom'
import { ArrowDownLeft, ArrowUpRight, Landmark, ChartNoAxesCombined, ChevronRight } from 'lucide-react'
import { rateLabel, sum } from '../../../../packages/shared/allocation'
import {
  amount,
  delta,
  indexBook,
  money,
  net,
  type Book,
  type Entry,
} from '../../../../packages/shared/ledger'
import type { Statement } from '../../../../packages/shared/statement'

export type Inspect = (title: string, rows: Entry[]) => void
type Line = [string, bigint, Entry[]]
export function Bars({ lines, inspect }: { lines: Line[]; inspect: Inspect }) {
  const abs = (n: bigint) => (n < 0n ? -n : n)
  const max = lines.reduce((m, [, n]) => (abs(n) > m ? abs(n) : m), 1n)
  return (
    <div className="fin-bars">
      {lines.map(([label, v, rows]) => (
        <button key={label} onClick={() => inspect(label, rows)}>
          <span className="fin-between">
            {label}
            <strong>{money(v)}</strong>
          </span>
          <svg
            viewBox="0 0 1000 8"
            width="100%"
            height="8"
            preserveAspectRatio="none"
            aria-hidden="true"
          >
            <rect width="1000" height="8" fill="var(--soft)" />
            <rect
              width={Number((1000n * abs(v)) / max)}
              height="8"
              fill={v < 0n ? 'var(--danger)' : 'currentColor'}
            />
          </svg>
        </button>
      ))}
    </div>
  )
}
export function Overview({ s, inspect }: { s: Statement; inspect: Inspect }) {
  const a = s.allocation,
    op = s.op
  const operating = (e: Entry) => s.operating.some((k) => delta(e, k))
  const flow = (e: Entry) => sum(s.operating.map((k) => delta(e, k)))
  const cash = s.rows.filter(operating),
    profit = s.posted.filter((e) => delta(e, 'Revenue') || delta(e, 'Expenses'))
  const revenue = s.posted.filter((e) => delta(e, 'Revenue')),
    expenses = s.posted.filter((e) => delta(e, 'Expenses'))
  const cards = [
    ['Revenue', s.sales, revenue, ArrowDownLeft],
    ['Operating costs', s.expenses, expenses, ArrowUpRight],
    ['Profit or loss', s.profit, profit, ChartNoAxesCombined],
    ['Operating cash', op.closing, cash, Landmark],
  ] as const
  return (
    <>
      <div className="fin-cards">
        {cards.map(([label, value, items, Icon]) => (
          <button className="panel" key={label} onClick={() => inspect(label, items)}>
            <span className="fin-between">
              {label}
              <Icon size={18} />
            </span>
            <strong className={value < 0n ? 'fin-negative' : ''}>{money(value)}</strong>
          </button>
        ))}
      </div>
      <div className="fin-grid">
        <section className="panel">
          <h3>Operating result</h3>
          <Bars
            inspect={inspect}
            lines={[
              ['Received revenue', s.sales, revenue],
              ['Recognized costs', s.expenses, expenses],
              ['Profit or loss', s.profit, profit],
            ]}
          />
          <details>
            <summary>Costs by category</summary>
            {s.distribution.size ? (
              <Bars
                inspect={inspect}
                lines={Array.from(s.distribution, ([key, v]) => [
                  key,
                  v,
                  expenses.filter((e) => e.category === key),
                ])}
              />
            ) : (
              <p>No operating costs recorded.</p>
            )}
          </details>
        </section>
        <section className="panel">
          <h3>Cash flow</h3>
          <Bars
            inspect={inspect}
            lines={[
              ['Opening cash', op.opening, s.prior.filter(operating)],
              ['Cash in', op.inflow, s.posted.filter((e) => flow(e) > 0n)],
              ['Cash out', op.outflow, s.posted.filter((e) => flow(e) < 0n)],
              ['Uncommitted cash', s.available, cash],
            ]}
          />
        </section>
        <section className="panel">
          <h3>Reserves & obligations</h3>
          <Bars
            inspect={inspect}
            lines={[
              [
                'Growth excluding protection',
                s.reserve,
                s.rows.filter((e) => s.growth.some((k) => delta(e, k))),
              ],
              ['Protected', s.protectedBalance, s.rows.filter((e) => delta(e, 'Protected'))],
              ['Open commitments', s.reserved + s.committed, s.plans],
              ['Reimbursements due', s.outstanding, s.obligations],
              [
                'Owner funding this period',
                s.funding,
                s.posted.filter(
                  (e) =>
                    delta(e, 'Capital') ||
                    delta(e, 'Owner debt') ||
                    e.kind === 'Owner expense' ||
                    e.kind === 'Owner growth',
                ),
              ],
            ]}
          />
          <button className="fin-link" onClick={() => inspect('Pending requests', s.pending)}>
            {s.pendingTotal} pending expense {s.pendingTotal === 1 ? 'request' : 'requests'}{' '}
            <ChevronRight size={15} />
          </button>
        </section>
        <section className="panel fin-preview">
          <h3>Preliminary allocation</h3>
          <p>
            <strong>Potential distribution funding gap · {money(s.distributionGap)}</strong>
          </p>
          <p>
            {money(s.spendable)} operating cash after commitments, reimbursements and provision for all
            outstanding debt ({money(s.debt)}). Marked growth funding credited once · {money(s.funded)}.
            Reserves excluded. Informational only.
          </p>
          <p>
            {a.setting ? 'Preview reference #' + a.setting.sequence : 'Original reference'} · {a.engine}
          </p>
          <p>Owner / growth / workers · {rateLabel(a.rate)}</p>
          <Bars
            inspect={inspect}
            lines={[
              ['Positive profit', a.distributable, profit],
              ['Owner', a.owner, profit],
              ['Growth', a.reserve, profit],
              ['Collective workers', a.workers, profit],
            ]}
          />
          <details>
            <summary>How the preview works</summary>
            <p>
              Revenue less recognized costs. Only positive profit is split. The selected period uses the
              latest illustrative reference at its end. No individual amounts, transfers or closing
              entries. Unresolved items can change this result.
            </p>
            <Link className="fin-link" to="/financial-models">
              Published simulations
            </Link>
          </details>
        </section>
      </div>
    </>
  )
}
export function Checks({ s, inspect }: { s: Statement; inspect: Inspect }) {
  return (
    <section className="panel">
      <h3>
        {s.failures.length
          ? 'Blocking differences'
          : s.warnings.length
            ? 'Review still open'
            : 'Accounts balance'}
      </h3>
      {s.failures.map((x) => (
        <p className="fin-negative" key={x}>
          {x}
        </p>
      ))}
      {s.pendingTotal > s.pending.length && (
        <p>
          Some requests are private until approved. Only your own and authorized records are available
          below.
        </p>
      )}
      <p>{s.warnings.join(' · ') || 'No outstanding warnings in this view.'}</p>
      <div className="fin-actions">
        {(
          [
            ['Possible duplicates', s.duplicates],
            ['Missing evidence', s.missing],
            ['Pending approvals', s.pending],
            ['Open commitments', s.plans],
            ['Reimbursements', s.obligations],
          ] as [string, Entry[]][]
        ).map(([title, rows]) => (
          <button className="fin-link" key={title} onClick={() => inspect(title, rows)}>
            {title} ({rows.length})
          </button>
        ))}
      </div>
      <p>
        Opening + receipts − settled use + net transfers + adjustments = closing. Noncash accounts use
        debit-positive signs. Internal transfers cancel across cash accounts.
      </p>
      {[{ name: 'Consolidated cash', ...s.consolidated }, ...s.reconciliation].map((a) => (
        <details key={a.name}>
          <summary>
            {a.name} · {money(a.closing)}
          </summary>
          <p>
            {money(a.opening)} + {money(a.received)} − {money(a.spent)} + ({money(a.transfers)}) + (
            {money(a.adjusted)}) = {money(a.closing)} · Difference {money(a.difference)}
          </p>
          <button
            className="fin-link"
            onClick={() =>
              inspect(
                a.name,
                s.rows.filter((e) =>
                  a.name === 'Consolidated cash'
                    ? s.cash.some((key) => delta(e, key))
                    : !!delta(e, a.name),
                ),
              )
            }
          >
            Account history
          </button>
        </details>
      ))}
    </section>
  )
}
export function Proposals({ book, s, inspect }: { book: Book; s: Statement; inspect: Inspect }) {
  const { status } = indexBook(s.rows)
  return (
    <section className="panel">
      <h3>Approved proposals</h3>
      <p>
        Explicitly linked activity through the end date. Attribution is reported by management. A link
        alone cannot establish causation.
      </p>
      {book.proposals.map((p) => {
        const entries = s.rows.filter((e) => e.proposalId === p.id)
        const costs = sum(
          ['Expenses', 'Equipment', 'Growth spending', 'Emergency spending'].map((key) =>
            net(entries, key),
          ),
        )
        const sales = -net(
          s.period.filter((e) => e.proposalId === p.id),
          'Revenue',
        )
        const due = sum(s.plans.filter((e) => e.proposalId === p.id).map((e) => status(e).remaining))
        return (
          <details key={p.id}>
            <summary>
              {p.title} · revision {p.number}
            </summary>
            <p>
              Initial estimate {p.initial ? money(amount(p.initial)) : 'unspecified'} · Linked costs to
              date {money(costs)} {p.initial && ' · Difference ' + money(costs - amount(p.initial))}
            </p>
            <p>
              Additional monthly estimate {p.revenue ? money(amount(p.revenue)) : 'unspecified'} ·
              Attributed revenue for selected dates {money(sales)}{' '}
              {p.revenue && ' · Difference from one month ' + money(sales - amount(p.revenue))}
            </p>
            <p>
              Open commitments {money(due)} · Reported outcome {p.outcome || 'pending'}
            </p>
            <button className="fin-link" onClick={() => inspect(p.title, entries)}>
              View linked records
            </button>
          </details>
        )
      })}
    </section>
  )
}
