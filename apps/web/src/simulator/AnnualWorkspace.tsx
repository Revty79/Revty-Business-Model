import { useState, useCallback, useEffect, useMemo } from 'react'
import { api, message } from '../api'
import { annual, annualSchema, methods, emptyYear, type Year } from '../../../../packages/shared/annual'
import { annualVersion, parseRate, rateText } from '../../../../packages/shared/allocation'
import { examplesAnnual } from '../../../../packages/shared/financial-examples'
import type { Summary } from '../../../../packages/shared/finance'
import { type SavedYear, type Definition, Field, Notice, Shelf, stamp } from './FinancialControls'
import { Highlights, Protection, Reconciliation, AnnualComparison } from './AnnualReport'
import { Periods } from './Periods'

function Retention({ s, update }: { s: Year; update: (v: Partial<Year>) => void }) {
  const a = s.retention
  const patch = (v: Partial<typeof a>) => update({ retention: { ...a, ...v } })
  const invalid = !annualSchema.shape.retention.safeParse(a).success
  const [percent, set] = useState(Number.isFinite(a.percent) ? rateText(a.percent) : '')
  return (
    <section className="panel sim-block">
      <h2>Year-end protection</h2>
      <p>
        Existing protection counts toward the target. Only the difference can be added from uncommitted
        reserves. No amount is automatically released or guaranteed.
      </p>
      <label className="fin-field">
        Retention method
        <select
          disabled={invalid}
          value={a.method}
          onChange={(e) => patch({ method: e.target.value as typeof a.method })}
        >
          {methods.map((m) => (
            <option key={m}>{m}</option>
          ))}
        </select>
      </label>
      {invalid && (
        <Notice text="Correct the current amount before switching methods. Use 0–100% or a whole number of months from 1 to 999999." />
      )}
      {(a.method === 'Fixed balance' || a.method === 'Future requirement') && (
        <Field
          label="Desired total protection"
          value={a.balance}
          kind="money"
          set={(balance) => patch({ balance })}
        />
      )}
      {a.method === 'Percent of available' && (
        <Field
          label="Percent of uncommitted resources"
          kind="money"
          value={percent}
          set={(v) => {
            set(v)
            patch({ percent: parseRate(v) })
          }}
        />
      )}
      {a.method === 'Months of coverage' && (
        <Field
          label="Months of average labor pay"
          kind="number"
          value={String(a.months)}
          set={(v) => patch({ months: Number(v) })}
        />
      )}
      <Field
        label="Retention assumptions"
        kind="long"
        value={a.assumption}
        set={(assumption) => patch({ assumption })}
      />
      <details className="fin-details" open={Number(s.release) > 0 || undefined}>
        <summary>Simulate release of prior protection</summary>
        <p>
          This explicitly moves a portion of opening protection into available reserves before January.
          Explain any release.
        </p>
        <Field
          label="Amount to release"
          kind="money"
          value={s.release}
          set={(release) => update({ release })}
        />
        <Field
          label="Release explanation"
          value={s.releaseReason}
          set={(releaseReason) => update({ releaseReason })}
        />
      </details>
    </section>
  )
}
function evaluate(s: Year, saved?: SavedYear) {
  if (saved) return { r: saved.result }
  const v = annualSchema.safeParse(s)
  if (!v.success) {
    const issue = v.error.issues[0]
    return {
      error:
        'Check ' +
        issue.path.map((k) => (typeof k === 'number' ? '#' + (k + 1) : String(k))).join(' ') +
        '. ' +
        issue.message,
    }
  }
  try {
    return { r: annual(v.data) }
  } catch (e) {
    return { error: message(e) }
  }
}
export function AnnualWorkspace({
  items,
  models,
  dirty,
}: {
  items: Summary[]
  models: Definition[]
  dirty: (b: boolean) => void
}) {
  const [s, set] = useState(() => emptyYear(new Date().getFullYear()))
  const [saved, list] = useState<SavedYear[]>([]),
    [selected, select] = useState(''),
    [source, from] = useState('')
  const [changed, mark] = useState(false),
    [busy, wait] = useState(false),
    [error, warn] = useState(''),
    [status, say] = useState('')
  const [view, show] = useState('Periods'),
    [i, choose] = useState(0),
    [nonce, reset] = useState(0)
  const examples = useMemo(
    () =>
      examplesAnnual().map((v, j) => ({ s: v, r: annual(v), caption: 'Example', id: 'example' + j })),
    [],
  )
  const refresh = useCallback(async () => {
    const all = await api<SavedYear[]>('annual')
    list(all)
    return all
  }, [])
  const reload = useCallback(async () => {
    await refresh()
  }, [refresh])
  useEffect(() => {
    void reload().catch((e) => warn(message(e)))
  }, [reload])
  const row = saved.find((a) => a.id === selected)
  const locked =
    !!row &&
    (row.experiment.fixture || row.experiment.archived || row.number !== row.experiment.revision)
  const { r, error: problem } = useMemo(() => evaluate(s, changed ? undefined : row), [s, row, changed])
  const caption = (v: SavedYear) => 'r' + v.number + ' · ' + stamp(v.createdAt)
  const canReplace = () =>
    !changed || confirm('Replace this annual draft? Unsaved changes will be lost.')
  function start(v: Year, id = '', origin = '', draft = false) {
    set(v)
    select(id)
    from(origin)
    mark(draft)
    dirty(draft)
    reset((n) => n + 1)
    show('Periods')
    choose(0)
    warn('')
    say('')
    window.scrollTo(0, 0)
  }
  function duplicate(v: Year, id: string) {
    if (id !== 'draft' && !canReplace()) return
    const origin = id === 'draft' ? selected || source : saved.some((a) => a.id === id) ? id : ''
    start({ ...v, name: ('Copy of ' + v.name).slice(0, 100) }, '', origin, true)
  }
  function update(patch: Partial<Year>) {
    set({ ...s, ...patch })
    mark(true)
    dirty(true)
    say('')
    warn('')
  }
  async function save(copy = false) {
    if (!r || busy) return
    wait(true)
    try {
      const { id } = await api<{ id: string }>('experiments', {
        kind: 'Annual',
        input: s,
        ...(row && !copy
          ? { id: row.experimentId, expected: row.number }
          : { sourceId: row?.id || source || undefined }),
      })
      const result = (await refresh()).find((v) => v.id === id)!
      set(result.input)
      select(id)
      from('')
      mark(false)
      dirty(false)
      say('Annual scenario saved · r' + result.number)
      warn('')
    } catch (e) {
      warn(message(e))
    } finally {
      wait(false)
    }
  }
  const origin = row?.sourceId || source
  return (
    <fieldset className="sim-stack" disabled={busy}>
      <div className="sim-heading">
        <h2>Annual simulation</h2>
        <button
          className="secondary"
          onClick={() => {
            if (canReplace()) start(emptyYear(new Date().getFullYear()))
          }}
        >
          New year
        </button>
      </div>
      <section className="panel sim-block">
        <label className="fin-field">
          Annual example
          <select
            value=""
            onChange={(e) => {
              const entry = examples[Number(e.target.value)]
              if (entry && canReplace()) start(entry.s, '', '', true)
            }}
          >
            <option value="" disabled>
              Try a fictional year
            </option>
            {examples.map(({ s }, j) => (
              <option key={j} value={j}>
                {s.name}
              </option>
            ))}
          </select>
        </label>
        <fieldset className="sim-stack" disabled={locked}>
          <div className="fin-grid">
            <Field
              label="Annual simulation name"
              max={100}
              value={s.name}
              set={(name) => update({ name })}
            />
            <Field
              label="Calendar year"
              kind="number"
              value={String(s.year)}
              set={(v) => update({ year: Number(v) })}
            />
          </div>
          <details className="fin-details">
            <summary>Opening balances and assumptions</summary>
            <p>
              January through December is a simulation convention. Cash is for reference only. Keep
              spendable growth funds separate from protection.
            </p>
            <div className="fin-grid">
              <Field
                label="Opening growth reserve"
                kind="money"
                value={s.opening}
                set={(opening) => update({ opening })}
              />
              <Field
                label="Opening protected reserve"
                kind="money"
                value={s.protected}
                set={(v) => update({ protected: v })}
              />
              <Field
                label="Optional operating cash"
                kind="money"
                value={s.cash}
                set={(cash) => update({ cash })}
              />
            </div>
            <Field
              label="Annual notes"
              kind="long"
              max={4000}
              value={s.notes}
              set={(notes) => update({ notes })}
            />
          </details>
        </fieldset>
        <small>
          {row?.version ?? annualVersion} · {row ? row.author + ' · ' + caption(row) : 'New simulation'}{' '}
          {locked ? '· Read only' : ''} {changed ? '· Unsaved changes' : ''}
        </small>
        {origin && (
          <small>
            Copied from {saved.find((v) => v.id === origin)?.input.name} · {origin}
          </small>
        )}
        <div className="actions">
          {!locked && (
            <button className="primary" disabled={!r || (!!row && !changed)} onClick={() => save()}>
              Save annual simulation
            </button>
          )}
          {row && (
            <button className="secondary" disabled={!r} onClick={() => save(true)}>
              Save as new year
            </button>
          )}
          <button className="text-btn" onClick={() => duplicate(s, 'draft')}>
            Duplicate year
          </button>
        </div>
        {status && <strong role="status">{status}</strong>}
        <Notice text={error} />
      </section>
      <Notice text={problem ?? ''} />
      {r && <Highlights r={r} />}
      <nav className="fin-nav" aria-label="Annual sections">
        {['Periods', 'Protection', 'Summary', 'Compare years', 'Saved years'].map((v) => (
          <button key={v} aria-pressed={view === v} onClick={() => show(v)}>
            {v}
          </button>
        ))}
      </nav>
      {view === 'Periods' && (
        <Periods
          key={nonce}
          s={s}
          r={r}
          items={items}
          index={i}
          choose={choose}
          models={models}
          update={update}
          locked={locked}
          busy={wait}
        />
      )}
      {view === 'Protection' && (
        <>
          <fieldset disabled={locked}>
            <Retention key={nonce} s={s} update={update} />
          </fieldset>
          {r && <Protection r={r} />}
        </>
      )}
      {view === 'Summary' && r && <Reconciliation r={r} s={s} />}
      {view === 'Compare years' && (
        <AnnualComparison
          rows={[
            ...(r ? [{ s, r, id: 'draft', caption: 'In editor' }] : []),
            ...examples,
            ...saved.map((v) => ({ s: v.input, r: v.result, id: v.id, caption: caption(v) })),
          ]}
          copy={duplicate}
        />
      )}
      {view === 'Saved years' && (
        <Shelf
          rows={saved}
          open={(id) => {
            if (canReplace()) start(saved.find((a) => a.id === id)!.input, id)
          }}
          duplicate={(id) => duplicate(saved.find((a) => a.id === id)!.input, id)}
          refresh={reload}
        />
      )}
    </fieldset>
  )
}
