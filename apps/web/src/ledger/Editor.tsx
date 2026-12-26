import { useEffect, useRef, useState, type FormEvent } from 'react'
import { X } from 'lucide-react'
import type { Viewer } from '../../../../packages/shared'
import {
  cashTypes,
  catalog,
  choices,
  claimKinds,
  decimal,
  indexBook,
  money,
  operations,
  revenueKinds,
  seriesKinds,
  type Book,
  type Command,
  type Entry,
  type Kind,
} from '../../../../packages/shared/ledger'
import { fieldLabel, inputs, needed } from '../../../../packages/shared/ledger-fields'
import { api, message } from '../api'

export type Edit = { requestKey?: string; kind: Kind; source?: Entry }
type Fields = Command['fields']
const reasons = [
  'Approve',
  'Reject',
  'Reverse',
  'Increase cash',
  'Decrease cash',
  'Cancel',
  'Release',
  'Resolve',
  'Clarify',
  'Reply',
  'Respond',
  'Skip',
  'Withdraw',
]
export function Editor({
  edit: { kind: k, source, requestKey },
  book,
  viewer,
  close,
  done,
}: {
  edit: Edit
  book: Book
  viewer: Viewer
  close: () => void
  done: (id: string) => void
}) {
  const ref = useRef<HTMLDialogElement>(null)
  const [request] = useState(() => requestKey ?? crypto.randomUUID()),
    [day, setDay] = useState(book.today),
    [description, setDescription] = useState(''),
    [error, setError] = useState(''),
    [busy, setBusy] = useState(false)
  const [file, setFile] = useState<File>()
  const { accounts, expense, revenue } = catalog(book.rows)
  const { status } = indexBook(book.rows)
  const remaining = source ? status(source).remaining : 0n
  const [fields, set] = useState<Fields>(() => {
    const f: Fields = {}
    if (inputs(k).includes('account'))
      f.account = ['Protect', 'Release', 'Growth', 'Emergency'].includes(k) ? 'Growth' : 'Operating'
    if (claimKinds.includes(k)) {
      f.funding = 'Personal'
      delete f.account
    }
    if (k === 'Plan') {
      f.purposeType = 'Operating'
      f.responsible = viewer.id
    }
    if (k === 'Preview') {
      f.owner = '10'
      f.growth = '20'
    }
    if (seriesKinds.includes(k)) {
      f.reminder = 'On due date'
      f.cadence = 'Monthly'
    }
    if (source && inputs(k).includes('amount') && !k.includes('cash'))
      f.amount = decimal(seriesKinds.includes(source.kind) ? source.cents : remaining)
    return f
  })
  useEffect(() => {
    ref.current?.showModal()
  }, [])
  function update(name: keyof Fields, v: string) {
    const f = { ...fields, [name]: v }
    if (name === 'purposeType') {
      f.account = ['Growth', 'Emergency'].includes(v) ? 'Growth' : 'Operating'
      delete f.category
    }
    if (name === 'funding') {
      if (v === 'Personal') delete f.account
      else f.account = 'Operating'
    }
    if (name === 'classification' && v === 'Permanent investment') delete f.repayment
    if (name === 'cadence') delete f.interval
    set(f)
  }
  function options(name: keyof Fields): [string, string][] | undefined {
    let values = choices[name]
    if (name === 'category') values = revenueKinds.includes(k) ? revenue : expense
    if (name === 'account' || name === 'destination') {
      const types = ['Opening', 'Transfer'].includes(k)
        ? cashTypes.slice(0, 2)
        : ['Protect', 'Release', 'Growth', 'Emergency'].includes(k) ||
            ['Growth', 'Emergency'].includes(fields.purposeType!)
          ? ['Growth reserve']
          : ['Operating cash']
      values = Object.keys(accounts).filter((a) => types.includes(accounts[a]))
    }
    if (name === 'responsible') return book.people.filter((p) => p.active).map((p) => [p.id, p.name])
    if (name === 'travel')
      return book.rows
        .filter((e) => e.kind === 'Trip' && e.actorId === viewer.id)
        .map((e) => [e.id, e.day + ' · ' + e.description])
    if (name === 'proposal') return book.proposals.map((p) => [p.id, p.title])
    if (name === 'response' && viewer.id === source?.actorId) values = ['Provide evidence']
    if (name === 'purposeType' && viewer.role !== 'OWNER')
      values = values.filter((v) => v !== 'Asset purchase')
    return values?.map((v) => [v, v])
  }
  async function submit(event: FormEvent) {
    event.preventDefault()
    if (busy) return
    setError('')
    setBusy(true)
    try {
      if (file && file.size > book.limit) throw Error('File exceeds the evidence size limit.')
      const upload = file
        ? {
            format: file.type.split('/')[1],
            base64: await new Promise<string>((resolve, reject) => {
              const reader = new FileReader()
              reader.onload = () => resolve(String(reader.result).split(',')[1])
              reader.onerror = () => reject(Error('Could not read file.'))
              reader.readAsDataURL(file)
            }),
          }
        : undefined
      const entry: Command = {
        request,
        day,
        description,
        kind: k,
        fields: Object.fromEntries(Object.entries(fields).filter(([, v]) => v.trim())),
        ...(source ? { sourceId: source.id, version: status(source).version } : {}),
      }
      const saved = await api<{ id: string }>('ledger', { entry, upload }, 'POST', {
        'x-revty-viewer': viewer.id,
      })
      done(saved.id)
    } catch (e) {
      setError(message(e))
      setBusy(false)
    }
  }
  const optionalDetails = [
    'vendor',
    'invoice',
    'task',
    'shift',
    'project',
    'customer',
    'notes',
    'evidence',
    'reference',
    'startMeter',
    'endMeter',
    'travel',
  ]
  const privateRecord = ['Question', 'Respond', 'Resolve', 'Trip'].includes(k)
  const todayOnly = [
    'Reverse',
    'Increase cash',
    'Decrease cash',
    'Supplier refund',
    'Customer refund',
    'Preview',
    'Mileage',
    'Target',
    'Resolve',
    'Respond',
    'Question',
    'Withdraw',
    'Redaction',
  ].includes(k)
  return (
    <dialog className="fin-dialog" aria-labelledby="editor-heading" ref={ref} onCancel={close}>
      <div className="fin-between">
        <h2 id="editor-heading">{operations[k]}</h2>
        <button aria-label="Close form" onClick={close}>
          <X />
        </button>
      </div>
      {source && (
        <p className="fin-hint">
          #{source.sequence} · {source.description} · {money(source.cents)}{' '}
          {seriesKinds.includes(source.kind) && ' · Next ' + status(source).due}
        </p>
      )}
      <p>
        {privateRecord
          ? 'Restricted record. Keep credentials out of all fields.'
          : k === 'Redaction'
            ? 'Every active partner can download this image. Check the redaction before publishing.'
            : 'Use team-safe descriptions, sources and purposes. Use aliases for references. Never enter bank details or personal data.'}
      </p>
      {k === 'Approve' && (
        <p>
          Approval posts the cost once. Personal purchases also create an obligation.{' '}
          {source?.actorId === viewer.id &&
            'Sole reviewer exception. Your justification will be visible to the team.'}
        </p>
      )}
      {k === 'Plan' && (
        <p>
          Planned items only reserve funds after authorization. Growth and emergency requests require
          owner approval.
        </p>
      )}
      {k === 'Preview' && (
        <p>
          Illustrative only. The latest reference at the period end applies to the whole preview. No
          payouts or automatic transfers.
        </p>
      )}
      {k === 'Release' && (
        <p>
          Releases protected money into the selected growth account. Explain why the protection can be
          removed.
        </p>
      )}
      <form onSubmit={submit}>
        {[false, true].map((extra) => {
          const group = inputs(k).filter((n) => optionalDetails.includes(n) === extra)
          if (extra && !group.length) return null
          const controls = (
            <div className="fin-fields" key="main">
              {!extra && (
                <>
                  <label className="field">
                    Business date
                    <input
                      type="date"
                      required
                      max={book.today}
                      min={source?.day}
                      readOnly={todayOnly}
                      value={day}
                      onChange={(e) => setDay(e.target.value)}
                    />
                  </label>
                  <label className="field">
                    {reasons.includes(k)
                      ? 'Explanation'
                      : k === 'Question'
                        ? 'Confidential concern'
                        : 'Description'}
                    <input
                      required
                      maxLength={500}
                      value={description}
                      onChange={(e) => setDescription(e.target.value)}
                    />
                  </label>
                </>
              )}
              {group
                .filter(
                  (n) =>
                    !(
                      (n === 'override' && source?.actorId !== viewer.id) ||
                      (n === 'account' && fields.funding === 'Personal') ||
                      (n === 'category' && k === 'Plan' && fields.purposeType !== 'Operating') ||
                      (n === 'proposal' && viewer.role === 'PARTNER') ||
                      (n === 'interval' && fields.cadence !== 'Custom days') ||
                      (n === 'repayment' && fields.classification === 'Permanent investment')
                    ),
                )
                .map((n) => {
                  const list = options(n),
                    must = needed(k, n, fields) || n === 'override'
                  const props = {
                    required: must,
                    value: fields[n] ?? '',
                    onChange: (e: { target: { value: string } }) => update(n, e.target.value),
                  }
                  const label = fieldLabel(k, n)
                  return (
                    <label className="field" key={n}>
                      <span>
                        {label}
                        {!must && <small> · optional</small>}
                      </span>
                      {list ? (
                        <select {...props} aria-label={label}>
                          <option value="">Choose…</option>
                          {list.map(([v, t]) => (
                            <option key={v} value={v}>
                              {t}
                            </option>
                          ))}
                        </select>
                      ) : (
                        <input
                          {...props}
                          aria-label={label}
                          type={['due', 'end'].includes(n) ? 'date' : 'text'}
                          maxLength={n === 'name' ? 64 : 500}
                          inputMode={
                            ['amount', 'owner', 'growth', 'distance', 'startMeter', 'endMeter'].includes(
                              n,
                            )
                              ? 'decimal'
                              : 'text'
                          }
                        />
                      )}
                    </label>
                  )
                })}
            </div>
          )
          return extra ? (
            <details key="extra">
              <summary>References & notes · optional</summary>
              {controls}
            </details>
          ) : (
            controls
          )
        })}
        {!privateRecord && k !== 'Withdraw' && (
          <label className="field">
            {k === 'Redaction' ? 'Reviewed team image' : 'Private receipt · optional'}
            <input
              type="file"
              accept={
                k === 'Redaction' ? 'image/jpeg,image/png' : 'image/jpeg,image/png,application/pdf'
              }
              required={k === 'Redaction'}
              onChange={(e) => setFile(e.target.files?.[0])}
            />
            <small>
              JPEG, PNG{k !== 'Redaction' ? ' or simple PDF' : ''} · {book.limit / 1048576} MB maximum
            </small>
          </label>
        )}
        {[
          'Release',
          'Reverse',
          'Redaction',
          'Approve',
          'Transfer',
          'Convert',
          'Increase cash',
          'Decrease cash',
        ].includes(k) && (
          <label className="fin-check">
            <input type="checkbox" required />I have reviewed the source, reason and effect.
          </label>
        )}
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
        <div className="fin-actions">
          <button className="primary" disabled={busy}>
            {busy ? 'Saving…' : k === 'Redaction' ? 'Publish copy' : 'Save record'}
          </button>
          <button type="button" className="secondary" onClick={close}>
            Cancel
          </button>
        </div>
      </form>
    </dialog>
  )
}
