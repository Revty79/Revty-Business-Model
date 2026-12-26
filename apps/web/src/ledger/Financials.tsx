import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Temporal } from '@js-temporal/polyfill'
import { RefreshCw, Plus, Wallet, ArrowLeft } from 'lucide-react'
import type { Viewer } from '../../../../packages/shared'
import { actions, allowedRole, fieldLabel } from '../../../../packages/shared/ledger-fields'
import {
  amount,
  catalog,
  claimKinds,
  delta,
  fundingKinds,
  indexBook,
  money,
  net,
  operations,
  reserves,
  revenueKinds,
  type Book,
  type Entry,
  type Kind,
  type Command,
} from '../../../../packages/shared/ledger'
import { statement } from '../../../../packages/shared/statement'
import { api, message } from '../api'
import { Editor, type Edit } from './Editor'
import { Overview, Checks, Proposals, type Inspect } from './Summary'
import './ledger.css'
const sections: Record<string, Kind[]> = {
  'Financial overview': [],
  Revenue: ['Receipt', 'Expected', 'Invoiced', 'Recurring revenue'],
  Expenses: ['Claim', 'Draft', 'Expense', 'Recurring expense', 'Asset purchase'],
  'Operating cash': ['Opening', 'Transfer', 'Borrow'],
  'Growth & emergency reserves': ['Growth', 'Emergency', 'Transfer', 'Plan', 'Opening'],
  'Protected reserves': ['Protect', 'Release', 'Target'],
  'Financial commitments': ['Plan'],
  'Owner contributions': [
    'Startup capital',
    'Investment',
    'Owner loan',
    'Owner expense',
    'Owner growth',
  ],
  Reimbursements: ['Claim'],
  'Business travel': ['Trip'],
  'Transaction history': [],
  'Financial review': [],
  'Supporting documents': [],
  'Proposal comparisons': [],
  'Financial settings': ['Account', 'Category', 'Mileage', 'Preview', 'Target'],
}
const periods = [
  'Today',
  'Current week',
  'Current month',
  'Previous month',
  'Current year',
  'Previous year',
  'Custom range',
]
function range(today: string, period: string) {
  const t = Temporal.PlainDate.from(today)
  let a = t,
    b = t
  if (period === 'Current week') a = t.subtract({ days: t.dayOfWeek - 1 })
  if (period.includes('month')) {
    a = t.with({ day: 1 })
    if (period === 'Previous month') {
      b = a.subtract({ days: 1 })
      a = a.subtract({ months: 1 })
    }
  }
  if (period.includes('year')) {
    a = t.with({ month: 1, day: 1 })
    if (period === 'Previous year') {
      b = a.subtract({ days: 1 })
      a = a.subtract({ years: 1 })
    }
  }
  return [a.toString(), b.toString()]
}
export default function Financials({ viewer }: { viewer: Viewer }) {
  const [book, load] = useState<Book>(),
    [section, choose] = useState('Financial overview'),
    [period, periodSet] = useState('Current month')
  const [from, start] = useState(''),
    [to, end] = useState(''),
    [edit, open] = useState<Edit | undefined>(() => {
      const kind = new URLSearchParams(location.search).get('purchase') as Kind
      return ['Expense', 'Plan', 'Asset purchase'].includes(kind) && allowedRole(kind, viewer.role)
        ? { kind, requestKey: new URLSearchParams(location.search).get('intent') || undefined }
        : undefined
    }),
    [error, fail] = useState(''),
    [saved, receipt] = useState(''),
    [filter, search] = useState('')
  const [selection, select] = useState<{ title: string; ids: string[] }>()
  const refresh = async () => {
    try {
      const b = await api<Book>('ledger')
      load(b)
      fail('')
      return b
    } catch (e) {
      fail(message(e))
    }
  }
  useEffect(() => {
    void refresh()
  }, [])
  if (!book)
    return (
      <div className="page">
        <h1>Financials</h1>
        {error ? <p role="alert">{error}</p> : <p>Reading the ledger…</p>}
      </div>
    )
  const dates = range(book.today, period),
    custom = period === 'Custom range',
    a = custom ? from : dates[0],
    b = custom ? to : dates[1]
  const valid = a && b && a <= b && b <= book.today
  const countAtEnd = (changes?: Record<string, number>) =>
    Object.entries(changes ?? {}).reduce((n, [day, count]) => (day <= b ? n + count : n), 0)
  const s = statement(book.rows, a, b, countAtEnd(book.concernChanges), countAtEnd(book.pendingChanges))
  const { accounts, revenue, expense } = catalog(book.rows),
    { status, byId, children } = indexBook(book.rows)
  const member = (id: string) => book.people.find((p) => p.id === id)?.name ?? 'Past partner'
  const overview = section === 'Financial overview',
    review = section === 'Financial review',
    settings = section === 'Financial settings'
  const inspect: Inspect = (title, list) => {
    select({ title, ids: list.map((e) => e.id) })
    search('')
    window.scrollTo(0, 0)
  }
  function change(name: string) {
    choose(name)
    select(undefined)
    search('')
    receipt('')
    window.scrollTo(0, 0)
  }
  function openRecord(e: Entry) {
    inspect('Record #' + e.sequence, [e])
  }
  const matches = (e: Entry) => {
    if (selection) return selection.ids.includes(e.id)
    switch (section) {
      case 'Revenue':
        return revenueKinds.includes(e.kind) || !!delta(e, 'Revenue')
      case 'Expenses':
        return (
          claimKinds.includes(e.kind) ||
          ['Recurring expense', 'Asset purchase'].includes(e.kind) ||
          !!delta(e, 'Expenses')
        )
      case 'Operating cash':
        return s.operating.some((k) => delta(e, k)) || e.kind === 'Borrow'
      case 'Growth & emergency reserves':
        return (
          reserves.includes(e.kind) ||
          s.growth.some((k) => delta(e, k)) ||
          e.kind === 'Owner growth' ||
          (e.kind === 'Plan' && s.growth.includes(e.detail.account!))
        )
      case 'Protected reserves':
        return !!delta(e, 'Protected') || e.kind === 'Target'
      case 'Financial commitments':
        return ['Plan', 'Settle', 'Authorize', 'Cancel'].includes(e.kind)
      case 'Owner contributions':
        return (
          fundingKinds.includes(e.kind) ||
          ['Repay', 'Convert'].includes(e.kind) ||
          [e.detail.beneficiary, byId.get(e.sourceId!)?.detail.beneficiary].some((id) =>
            book.people.some((p) => p.role === 'OWNER' && p.id === id),
          ) ||
          !!delta(e, 'Capital') ||
          !!delta(e, 'Owner debt')
        )
      case 'Reimbursements':
        return !!delta(e, 'Reimbursements') || e.detail.funding === 'Personal'
      case 'Business travel':
        return e.kind === 'Trip'
      case 'Financial review':
        return (
          ['Question', 'Resolve', 'Respond', 'Reverse', 'Increase cash', 'Decrease cash'].includes(
            e.kind,
          ) || s.pending.includes(e)
        )
      case 'Supporting documents':
        return (
          e.file ||
          e.restricted ||
          e.detail.evidence ||
          ['Redaction', 'Withdraw', 'Evidence'].includes(e.kind)
        )
      case 'Financial settings':
        return sections[section].includes(e.kind)
      case 'Proposal comparisons':
        return !!e.proposalId
      case 'Financial overview':
        return e.debit
      default:
        return true
    }
  }
  const list = (
    selection ? book.rows : overview || section === 'Transaction history' ? s.period : s.rows
  )
    .filter(matches)
    .filter((e) =>
      [e.kind, e.description, e.category, '#' + e.sequence, e.day, member(e.actorId), status(e).state]
        .join(' ')
        .toLowerCase()
        .includes(filter.toLowerCase()),
    )
    .reverse()
  const commands = (overview ? (['Receipt', 'Claim', 'Expense'] as Kind[]) : sections[section]).filter(
    (k) => allowedRole(k, viewer.role),
  )
  const owner = viewer.role === 'OWNER'
  const render = (e: Entry) => {
    const { state, remaining, paid, due } = status(e)
    const related = children(e),
      prior = byId.get(e.sourceId!),
      showBalance =
        ['Plan', 'Expected', 'Invoiced'].includes(e.kind) ||
        ['Owner debt', 'Borrowing', 'Reimbursements'].includes(e.credit!) ||
        paid > 0n
    const overdue =
      due &&
      due < book.today &&
      (remaining > 0n || e.kind.startsWith('Recurring')) &&
      !['Received', 'Settled', 'Cancelled'].includes(state)
    const buttons = actions(book, e, viewer.id, viewer.role)
    if (owner && e.debit && e.kind !== 'Reverse') buttons.push('Increase cash', 'Decrease cash')
    const relatedPerson = e.detail.beneficiary
    const original = e.kind === 'Post claim' ? prior : e
    const proof =
      original?.restricted ||
      original?.file ||
      original?.detail.evidence ||
      (original && children(original).some((x) => x.kind === 'Evidence' || x.kind === 'Redaction'))
    return (
      <details key={e.id} open={selection?.ids.length === 1 || undefined}>
        <summary>
          <span className="fin-record">
            <span>
              <b>{e.description}</b>
              <small>
                #{e.sequence} · {e.day} · {e.kind} · {state}
                {overdue ? ' · Overdue' : ''}
              </small>
            </span>
            <strong>{e.cents !== '0' && money(e.cents)}</strong>
          </span>
        </summary>
        <div className="fin-details">
          <p>
            {e.category} · Recorded by {member(e.actorId)}
            {relatedPerson && ' for ' + member(relatedPerson)} · {new Date(e.at).toLocaleString()}
          </p>
          {e.debit && (
            <p>
              Journal · Credit {e.credit} → Debit {e.debit} · Both sides {money(e.cents)}
            </p>
          )}
          {showBalance &&
            e.kind !== 'Reverse' &&
            !e.kind.startsWith('Recurring') &&
            !['Cancelled', 'Reversed'].includes(state) && (
              <p>
                Applied {money(paid)} · Remaining {money(remaining)}
              </p>
            )}
          {due && (
            <p>
              Due {due}
              {e.detail.reminder !== 'Off' &&
              e.detail.reminder &&
              due <=
                Temporal.PlainDate.from(book.today)
                  .add({ days: e.detail.reminder === 'One week before' ? 7 : 0 })
                  .toString()
                ? ' · Reminder due'
                : ''}
            </p>
          )}
          {e.debit && (
            <small>
              Posted under {e.kind === 'Post claim' ? 'expense approval' : 'direct recording authority'}
            </small>
          )}
          {e.kind === 'Trip' && (
            <p>
              {e.detail.mileageRate
                ? 'Illustration only · ' +
                  money((amount(e.detail.distance) * BigInt(e.detail.mileageRate) + 50n) / 100n)
                : 'No mileage rate selected.'}{' '}
              No payment or working time is created.
            </p>
          )}
          {e.kind === 'Reverse' && owner && (
            <p>
              To correct a classification, record the replacement here. It will reference this reversal.
            </p>
          )}
          {e.detail.prior && (
            <p>
              Protection {money(e.detail.prior)} → {money(e.detail.revised!)}
            </p>
          )}
          {e.proposalId && (
            <p>Proposal · {book.proposals.find((p) => p.id === e.proposalId)?.title ?? e.proposalId}</p>
          )}
          <dl>
            {Object.entries(e.detail)
              .filter(
                ([key]) =>
                  ![
                    'amount',
                    'category',
                    'proposal',
                    'prior',
                    'revised',
                    'beneficiary',
                    'reviewer',
                    'mileageRate',
                    'rateOwner',
                    'rateGrowth',
                  ].includes(key),
              )
              .map(([key, v]) => (
                <div key={key}>
                  <dt>{fieldLabel(e.kind, key as keyof Command['fields'])}</dt>
                  <dd>{key === 'responsible' ? member(v) : v}</dd>
                </div>
              ))}
          </dl>
          <small>{e.id}</small>
          {e.kind === 'Post claim' && proof && (
            <p>Supporting evidence is linked to the original expense request below.</p>
          )}
          {e.restricted && (
            <p>
              Restricted evidence · Private receipt or reference. Management can share a reviewed
              redaction.
            </p>
          )}
          {e.file && (
            <a className="fin-link" href={'/api/ledger/files/' + e.file.id} download>
              Download {e.kind === 'Redaction' ? 'reviewed copy' : 'private evidence'} ({e.file.format})
            </a>
          )}
          {prior && (
            <button className="fin-link" onClick={() => openRecord(prior)}>
              Source #{prior.sequence} · {prior.description}
            </button>
          )}
          {related.map((r) => (
            <button key={r.id} className="fin-link" onClick={() => openRecord(r)}>
              #{r.sequence} · {r.kind} · {r.description}
              {r.detail.override ? ' · Sole review · ' + r.detail.override : ''}
            </button>
          ))}
          <div className="fin-actions">
            {e.debit && (
              <Link className="fin-link" to={'/inventory?finance=' + e.id}>
                Resource references
              </Link>
            )}
            {buttons.map((k) => (
              <button className="secondary" key={k} onClick={() => open({ kind: k, source: e })}>
                {operations[k]}
              </button>
            ))}
          </div>
        </div>
      </details>
    )
  }
  return (
    <div className="page fin">
      <div className="fin-between fin-title">
        <div>
          <h1>Financials</h1>
          <p>Recorded activity · No money moves</p>
        </div>
        <button className="secondary" onClick={() => void refresh()} aria-label="Refresh financials">
          <RefreshCw size={17} />
        </button>
      </div>
      <div className="fin-controls">
        <label className="field">
          Workspace
          <select value={section} onChange={(e) => change(e.target.value)}>
            {Object.keys(sections).map((n) => (
              <option key={n}>{n}</option>
            ))}
          </select>
        </label>
        <label className="field">
          Period
          <select
            value={period}
            onChange={(e) => {
              start(a)
              end(b)
              periodSet(e.target.value)
              select(undefined)
            }}
          >
            {periods.map((p) => (
              <option key={p}>{p}</option>
            ))}
          </select>
        </label>
        {custom ? (
          <>
            <label className="field">
              From
              <input type="date" max={book.today} value={from} onChange={(e) => start(e.target.value)} />
            </label>
            <label className="field">
              Through
              <input type="date" max={book.today} value={to} onChange={(e) => end(e.target.value)} />
            </label>
          </>
        ) : (
          <small>
            {a} – {b}
          </small>
        )}
      </div>
      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}
      {saved && (
        <p className="fin-hint" role="status">
          {saved}
        </p>
      )}
      {!valid ? (
        <p role="alert">Enter a valid range through today.</p>
      ) : selection ? (
        <div>
          <button className="fin-link" onClick={() => change(section)}>
            <ArrowLeft size={16} /> Back to {section}
          </button>
          <h2>{selection.title}</h2>
          {selection.title === 'Pending requests' && s.pendingTotal > s.pending.length && (
            <p>
              Private requests are included in the team count. Their details are limited to the submitter
              and management.
            </p>
          )}
        </div>
      ) : (
        <>
          <div className="fin-between">
            <h2>{section}</h2>
            <div className="fin-actions">
              {commands.map((k, i) => (
                <button
                  className={i ? 'secondary' : 'primary'}
                  key={k}
                  onClick={() => open({ kind: k })}
                >
                  <Plus size={16} />
                  {operations[k]}
                </button>
              ))}
            </div>
          </div>
          {overview && (
            <>
              {(s.warnings.length > 0 || s.failures.length > 0) && (
                <button className="fin-hint" onClick={() => change('Financial review')}>
                  <strong>Review open · </strong>
                  {[...s.failures, ...s.warnings].join(' · ')} →
                </button>
              )}
              <Overview s={s} inspect={inspect} />
            </>
          )}
          {(s.gap > 0n || s.reserveGap > 0n || s.protectionGap > 0n) && (
            <p className="fin-hint fin-negative">
              Unfunded operating requirements {money(s.gap)} · Reserve shortfall {money(s.reserveGap)} ·
              Protection gap {money(s.protectionGap)}
            </p>
          )}
          {section === 'Operating cash' && (
            <section className="panel">
              <h3>Liquidity</h3>
              <p>
                Operating cash {money(s.op.closing)} · Committed {money(s.committed)} · Reimbursements{' '}
                {money(s.outstanding)} · Available {money(s.available)}
              </p>
              <p>
                All cash including reserves {money(s.consolidated.closing)} · Outstanding external debt{' '}
                {money(-net(s.rows, 'Borrowing'))}
              </p>
            </section>
          )}
          {section === 'Financial commitments' && (
            <p>
              Open operating obligations {money(s.committed)} · Reserve commitments {money(s.reserved)}.
              Planned requests need authorization. Settle from the original request.
            </p>
          )}
          {section === 'Owner contributions' && (
            <p>
              Funding this period {money(s.funding)} · Remaining principal{' '}
              {money(-net(s.rows, 'Owner debt'))}. Use Submit expense for a personal reimbursement.
            </p>
          )}
          {section === 'Reimbursements' && (
            <p>
              Outstanding {money(s.outstanding)}. Open a posted claim to record a payment. Reimbursements
              settle debt without creating a second cost.
            </p>
          )}
          {['Growth & emergency reserves', 'Protected reserves'].includes(section) && (
            <section className="panel">
              <h3>Reserve resources · {money(s.reserve + s.protectedBalance)}</h3>
              <p>
                Protected {money(s.protectedBalance)} · Committed {money(s.reserved)} · Available growth{' '}
                {money(s.availableGrowth)} · Protection target {money(s.target)}
              </p>
              <p>
                Potential surplus ceiling {money(s.potential)} before eligibility review. Prior retained
                funds require review. No amount is approved for distribution.
              </p>
              <details>
                <summary>Retention options in Simulator</summary>
                <p>
                  Fixed balance, percentage, average monthly worker payments, months of coverage,
                  projected requirements or no additional retention. No permanent formula or compensation
                  guarantee applies.
                </p>
                {owner && (
                  <Link className="fin-link" to="/simulator">
                    Open Simulator
                  </Link>
                )}
              </details>
            </section>
          )}
          {settings && (
            <section className="panel">
              <h3>Accounts & categories</h3>
              <Link className="fin-link" to="/financial-models">
                Published financial models
              </Link>
              <p>
                Use only short account aliases. The owner maintains accounts and preview assumptions.
              </p>
              {Object.entries(accounts).map(([k, t]) => (
                <p key={k}>
                  {k} · {t}
                </p>
              ))}
              <details>
                <summary>Revenue and expense categories</summary>
                <p>{revenue.join(' · ')}</p>
                <p>{expense.join(' · ')}</p>
              </details>
            </section>
          )}
          {section === 'Supporting documents' && (
            <p>
              Open the source record to attach private evidence or publish a redacted copy. Earlier
              versions remain in history.
            </p>
          )}
          {section === 'Proposal comparisons' && <Proposals s={s} book={book} inspect={inspect} />}
          {review && <Checks s={s} inspect={inspect} />}
        </>
      )}
      {valid && (
        <section className="panel fin-list">
          <div className="fin-between">
            <h3>
              <Wallet size={17} />
              {selection
                ? 'Source records'
                : overview
                  ? 'Recent postings'
                  : review
                    ? 'Questions & corrections'
                    : 'Records'}
            </h3>
            <input
              type="search"
              aria-label="Find records"
              placeholder="Search records"
              value={filter}
              onChange={(e) => search(e.target.value)}
            />
          </div>
          <p>
            {list.length} records ·{' '}
            {selection
              ? 'Linked history'
              : overview || section === 'Transaction history'
                ? 'Selected period'
                : 'Register through ' + b}{' '}
            · Expand for details and actions
          </p>
          {list.slice(0, overview && !selection ? 5 : undefined).map(render)}
          {overview && !selection && (
            <button className="fin-link" onClick={() => change('Transaction history')}>
              Transaction history →
            </button>
          )}
        </section>
      )}
      {edit && (
        <Editor
          book={book}
          edit={edit}
          viewer={viewer}
          close={() => open(undefined)}
          done={(id) => {
            open(undefined)
            receipt('Record saved.')
            void refresh().then((next) => {
              const e = next?.rows.find((r) => r.id === id)
              if (e) openRecord(e)
            })
          }}
        />
      )}
    </div>
  )
}
