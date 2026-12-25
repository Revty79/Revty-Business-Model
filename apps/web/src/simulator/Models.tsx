import { useState } from 'react'
import { Link } from 'react-router-dom'
import { api, message } from '../api'
import {
  monthly,
  reference,
  modelSchema,
  blankModel,
  monthlyVersion,
  rateLabel,
  type Allocation,
  type Model,
} from '../../../../packages/shared/allocation'
import type { Scenario } from '../../../../packages/shared/finance'
import { examples } from '../../../../packages/shared/examples'
import { dayOf } from '../../../../packages/shared/time'
import {
  Field,
  RateEditor,
  Shelf,
  Notice,
  Differences,
  invalidRate,
  options,
  stamp,
  type Definition,
} from './FinancialControls'

function projection(s: Scenario, r: Allocation) {
  const a = monthly(s, r),
    owner = a.participants.find((p) => p.role === 'OWNER')!
  return {
    'Ownership income': a.owner,
    'Worker pool': a.pool,
    'Labor per hour': a.laborRate,
    'Growth contribution': a.reserve,
    'Closing reserve': a.closing,
    'Owner labor': owner.labor,
    'Owner combined': owner.combined,
    'Undistributed labor': a.undistributed,
    ...Object.fromEntries(
      a.participants.flatMap((p, j) => [
        [p.name + ' · ' + (j + 1) + ' labor', p.labor],
        [p.name + ' · ' + (j + 1) + ' per hour', p.hourly],
      ]),
    ),
  }
}
export function ModelCompare({
  input,
  models,
  proposal,
  prior,
}: {
  input?: Scenario
  models: Definition[]
  proposal?: Allocation
  prior?: Allocation
}) {
  const sample = !input || (!input.revenue.length && !input.expenses.length)
  const [picks, set] = useState(['sample0', 'sample1', 'sample5'])
  const rows = options(models)
  const s = sample ? examples[0] : input
  if (!s) return null
  const selected =
    proposal && prior
      ? [
          { label: 'Original reference', rate: reference },
          { label: 'Existing scenario', rate: prior },
          { label: 'Proposed scenario', rate: proposal },
        ]
      : picks.map((id) => rows.find((r) => r.value === id) ?? rows[0])
  return (
    <section className="sim-stack">
      <div className="panel sim-block">
        <h2>Same month, different allocations</h2>
        <p>
          {sample
            ? 'Using fictional sample inputs because the monthly editor has no valid entries.'
            : 'Using the open monthly inputs.'}{' '}
          {s.name} · {s.month} · USD. Only percentages change.
        </p>
        {!proposal && (
          <div className="fin-grid">
            {picks.map((v, j) => (
              <label key={j} className="fin-field">
                Model {j + 1}
                <select
                  value={v}
                  onChange={(e) => set(picks.map((a, k) => (k === j ? e.target.value : a)))}
                >
                  {rows.map((r) => (
                    <option key={r.value} value={r.value}>
                      {r.label}
                    </option>
                  ))}
                </select>
              </label>
            ))}
          </div>
        )}
      </div>
      {selected.every((v) => !invalidRate(v.rate)) ? (
        <Differences
          columns={selected.map((v) => ({
            label: v.label,
            caption: rateLabel(v.rate),
            values: projection(s, v.rate),
          }))}
        />
      ) : (
        <Notice text="Correct the allocation to compare." />
      )}
    </section>
  )
}
export function Models({
  models,
  refresh,
  input,
  timezone,
  apply,
  dirty,
}: {
  models: Definition[]
  refresh: () => Promise<void>
  input?: Scenario
  timezone: string
  apply: (r: Allocation) => void
  dirty: (b: boolean) => void
}) {
  const [d, set] = useState(blankModel),
    [loaded, select] = useState(''),
    [source, from] = useState(''),
    [changed, mark] = useState(false),
    [nonce, reset] = useState(0)
  const [error, warn] = useState(''),
    [info, say] = useState(''),
    [busy, wait] = useState(false)
  const row = models.find((r) => r.id === loaded),
    current = row?.experiment
  const locked = !!(row && (current?.fixture || current?.archived || row.number !== current?.revision))
  function update(x: Partial<Model>) {
    set({ ...d, ...x })
    mark(true)
    dirty(true)
    warn('')
    say('')
  }
  function open(id: string, copy = false) {
    if (changed && !confirm('Discard unsaved model edits?')) return
    const item = models.find((v) => v.id === id)
    set(
      item
        ? copy
          ? { ...item.input, name: item.input.name.slice(0, 92) + ' (copy)', published: false }
          : item.input
        : blankModel(),
    )
    select(copy ? '' : id)
    from(copy ? id : '')
    mark(copy)
    dirty(copy)
    reset(nonce + 1)
    say('')
    warn('')
  }
  const future = d.effective && d.effective <= dayOf(Date.now(), timezone).slice(0, 7)
  const invalid = future || !modelSchema.safeParse(d).success
  async function save(copy = false) {
    if (invalid || busy) return
    if (
      d.published &&
      !confirm(
        'Share this hypothetical version and notice with all active partners? Private notes stay private.',
      )
    )
      return
    wait(true)
    try {
      const result = await api<{ id: string }>('experiments', {
        kind: 'Model',
        input: d,
        ...(row && !copy
          ? { id: row.experimentId, expected: row.number }
          : { sourceId: row?.id || source || undefined }),
      })
      await refresh()
      select(result.id)
      mark(false)
      dirty(false)
      from('')
      say('Model saved. No operational setting changed.')
      warn('')
    } catch (e) {
      warn(message(e))
    } finally {
      wait(false)
    }
  }
  return (
    <div className="sim-stack">
      <div className="sim-heading">
        <h2>Financial models</h2>
        <button className="secondary" onClick={() => open('')}>
          New model
        </button>
      </div>
      <div className="fin-two">
        <section className="panel sim-block">
          <h3>{d.name || 'Untitled model'}</h3>
          <small>
            {monthlyVersion} ·{' '}
            {row ? row.author + ' · ' + stamp(row.createdAt) + ' · r' + row.number : 'Unsaved'} ·{' '}
            {d.published ? 'Published scenario' : 'Private hypothetical'} {locked ? '· Read only' : ''}
          </small>
          {row?.sourceId && (
            <small>
              Copied from {models.find((v) => v.id === row.sourceId)?.input.name} · {row.sourceId}
            </small>
          )}
          <fieldset className="sim-stack" disabled={busy || locked} key={nonce}>
            <Field
              label="Configuration name"
              max={100}
              value={d.name}
              set={(name) => update({ name })}
            />
            <Field
              label="Description"
              kind="long"
              value={d.description}
              set={(description) => update({ description })}
            />
            <RateEditor r={d.rate} change={(rate) => update({ rate })} preset={false} />
            <Field
              label="Private notes"
              kind="long"
              max={4000}
              value={d.notes}
              set={(notes) => update({ notes })}
            />
            <details className="fin-details" open={!!row?.input.effective || undefined}>
              <summary>Simulate a future change</summary>
              <div className="sim-stack">
                <RateEditor
                  title="Existing percentages"
                  r={d.existing}
                  change={(existing) => update({ existing })}
                  models={models}
                />
                <Field
                  label="Proposed effective month"
                  kind="month"
                  value={d.effective}
                  set={(effective) => update({ effective })}
                />
                <Field
                  label="Change explanation"
                  value={d.explanation}
                  set={(explanation) => update({ explanation })}
                />
                <Field
                  label="Notice information"
                  value={d.notice}
                  set={(notice) => update({ notice })}
                />
                <small>
                  Preview only. No automatic activation, notice deadline or change to any saved period.
                </small>
              </div>
            </details>
            <label className="tick">
              <input
                type="checkbox"
                checked={d.published}
                onChange={(e) => update({ published: e.target.checked })}
              />
              Publish this simulation to active partners on save
            </label>
            <small>
              Shared fields include name, rates, author, description, month, explanation and notice. No
              private notes or owner results are shared.
            </small>
          </fieldset>
          {invalid && (
            <Notice
              text={
                future
                  ? 'Choose a future simulated month.'
                  : 'Check the name and percentages. A future change requires explanation and notice information.'
              }
            />
          )}
          <Notice text={error} />
          {info && <p role="status">{info}</p>}
          <div className="actions">
            {!locked && (
              <button
                className="primary"
                disabled={invalid || busy || (!!row && !changed)}
                onClick={() => save()}
              >
                Save configuration
              </button>
            )}
            {row && (
              <button className="secondary" disabled={invalid || busy} onClick={() => save(true)}>
                Save as new configuration
              </button>
            )}
            {row && !changed && (
              <button className="text-btn" onClick={() => apply({ ...d.rate, model: row.id })}>
                Use in monthly editor
              </button>
            )}
          </div>
          <Link className="text-btn" to="/financial-models">
            View published scenarios
          </Link>
        </section>
        <Shelf
          rows={models}
          refresh={refresh}
          open={(id) => open(id)}
          duplicate={(id) => open(id, true)}
        />
      </div>
      <ModelCompare input={input} models={models} proposal={d.rate} prior={d.existing} />
      <details className="fin-details">
        <summary>Compare three saved configurations</summary>
        <ModelCompare input={input} models={models} />
      </details>
    </div>
  )
}
