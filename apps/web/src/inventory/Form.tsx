import { useEffect, useRef, useState } from 'react'
import { X } from 'lucide-react'
import {
  inventory,
  fieldsFor,
  type Inventory,
  type Row,
  type Ref,
  activeWork,
  options,
  unitNames,
} from '../../../../packages/shared/resources'
import { money } from '../../../../packages/shared/ledger'
import { api, message } from '../api'
export type Edit = { kind: string; root?: Row; source?: Row; preset?: Record<string, string> }
const labels: Record<string, string> = {
  place: 'Location',
  code: 'Internal number',
  confirm: 'Confirm internal number',
  due: 'Expected return',
  acquired: 'Acquisition date',
  cost: 'Acquisition cost (USD)',
  carrying: 'Recorded carrying value (USD)',
  replacement: 'Replacement estimate (USD)',
  privateLocation: 'Private location details · management only',
  serial: 'Serial number · management only',
  notes: 'Management notes',
  via: 'Alternate unit',
  factor: 'Base units per alternate unit',
  person: 'Partner',
  precision: 'Decimal places',
  threshold: 'Reorder threshold',
  target: 'Target quantity',
  finance: 'Posted financial record',
  item: 'Registered item',
  serviceId: 'Maintenance record',
  purposeOfCost: 'Cost relationship',
  workCategory: 'Create a maintenance task in',
  estimate: 'Estimated cost (USD)',
  needed: 'Required date',
  next: 'Next service date',
  use: 'Requirement type',
  series: 'Recurring shift series',
  training: 'Knowledge or qualification',
  duty: 'Authorized activity',
  basis: 'Interval basis',
  to: 'Destination',
  amount: 'Allocation (USD)',
  expiry: 'Expiration date',
  warranty: 'Warranty end',
  receipt: 'Physical receipt',
  interval: 'Interval in selected units',
  reading: 'Cumulative reading',
  start: 'Start',
  end: 'End',
  verdict: 'Decision',
  assistance: 'Assistance requested',
  parent: 'Parent',
  sku: 'SKU',
}
export const label = (key: string) => labels[key] ?? key[0].toUpperCase() + key.slice(1)
export const when = (time: number) =>
  new Date(time).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })
