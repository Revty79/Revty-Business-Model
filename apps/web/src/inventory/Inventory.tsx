import { useState, useEffect } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import {
  ArrowLeft,
  Boxes,
  ChevronRight,
  PackageCheck,
  RefreshCw,
  ScanLine,
  ToolCase,
} from 'lucide-react'
import {
  type Inventory as Book,
  type Row,
  inventory,
  qty,
  parseUnits,
  resources,
  definitions,
  movements,
  permits,
  activeWork,
} from '../../../../packages/shared/resources'
import { money } from '../../../../packages/shared/ledger'
import { api, message } from '../api'
import { Form, label, when, type Edit } from './Form'
import './inventory.css'
const tabs: Record<string, string[]> = {
  Overview: [],
  Equipment: ['Equipment'],
  'Materials and Supplies': ['Material'],
  Products: ['Product'],
  Locations: ['Location'],
  'My Assigned Equipment': [],
  Reservations: ['Request reservation'],
  'Check In / Check Out': [
    'Offer transfer',
    'Offer assignment',
    'Checkout',
    'Use reservation',
    'Return',
    'Accept custody',
    'Request return',
  ],
  Maintenance: ['Schedule service', 'Record usage', 'Finish service'],
  'Inventory Movements': [
    ...movements,
    'Consume reserved',
    'Receive delivery',
    'Approve count',
    'Reverse movement',
    'Restrict stock',
    'Release stock',
    'Request reservation',
    'Release reservation',
  ],
  'Purchase Requests': ['Purchase request'],
  'Stock Counts': ['Count line'],
  'Issues and Discrepancies': ['Report issue', 'Review funding', 'Block task'],
  'Work Requirements': ['Requirement', 'Block task'],
  'Management Settings': definitions,
}
const choices = Object.keys(tabs)
const first = choices.slice(0, 5)
export default function Inventory() {
  const [b, set] = useState<Book>(),
    [error, fail] = useState(''),
    [saved, say] = useState(''),
    [edit, open] = useState<Edit>(),
    [term, search] = useState('')
  const [params, go] = useSearchParams()
  const [intent] = useState(() => crypto.randomUUID())
  const section = params.get('section') ?? 'Overview'
  const tab = Object.hasOwn(tabs, section) ? section : 'Overview'
  const context = ['task', 'shift', 'training', 'proposal', 'person', 'finance'].find((k) =>
    params.has(k),
  )
  const key = context ? params.get(context)! : ''
  async function refresh() {
    try {
      const book = await api<Book>('inventory')
      set(book)
      fail('')
      return book
    } catch (e) {
      fail(message(e))
    }
  }
  useEffect(() => {
    void refresh()
  }, [])
  if (!b)
    return (
      <div className="page">
        <h1>Inventory</h1>
        {error || 'Reading resource history…'}
      </div>
    )
  const v = inventory(b),
    admin = b.role !== 'PARTNER',
    owner = b.role === 'OWNER'
  const root = v.roots.find((e) => e.id === params.get('item'))
  const people = (id: string) => b.people.find((p) => p.id === id)?.name ?? 'Prior member'
  const external = [
    ...b.people,
    ...b.finance,
    ...b.tasks,
    ...b.shifts,
    ...b.training,
    ...b.templates,
    ...b.proposals,
    ...b.workCategories,
  ]
  const name = (id: string) => external.find((e) => e.id === id)?.name ?? v.name(id)
  const title = (e: Row) => e.data.code + ' · ' + v.name(e.id)
  const jump = (section: string) => {
    go({ section })
    search('')
    say('')
  }
  const view = (e: Row) => {
    go({ item: e.id, section: tab })
    search('')
    say('')
    window.scrollTo(0, 0)
  }
  const action = (kind: string, a?: Row, s?: Row, preset?: Record<string, string>) =>
    permits(kind, b.role) ? (
      <button
        key={kind}
        className="secondary"
        onClick={() => open({ kind, root: a, source: s, preset })}
      >
        {kind}
      </button>
    ) : null
  function detail(d: Row['data']) {
    return (
      <dl className="inv-details">
        {Object.entries(d)
          .filter(([k, value]) => value && !['previous', 'slot', 'window', 'block', 'item'].includes(k))
          .map(([k, value]) => (
            <div key={k}>
              <dt>{label(k)}</dt>
              <dd>
                {['start', 'end', 'due'].includes(k)
                  ? when(+value)
                  : ['netAtLink', 'netAtReview', 'allocated'].includes(k)
                    ? money(value)
                    : name(value)}
              </dd>
            </div>
          ))}
      </dl>
    )
  }
  const mine = (a: Row) => v.holder(a)?.data.person === b.me
  const holder = (x: Row) => {
    const h = v.holder(x)
    return h ? (
      <p>
        Held by {people(h.data.person)} · due {when(+h.data.due)}
        {!b.people.some((p) => p.active && p.id === h.data.person) &&
          ' · return outstanding after departure'}
      </p>
    ) : null
  }
  function summary(a: Row) {
    const d = v.info(a)
    if (a.kind === 'Equipment')
      return (
        <>
          <strong>{v.availability(a)}</strong> · {v.condition(a)} · {v.name(v.place(a))}
          {holder(a)}
          {v.dueService(a).length > 0 && <p>Service due · {v.dueService(a).join(', ')}</p>}
        </>
      )
    const z = v.stockAt(a)
    return (
      <>
        <strong>
          {qty(z.available)} {name(d.unit)} available
        </strong>{' '}
        · {qty(z.hand)} on hand · {qty(z.reserved)} reserved · {qty(z.restricted)} restricted ·{' '}
        {qty(z.incoming)} incoming
        {z.expired
          ? ' · Expired'
          : !z.hand
            ? ' · Out of stock'
            : d.threshold && z.available <= parseUnits(d.threshold)
              ? ' · Low stock'
              : ''}
      </>
    )
  }
  const shortages = v.requirements.filter((e) => e.data.use !== 'Optional' && v.needs(e).missing > 0n)
  const review = v.of('Review funding').filter((e) => !v.has(e, 'Reconcile funding'))
  const blocked = v.of('Block task').filter((e) => b.tasks.some((t) => t.blocks.includes(e.data.block)))
  const attention = v.roots.filter(
    (a) =>
      v.active(a) &&
      (a.kind === 'Equipment'
        ? v.dueService(a).length || v.unavailable(a) || v.availability(a) === 'Awaiting return'
        : v.stockAt(a).available <= parseUnits(v.info(a).threshold ?? '0') || v.stockAt(a).incoming),
  )
  const related = (e: Row) => {
    if (!context) return true
    if (e.data[context] === key || e.financeId === key || e.actorId === key) return true
    if (e.kind === 'Requirement') {
      if (context === 'task') return b.tasks.some((t) => t.id === key && v.applies(e, t))
      if (context === 'shift') return b.shifts.some((s) => s.id === key && v.appliesShift(e, s))
    }
    return false
  }
  const matching = (e: Row) =>
    [e.kind, e.purpose, e.resourceId ? v.name(e.resourceId) : '', v.name(e.id), ...Object.values(e.data)]
      .join(' ')
      .toLowerCase()
      .includes(term.toLowerCase())
  function row(e: Row) {
    const a = v.byId.get(e.resourceId ?? ''),
      d = e.data,
      steps = v.steps(e),
      last = steps.at(-1)
    const reservation = e.kind === 'Request reservation',
      request = e.kind === 'Purchase request',
      service = e.kind === 'Schedule service',
      count = e.kind === 'Count line',
      requirement = e.kind === 'Requirement'
    const live = reservation && v.pending(e),
      approved = reservation && v.approved(e)
    const status = request
      ? v.requestState(e)
      : reservation
        ? live
          ? approved
            ? 'Approved'
            : 'Pending'
          : v.has(e, 'Release reservation')
            ? 'Released'
            : v.has(e, 'Use reservation') || !v.remaining(e)
              ? 'Used'
              : 'Expired'
        : e.kind === 'Report issue'
          ? v.has(e, 'Resolve issue')
            ? 'Resolved'
            : 'Open'
          : last?.kind
    const task = b!.tasks.find((t) => t.id === d.task)
    const available = requirement
      ? v.needs(
          e,
          context === 'task' ? key : undefined,
          context === 'shift' ? key : (task?.shift ?? undefined),
        )
      : null
    const canIssue = a && a.kind === 'Equipment'
    const unfilled = request && ['Ordered', 'Partially received'].includes(status!)
    const openOffer =
      ['Offer assignment', 'Offer transfer'].includes(e.kind) &&
      !steps.length &&
      a &&
      d.previous === (v.holder(a)?.id ?? '')
    const pay = b!.finance.find((t) => t.id === e.financeId)
    return (
      <article className="inv-row" key={e.id}>
        <div className="inv-between">
          <strong>
            {e.kind} · #{e.sequence}
          </strong>
          {status && <span className="inv-badge">{status}</span>}
        </div>
        {a && !root && (
          <button className="inv-link" onClick={() => view(a)}>
            {title(a)} <ChevronRight size={14} />
          </button>
        )}
        {definitions.includes(e.kind) && (
          <h3>
            {v.name(e.id)}
            {!v.active(e) && ' · Archived'}
          </h3>
        )}
        {request && <h3>{d.name}</h3>}
        {d.concern && <h3>{d.concern}</h3>}
        <p>{e.purpose}</p>
        <small>
          {people(e.actorId)} · {when(e.at)}
          {e.sourceId && ' · ' + v.name(e.sourceId)}
        </small>
        {d.person && (
          <p>
            {people(d.person)} {d.duty && ' · ' + d.duty}
          </p>
        )}
        {d.start && (
          <p>
            {when(+d.start)} – {when(+d.end)}
          </p>
        )}
        {d.task && (
          <Link className="inv-link" to={'/tasks/item/' + d.task}>
            {name(d.task)}
          </Link>
        )}
        {d.shift && <p>Shift · {name(d.shift)}</p>}
        {d.training && (
          <Link className="inv-link" to="/training">
            {name(d.training)}
            {d.duty && ' · ' + d.duty}
          </Link>
        )}
        {d.place && <p>{v.name(d.place)}</p>}
        {e.units !== '0' && (
          <p>
            <strong>
              {qty(e.units)} {name(d.unit || a?.data.unit || 'Each')}
            </strong>{' '}
            {e.origin && v.name(e.origin)}
            {e.destination && ' → ' + v.name(e.destination)}
            {(unfilled || live) && ' · ' + qty(v.remaining(e)) + ' outstanding'}
          </p>
        )}
        {pay && (
          <p>
            {pay.name} · {pay.debit} · {money(pay.net)} net · {money(v.allocated(pay.id))} allocated
            {e.cents !== '0' && ' · this change ' + money(e.cents)}
          </p>
        )}
        {e.kind === 'Review funding' && !v.has(e, 'Reconcile funding') && (
          <p className="inv-alert">Funding review required</p>
        )}
        {live && a && v.unavailable(a) && <p className="inv-alert">Conflict · {v.unavailable(a)}</p>}
        {available && (
          <>
            <p>
              Available {qty(available.free)} · shortage {qty(available.missing)} · after deliveries{' '}
              {qty(available.afterDelivery)}
            </p>
            {b!.tasks
              .filter((t) => activeWork(t.state) && v.applies(e, t))
              .map((t) => (
                <p key={t.id}>
                  {t.name} · short {qty(v.needs(e, t.id, t.shift ?? undefined).missing)}
                </p>
              ))}
            {b!.shifts
              .filter((t) => t.state === 'Published' && v.appliesShift(e, t))
              .map((t) => (
                <p key={t.id}>
                  {t.name} · {when(t.start)} · short {qty(v.needs(e, undefined, t.id).missing)}
                </p>
              ))}
          </>
        )}
        {count && last?.data.variance && (
          <p>
            Recorded {last.data.recorded} · observed {last.data.quantity} · variance {last.data.variance}
          </p>
        )}
        {Object.keys(d).length > 0 && (
          <details>
            <summary>Record details</summary>
            {detail(d)}
          </details>
        )}
        {steps.length > 0 && !root && (
          <details>
            <summary>History ({steps.length})</summary>
            {steps.map((t) => (
              <div key={t.id}>
                <strong>
                  {t.kind} · {people(t.actorId)} · {when(t.at)}
                </strong>
                <p>{t.purpose}</p>
                {detail(t.data)}
              </div>
            ))}
          </details>
        )}
        <div className="inv-actions">
          {definitions.includes(e.kind) && v.active(e) && (
            <>
              {action('Rename', e)}
              {action('Archive', e)}
            </>
          )}
          {request && (
            <>
              {e.actorId === b!.me &&
                ['Draft', 'Needs clarification'].includes(status!) &&
                action('Submit request', a, e)}
              {['Submitted', 'Deferred'].includes(status!) && action('Review request', a, e)}
              {status === 'Approved' && action('Order', a, e)}
              {unfilled && action('Receive delivery', a, e)}
              {!['Received', 'Cancelled', 'Declined'].includes(status!) &&
                (admin || (e.actorId === b!.me && !unfilled)) &&
                action('Cancel request', a, e)}
            </>
          )}
          {live && !approved && action('Approve reservation', a, e)}
          {live && (admin || d.person === b!.me) && action('Release reservation', a, e)}
          {approved &&
            d.person === b!.me &&
            +d.start <= b!.now &&
            action(canIssue ? 'Use reservation' : 'Consume reserved', a, e)}
          {openOffer && d.person === b!.me && action('Accept custody', a, e)}
          {openOffer &&
            (admin || d.person === b!.me || e.actorId === b!.me) &&
            action('Withdraw offer', a, e)}
          {service &&
            !v.has(e, 'Cancel service', 'Finish service') &&
            (v.has(e, 'Start service') ? (
              action('Finish service', a, e)
            ) : (
              <>
                {action('Start service', a, e)}
                {action('Cancel service', a, e)}
              </>
            ))}
          {e.kind === 'Report issue' && status === 'Open' && (
            <>
              {action('Respond', a, e)}
              {action('Resolve issue', a, e)}
            </>
          )}
          {e.kind === 'Review funding' &&
            !v.has(e, 'Reconcile funding') &&
            action('Reconcile funding', a, e)}
          {e.kind === 'Allocate' && !v.has(e, 'Unlink') && action('Unlink', a, e)}
          {e.kind === 'Link training' && !v.has(e, 'Remove link') && action('Remove link', a, e)}
          {requirement && !v.has(e, 'End requirement') && (
            <>
              {d.use !== 'Optional' &&
                action('Block task', a, e, { task: context === 'task' ? key : d.task })}
              {action('End requirement', a, e)}
            </>
          )}
          {blocked.includes(e) && action('Resolve blockage', a, e)}
          {count && admin && !v.has(e, 'Approve count') && (
            <>
              {last?.kind !== 'Submit count' && action('Count reading', a, e)}
              {last?.kind === 'Count reading' && last.actorId === b!.me && action('Submit count', a, e)}
              {last?.kind === 'Submit count' && last.actorId !== b!.me && action('Approve count', a, e)}
              {last && action('Request recount', a, e)}
            </>
          )}
          {(e.origin || e.destination) &&
            e.kind !== 'Reverse movement' &&
            !v.has(e, 'Reverse movement') &&
            action('Reverse movement', a, e)}
        </div>
      </article>
    )
  }

  const browse = (items: Row[]) =>
    items.filter(matching).map((a) => (
      <button key={a.id} className="inv-item" onClick={() => view(a)}>
        <span>
          <b>{title(a)}</b>
          <span>{summary(a)}</span>
        </span>
        <ChevronRight size={18} />
      </button>
    ))
  function resource(a: Row) {
    const asset = a.kind === 'Equipment',
      d = v.info(a),
      events = v.history(a)
    const total = events
      .filter(
        (e) =>
          ['Allocate', 'Unlink'].includes(e.kind) &&
          (e.kind === 'Allocate' ? e : v.byId.get(e.sourceId!)!).data.purposeOfCost !== 'Maintenance',
      )
      .reduce((s, e) => s + BigInt(e.cents), 0n)
    return (
      <>
        <section className="panel inv-panel">
          <div className="inv-between">
            <span className="inv-badge">
              {v.name(d.category)} · {d.code}
            </span>
            <small>{d.ownership || d.batch}</small>
          </div>
          <h2>{d.name}</h2>
          <div>{summary(a)}</div>
          <p>
            {total
              ? 'Linked acquisition and delivery costs · ' + money(total)
              : 'No allocated purchase reference'}{' '}
            · {d.acquisition}
          </p>
          {v.issues(a).length > 0 && <p className="inv-alert">{v.issues(a).length} open concerns</p>}
          {events
            .filter((e) => e.kind === 'Link training' && !v.has(e, 'Remove link'))
            .map((e) => (
              <p key={e.id}>
                <Link className="inv-link" to="/training">
                  {name(e.data.training)}
                </Link>{' '}
                · {e.data.duty || 'Reference'} · {e.purpose}
              </p>
            ))}
          {!asset &&
            v.locations.map((l) => {
              const s = v.stockAt(a, l.id)
              return (
                <p key={l.id}>
                  {v.name(l.id)} · {qty(s.hand)} on hand · {qty(s.reserved)} reserved ·{' '}
                  {qty(s.restricted)} restricted · {qty(s.available)} free · {qty(s.incoming)} expected
                </p>
              )
            })}
          <details>
            <summary>Register and acquisition</summary>
            {detail(d)}
            <p>
              {a.purpose} · {people(a.actorId)} · {when(a.at)}
            </p>
          </details>
          {v.active(a) ? (
            <>
              <div className="inv-actions">
                {asset && v.availability(a) === 'Available' && action('Checkout', a)}
                {asset &&
                  v.holder(a) &&
                  (admin || mine(a)) &&
                  [
                    'Return',
                    'Offer transfer',
                    ...(mine(a) ? ['In use'] : []),
                    'Request return',
                    'Confirm loss',
                  ].map((k) => action(k, a))}
                {!asset && ['Consumption', 'Task usage'].map((k) => action(k, a))}
                {['Request reservation', 'Report issue', 'Purchase request'].map((k) => action(k, a))}
                {asset && (admin || mine(a)) && action('Record usage', a)}
              </div>
              {admin && (
                <details open>
                  <summary>{asset ? 'Care and custody' : 'Stock movements'}</summary>
                  <div className="inv-actions">
                    {(asset
                      ? [
                          'Offer assignment',
                          'Relocate',
                          'Inspect',
                          'Schedule service',
                          'Restrict asset',
                          'Return to service',
                          'Link training',
                        ]
                      : [
                          ...movements.filter((k) => !['Consumption', 'Task usage'].includes(k)),
                          'Restrict stock',
                          'Release stock',
                          'Convert unit',
                        ]
                    ).map((k) => action(k, a))}
                  </div>
                </details>
              )}
              {admin && (
                <div className="inv-actions">
                  {['Edit record', 'Requirement', 'Allocate', 'Retire'].map((k) => action(k, a))}
                </div>
              )}
            </>
          ) : (
            !events.some((e) => e.kind === 'Dispose') && action('Dispose', a)
          )}
        </section>
        <h2>Activity and actions</h2>
        {[...events].reverse().filter(matching).map(row)}
      </>
    )
  }
  const overview = tab === 'Overview' && !context
  const list = v.roots.filter((a) =>
    tab === 'My Assigned Equipment' ? mine(a) : tabs[tab].includes(a.kind),
  )
  const events = b.rows
    .filter((e) => (context ? related(e) : tabs[tab].includes(e.kind)))
    .filter(matching)
    .reverse()
  return (
    <div className="page inv">
      <div className="inv-between">
        <h1>Inventory</h1>
        <button className="secondary" onClick={() => void refresh()}>
          <RefreshCw size={16} /> Refresh
        </button>
      </div>
      {root ? (
        <button className="inv-link" onClick={() => jump(tab)}>
          <ArrowLeft size={16} /> Back to {tab}
        </button>
      ) : (
        <div className="inv-controls">
          <label className="inv-field">
            Inventory workspace
            <select value={tab} onChange={(e) => jump(e.target.value)}>
              {choices
                .filter((k) => admin || k !== 'Management Settings')
                .map((k) => (
                  <option key={k}>{k}</option>
                ))}
            </select>
          </label>
          <label className="inv-field">
            Search records
            <input
              type="search"
              value={term}
              onChange={(e) => search(e.target.value)}
              placeholder="Name, number or purpose"
            />
          </label>
        </div>
      )}
      {saved && <p role="status">{saved}</p>}
      {error && (
        <p role="alert" className="inv-alert">
          {error}
        </p>
      )}
      {root ? (
        resource(root)
      ) : (
        <>
          {context ? (
            <section className="panel inv-panel">
              <button className="inv-link" onClick={() => jump('Overview')}>
                <ArrowLeft size={16} /> All inventory
              </button>
              <h2>{name(key)}</h2>
              <p>Associated resources and activity</p>
              {['task', 'shift', 'proposal'].includes(context) &&
                action('Purchase request', undefined, undefined, { [context]: key })}
            </section>
          ) : (
            <h2>{tab}</h2>
          )}
          {overview && !term ? (
            <>
              <div className="inv-tiles">
                {[Boxes, PackageCheck, ScanLine, ToolCase].map((Icon, i) => {
                  const k = [choices[1], choices[2], choices[3], 'Reservations'][i]
                  return (
                    <button className="panel" key={k} onClick={() => jump(k)}>
                      <Icon size={20} />
                      <b>
                        {i === 3
                          ? v.of('Request reservation').filter(v.pending).length
                          : v.of(resources[i]).filter(v.active).length}
                      </b>
                      {k}
                    </button>
                  )
                })}
              </div>
              <div className="inv-actions">
                {['My Assigned Equipment', 'Purchase Requests', 'Work Requirements', 'Maintenance'].map(
                  (k) => (
                    <button className="secondary" key={k} onClick={() => jump(k)}>
                      {k}
                    </button>
                  ),
                )}
              </div>
              {!v.roots.length && (
                <section className="panel inv-panel">
                  <h2>Set up the register</h2>
                  <p>
                    Start with a location and category, then register equipment or stock. Management can
                    enter opening quantities after registration.
                  </p>
                  <div className="inv-actions">
                    {[...definitions, ...resources].map((k) => action(k))}
                    {action('Purchase request')}
                  </div>
                </section>
              )}
              <section className="panel inv-panel">
                <h2>Availability review</h2>
                <p>
                  Requirements short · {shortages.length} &nbsp; Open blockages · {blocked.length} &nbsp;
                  Funding reviews · {review.length}
                </p>
                {browse(attention)}
                {![...attention, ...shortages, ...review, ...blocked].length && (
                  <p>No current exceptions.</p>
                )}
              </section>
              {[...review, ...blocked, ...shortages].map(row)}
            </>
          ) : (
            <>
              {!context && (
                <div className="inv-actions">
                  {[...resources, ...definitions]
                    .filter((k) => tabs[tab].includes(k))
                    .map((k) => action(k))}
                  {tab === 'Stock Counts' && action('Begin count')}
                  {tab === 'Purchase Requests' && action('Purchase request')}
                </div>
              )}
              {overview && term ? (
                browse(v.roots)
              ) : !context && (first.slice(1, 4).includes(tab) || tab === 'My Assigned Equipment') ? (
                <>
                  {browse(list)}
                  {!list.filter(matching).length && <p>No matching resources.</p>}
                </>
              ) : (
                <>
                  {!context &&
                    [
                      'Reservations',
                      'Maintenance',
                      'Inventory Movements',
                      'Work Requirements',
                      'Issues and Discrepancies',
                      'Check In / Check Out',
                    ].includes(tab) && (
                      <details className="panel inv-panel" open={!events.length}>
                        <summary>Choose a resource to start</summary>
                        {browse(v.roots.filter(v.active))}
                      </details>
                    )}

                  {events.map(row)}
                  {!events.length && <p>No matching records.</p>}
                </>
              )}
            </>
          )}
        </>
      )}
      {admin && (
        <details className="panel inv-panel">
          <summary>Financials · record a purchase or commitment</summary>
          <p>
            Check transaction history first. Post once, then link the existing entry through Allocate. An
            inventory action never pays a supplier.
          </p>
          <div className="inv-actions">
            {['Plan', 'Expense', ...(owner ? ['Asset purchase'] : [])].map((k) => (
              <Link
                key={k}
                className="inv-link"
                to={'/financials?purchase=' + encodeURIComponent(k) + '&intent=' + intent}
              >
                {k}
              </Link>
            ))}
            <Link className="inv-link" to="/financials">
              Financials
            </Link>
          </div>
        </details>
      )}
      {edit && (
        <Form
          b={b}
          edit={edit}
          close={() => open(undefined)}
          done={async (id) => {
            open(undefined)
            search('')
            say('Record saved.')
            const next = await refresh()
            if (next?.rows.some((e) => e.id === id && resources.includes(e.kind)))
              go({ item: id, section: tab })
            else if (edit.kind === 'Purchase request') go({ section: 'Purchase Requests' })
            else if (definitions.includes(edit.kind)) go({ section: 'Management Settings' })
            window.scrollTo(0, 0)
          }}
        />
      )}
    </div>
  )
}