export function Form({
  b,
  edit,
  close,
  done,
}: {
  b: Inventory
  edit: Edit
  close: () => void
  done: (id: string) => Promise<void>
}) {
  const { kind, root, source, preset } = edit,
    v = inventory(b)
  const info = root ? v.info(root) : {}
  const [error, fail] = useState(''),
    [busy, wait] = useState(false),
    [id] = useState(() => crypto.randomUUID())
  const dialog = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    dialog.current?.showModal()
  }, [])
  const asset = root?.kind === 'Equipment'
  const fixed = (choices: string[]) => choices.map((name) => ({ id: name, name }))
  const defs = (k: string) =>
    v
      .of(k)
      .filter(v.active)
      .map((e) => ({ id: e.id, name: v.name(e.id) }))
  const items = v.roots
    .filter(v.active)
    .map((e) => ({ id: e.id, name: e.data.code + ' · ' + v.name(e.id) }))
  const refs: Record<string, Ref[]> = {
    category: defs('Category'),
    parent: defs(kind),
    place: defs('Location'),
    to: defs('Location'),
    person: b.people.filter((p) => p.active),
    supervisor: b.people.filter((p) => p.active && p.id !== b.me),
    task: b.tasks.filter((t) => activeWork(t.state)),
    shift: b.shifts
      .filter((s) => s.state === 'Published')
      .map((s) => ({ ...s, name: s.name + ' · ' + when(s.start) })),
    template: b.templates,
    series: [
      ...new Map(
        b.shifts.filter((s) => s.series).map((s) => [s.series!, { id: s.series!, name: s.name }]),
      ).values(),
    ],
    proposal: b.proposals,
    training: b.training,
    workCategory: b.workCategories,
    unit: [...fixed(unitNames), ...defs('Unit')],
    item: items,
    commitment: b.finance.filter((f) => f.plan),
    finance: b.finance
      .filter((f) => BigInt(f.net) > 0n && (f.eligible || (kind === 'Dispose' && f.sale)))
      .map((f) => ({
        ...f,
        name:
          f.name + ' · ' + f.debit + ' · ' + money(BigInt(f.net) - v.allocated(f.id)) + ' unallocated',
      })),
    serviceId: v
      .of('Schedule service')
      .filter((e) =>
        kind === 'Allocate' ? e.resourceId === root?.id : !v.has(e, 'Finish service', 'Cancel service'),
      )
      .map((e) => ({
        id: e.id,
        name: v.name(e.resourceId) + ' · ' + e.data.service + ' #' + e.sequence,
      })),
    receipt: root
      ? v
          .history(root)
          .filter((e) => e.destination)
          .map((e) => ({ id: e.id, name: e.kind + ' #' + e.sequence }))
      : [],
  }
  refs.via =
    kind === 'Convert unit'
      ? refs.unit
      : refs.unit.filter(
          (u) => root && v.history(root).some((e) => e.kind === 'Convert unit' && e.data.via === u.id),
        )
  const defaults: Record<string, string> = { ...preset }
  if (root && kind !== 'Edit record') {
    if (kind === 'Purchase request') {
      defaults.name = info.name
      defaults.unit = asset ? 'Each' : info.unit
    }
    if (kind === 'Receive delivery') defaults.item = root.id
    if (!asset || kind === 'Receive delivery') defaults.place = info.place
  }
  if (kind === 'Use reservation' && source)
    defaults.due = new Date(+source.data.end - new Date(+source.data.end).getTimezoneOffset() * 60000)
      .toISOString()
      .slice(0, 16)
  const time = ['due', 'start', 'end']
  const fields = fieldsFor(kind).filter(({ key }) => {
    if (key === 'cutoff') return false
    if (
      kind === 'Request reservation' &&
      (asset ? ['place', 'quantity', 'via'] : ['duty', 'supervisor']).includes(key)
    )
      return false
    if (key === 'person' && kind === 'Request reservation' && b.role === 'PARTNER') return false
    if (key === 'via' && !refs.via.length) return false
    if (
      kind === 'Edit record' &&
      (asset
        ? ['sku', 'barcode', 'threshold', 'target', 'expiry']
        : [
            'manufacturer',
            'model',
            'serial',
            'warranty',
            'replacement',
            'carrying',
            'maintenance',
            'funding',
          ]
      ).includes(key)
    )
      return false
    return true
  })
  return (
    <dialog
      className="inv-dialog"
      ref={dialog}
      aria-labelledby="inv-operation"
      onCancel={(e) => {
        e.preventDefault()
        if (!busy) close()
      }}
    >
      <form
        onSubmit={async (e) => {
          e.preventDefault()
          if (busy) return
          const data = new FormData(e.currentTarget),
            f: Record<string, string> = {}
          for (const { key } of fields) {
            const val = String(data.get(key) ?? '').trim()
            if (val) f[key] = time.includes(key) ? String(new Date(val).getTime()) : val
          }
          if (kind === 'Count reading' && root && source) f.cutoff = v.cutoff(root, source.data.place)
          wait(true)
          fail('')
          try {
            const resourceId = kind === 'Receive delivery' ? f.item : root?.id
            await api(
              'inventory',
              { kind, id, resourceId, sourceId: source?.id, purpose: data.get('purpose'), fields: f },
              'POST',
              { 'X-Revty-Viewer': b.me },
            )
            await done(resourceId ?? id)
          } catch (e) {
            fail(message(e))
            wait(false)
          }
        }}
      >
        <div className="inv-between">
          <h2 id="inv-operation">{kind}</h2>
          <button type="button" aria-label="Close" className="secondary" disabled={busy} onClick={close}>
            <X size={18} />
          </button>
        </div>
        <p>
          {info.name && info.name + ' · '}
          {source && '#' + source.sequence + ' · '}Record physical activity only. Use public aliases for
          locations. Dates and times follow this device.
        </p>
        {kind === 'Requirement' && (
          <p>
            Choose one task, shift, series, template, training item or service. Interchangeable equipment
            shares a category.
          </p>
        )}
        {kind === 'Schedule service' && <p>Link an existing task or choose a category to create one.</p>}
        {kind === 'Link training' && (
          <p>
            Leave activity blank for a reference. Selecting an activity requires a qualification and an
            operational reason.
          </p>
        )}
        {kind === 'Purchase request' && (
          <p>Save the draft, then submit it from Purchase Requests. Approval never spends money.</p>
        )}
        {kind === 'Convert unit' && (
          <p>Confirm compatibility. The factor is specific to this item and cannot be edited.</p>
        )}
        <div className="inv-grid">
          {fields.map(({ key, required }) => {
            const list = refs[key] ?? (options[key] ? fixed(options[key]) : undefined)
            const must =
              required ||
              (kind === 'Request reservation' && !asset && ['place', 'quantity'].includes(key))
            const props = { name: key, required: must, defaultValue: defaults[key] ?? '' }
            return (
              <label className="inv-field" key={key}>
                {label(key)}
                {!must && <small> (optional)</small>}
                {list ? (
                  <select {...props}>
                    <option value="">{list.length ? 'Choose…' : 'None available'}</option>
                    {list.map((o) => (
                      <option key={o.id} value={o.id}>
                        {o.name}
                      </option>
                    ))}
                  </select>
                ) : (
                  <input
                    {...props}
                    maxLength={500}
                    type={
                      time.includes(key)
                        ? 'datetime-local'
                        : ['acquired', 'needed', 'expiry', 'warranty', 'next'].includes(key)
                          ? 'date'
                          : 'text'
                    }
                  />
                )}
              </label>
            )
          })}
        </div>
        <label className="inv-field">
          Business purpose or explanation
          <textarea required maxLength={500} name="purpose" rows={3} />
        </label>
        {error && (
          <p role="alert" className="inv-alert">
            {error}
          </p>
        )}
        <div className="inv-between">
          <button type="button" className="secondary" disabled={busy} onClick={close}>
            Cancel
          </button>
          <button className="primary" disabled={busy}>
            {busy ? 'Recording…' : 'Save record'}
          </button>
        </div>
      </form>
    </dialog>
  )
}
