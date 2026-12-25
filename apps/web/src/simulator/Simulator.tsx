import { Models, ModelCompare } from './Models'
import { RateEditor, invalidRate, type Definition } from './FinancialControls'
import { AnnualWorkspace } from './AnnualWorkspace'
import {
  reference,
  monthlyVersion,
  rateLabel,
  type Allocation,
} from '../../../../packages/shared/allocation'
import { HoursSummary } from './HoursWarning'
import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  ArrowLeftRight,
  BookOpen,
  ChartColumn,
  FolderOpen,
  Plus,
  Save,
  SlidersHorizontal,
} from 'lucide-react'
import { examples, blank } from '../../../../packages/shared/examples'
import {
  engineVersion,
  type Scenario,
  type Snapshot,
  type Summary,
} from '../../../../packages/shared/finance'
import { api, message } from '../api'
import { draft, preview, type Draft } from './model'
import { Editor } from './Editor'
import { Comparison, Library, loadSnapshot } from './Library'
import { Headline, Report, Split, TargetRate } from './Results'
import './simulator.css'

const views = [
  ['Inputs', SlidersHorizontal],
  ['Results', ChartColumn],
  ['Compare', ArrowLeftRight],
  ['Saved', FolderOpen],
] as const
type View = (typeof views)[number][0]
const makeBlank = (timezone: string) => {
  const today = new Intl.DateTimeFormat('en-CA', {
    year: 'numeric',
    month: '2-digit',
    timeZone: timezone,
  }).formatToParts(new Date())
  return blank(
    today.find((p) => p.type === 'year')!.value + '-' + today.find((p) => p.type === 'month')!.value,
  )
}
export default function Simulator({ timezone }: { timezone: string }) {
  const [workspace, switchArea] = useState(
    new URLSearchParams(location.search).get('workspace') === 'models' ? 'Financial models' : 'Monthly',
  )
  const [models, setModels] = useState<Definition[]>([]),
    [modelDirty, markModel] = useState(false),
    [yearDirty, markYear] = useState(false)
  const [rate, selectRate] = useState<Allocation | undefined>(reference),
    [rateKey, rerender] = useState(0)
  const [visited, setVisited] = useState(new Set([workspace]))
  function navigate(next: string) {
    switchArea(next)
    setVisited((old) => new Set([...old, next]))
    window.scrollTo(0, 0)
  }
  const loadModels = useCallback(async () => setModels(await api<Definition[]>('financial-models')), [])
  const [d, setDraft] = useState(() => draft(makeBlank(timezone)))
  const [loaded, setLoaded] = useState<Snapshot>()
  const [items, setItems] = useState<Summary[]>([])
  const [view, setView] = useState<View>('Inputs')
  const [busy, setBusy] = useState(false)
  const [dirty, setDirty] = useState(false)
  const [notice, setNotice] = useState('')
  const [error, setError] = useState('')
  const [listError, setListError] = useState('')
  const refresh = useCallback(async () => {
    try {
      setItems(await api<Summary[]>('simulations'))
      setListError('')
    } catch (e) {
      setListError(message(e))
    }
  }, [])
  useEffect(() => {
    void refresh()
    void loadModels().catch((e) => setListError(message(e)))
  }, [refresh, loadModels])
  useEffect(() => {
    if (!dirty && !modelDirty && !yearDirty) return
    const warn = (e: BeforeUnloadEvent) => {
      e.preventDefault()
      e.returnValue = true
    }
    window.addEventListener('beforeunload', warn)
    const leaving = (e: MouseEvent) => {
      if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.shiftKey || !(e.target instanceof Element))
        return
      const item = e.target.closest('a[href],button.logout')
      if (
        !item ||
        item.getAttribute('href')?.startsWith('#') ||
        item.getAttribute('href') === location.pathname
      )
        return
      if (!window.confirm('Leave the simulator and discard unsaved changes?')) {
        e.preventDefault()
        e.stopPropagation()
      }
    }
    document.addEventListener('click', leaving, true)
    return () => {
      window.removeEventListener('beforeunload', warn)
      document.removeEventListener('click', leaving, true)
    }
  }, [dirty, yearDirty, modelDirty])
  const active = loaded?.scenario
  const historical = loaded && loaded.number !== active?.revision
  const locked = !!(historical || active?.archivedAt)
  const calculated = useMemo(() => {
    if (loaded && !dirty) return { input: loaded.input, results: loaded.results, error: undefined }
    if (rate && invalidRate(rate))
      return {
        error: 'Correct the monthly allocation before saving.',
        input: undefined,
        results: undefined,
      }
    return preview(d, rate)
  }, [d, rate, loaded, dirty])
  const results = loaded && !dirty ? loaded.results : calculated.results
  const editing = view === 'Inputs' || view === 'Results'
  const change = (patch: Partial<Draft>) => {
    setDraft((old) => ({ ...old, ...patch }))
    setDirty(true)
    setNotice('')
    setError('')
  }
  const canSwitch = () =>
    !dirty || window.confirm('Discard the current unsaved changes? Saved scenarios will stay intact.')
  function go(next: View) {
    setError('')
    setNotice('')
    setView(next)
    window.scrollTo(0, 0)
  }
  function show(input: Scenario, snapshot?: Snapshot) {
    selectRate(snapshot ? snapshot.allocation : reference)
    rerender((k) => k + 1)
    setDraft(draft(input))
    setLoaded(snapshot)
    setDirty(false)
    go('Inputs')
  }
  async function run(action: () => Promise<void>) {
    if (busy) return
    setBusy(true)
    setError('')
    setNotice('')
    try {
      await action()
    } catch (e) {
      setError(message(e))
    } finally {
      setBusy(false)
    }
  }
  function open(id: string, revision?: number) {
    if (!canSwitch()) return
    void run(async () => {
      const snapshot = await loadSnapshot(id, revision)
      show(snapshot.input, snapshot)
    })
  }
  async function done(snapshot: Snapshot) {
    show(snapshot.input, snapshot)
    setNotice('Saved “' + snapshot.input.name + '” · Revision ' + snapshot.number)
    await refresh()
  }
  function save(asNew = false) {
    if (!calculated.input || (!asNew && locked)) return
    const input = calculated.input
    const name = asNew
      ? window.prompt('New scenario name', input.name.slice(0, 93) + ' (copy)')?.trim()
      : input.name
    if (!name) return
    if (name.length > 100) {
      setError('Use 100 characters or fewer for the name.')
      return
    }
    void run(async () =>
      done(
        await api<Snapshot>('simulations', {
          input: { ...input, name },
          allocation: rate,
          ...(asNew && rate && loaded
            ? { source: { id: loaded.scenario.id, revision: loaded.number } }
            : {}),
          ...(!asNew && active ? { id: active.id, expectedRevision: loaded.number } : {}),
        }),
      ),
    )
  }
  function duplicate(row: Summary) {
    if (!canSwitch()) return
    void run(async () =>
      done(
        await api<Snapshot>('simulations/' + row.id + '/copy', {
          revision: row.revision,
          name: row.name.slice(0, 93) + ' (copy)',
        }),
      ),
    )
  }
  function archive(row: Summary) {
    if (
      !row.archivedAt &&
      !window.confirm('Archive “' + row.name + '”? All revisions will remain available.')
    )
      return
    void run(async () => {
      await api('simulations/' + row.id + '/archive', {
        expectedRevision: row.revision,
        archive: !row.archivedAt,
      })
      const latest = await loadSnapshot(row.id)
      if (loaded && row.id === active?.id) setLoaded({ ...loaded, scenario: latest.scenario })
      await refresh()
      setNotice(row.archivedAt ? 'Scenario restored.' : 'Scenario archived.')
    })
  }
  function apply(r: Allocation) {
    if ((loaded && !loaded.allocation) || locked) {
      if (!loaded || !canSwitch()) return
      void run(async () => {
        const copy = await api<Snapshot>('simulations/' + loaded.scenario.id + '/copy', {
          revision: loaded.number,
          name: loaded.input.name.slice(0, 87) + ' (revised)',
          allocation: r,
        })
        await done(copy)
        navigate('Monthly')
      })
      return
    }
    selectRate(r)
    rerender((k) => k + 1)
    change({})
    go('Inputs')
    navigate('Monthly')
  }
  return (
    <div className="simulator">
      <div className="sim-title">
        <div>
          <h1>Simulator</h1>
          <p>
            Hypothetical{' '}
            {workspace === 'Monthly' ? 'month' : workspace === 'Annual' ? 'year' : 'configurations'} ·
            USD
          </p>
        </div>
        <div className="actions" hidden={workspace !== 'Monthly'}>
          <button
            className="secondary"
            disabled={busy}
            onClick={() => {
              if (canSwitch()) show(makeBlank(timezone))
            }}
          >
            <Plus size={17} />
            New
          </button>
          {editing && (
            <button
              className="primary"
              disabled={busy || !calculated.input || locked || (!!loaded && !dirty)}
              onClick={() => save()}
            >
              <Save size={17} />
              Save
            </button>
          )}
        </div>
      </div>
      <nav className="fin-nav" aria-label="Simulation workspaces">
        {['Monthly', 'Annual', 'Financial models'].map((k) => (
          <button key={k} aria-pressed={workspace === k} onClick={() => navigate(k)}>
            {k}
            {(k === 'Monthly' ? dirty : k === 'Annual' ? yearDirty : modelDirty) ? (
              <span aria-hidden="true"> •</span>
            ) : null}
          </button>
        ))}
      </nav>
      {visited.has('Financial models') && (
        <div hidden={workspace !== 'Financial models'}>
          <Models
            timezone={timezone}
            models={models}
            refresh={loadModels}
            input={calculated.input}
            apply={apply}
            dirty={markModel}
          />
        </div>
      )}
      {visited.has('Annual') && (
        <div hidden={workspace !== 'Annual'}>
          <AnnualWorkspace items={items} models={models} dirty={markYear} />
        </div>
      )}
      <fieldset hidden={workspace !== 'Monthly'} disabled={busy} className="sim-stack">
        <legend className="sr-only">Simulator workspace</legend>
        <div className="sim-toolbar">
          <div className="switcher">
            {views.map(([label, Icon]) => (
              <button key={label} aria-pressed={view === label} onClick={() => go(label)}>
                <Icon size={17} />
                {label}
                {label === 'Saved' ? ' (' + items.length + ')' : ''}
              </button>
            ))}
          </div>
          <label className="examples">
            <BookOpen size={18} />
            <select
              aria-label="Load example"
              value=""
              onChange={(e) => {
                const v = e.target.value
                if (v && canSwitch()) {
                  show(examples[Number(v)])
                  setNotice('Save to keep a copy of this example.')
                }
              }}
            >
              <option value="" disabled>
                Load example
              </option>
              {examples.map((s, i) => (
                <option key={s.name} value={i}>
                  {s.name}
                </option>
              ))}
            </select>
          </label>
        </div>
        {listError && (
          <p className="error" role="alert">
            {listError}
            <button className="text-btn" onClick={refresh}>
              Retry
            </button>
          </p>
        )}
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
        {notice && (
          <p role="status" className="sim-notice">
            {notice}
          </p>
        )}
        {editing && (
          <>
            <div className="snapshot">
              <span>
                {loaded || view === 'Results' ? d.name : 'New scenario'}{' '}
                {dirty ? '· Unsaved changes' : loaded ? '' : '· Unsaved'}
              </span>
              {loaded && active && (
                <>
                  <label>
                    Revision{' '}
                    <select
                      aria-label="Revision"
                      value={loaded.number}
                      onChange={(e) => open(active.id, Number(e.target.value))}
                    >
                      {Array.from({ length: active.revision }, (_, i) => active.revision - i).map(
                        (n) => (
                          <option key={n}>{n}</option>
                        ),
                      )}
                    </select>
                  </label>
                  <button className="text-btn" disabled={!calculated.input} onClick={() => save(true)}>
                    Save as new
                  </button>
                </>
              )}
            </div>
            {locked && (
              <p className="sim-notice">
                {historical ? 'Historical revision.' : 'Archived scenario.'} Read only. Save as new to
                edit a copy.
              </p>
            )}
            {calculated.error && (
              <p role="alert" className="error">
                {calculated.error}
              </p>
            )}
            <Headline r={results} view={view === 'Inputs' ? () => go('Results') : undefined} />
            <HoursSummary draft={d} />
            {view === 'Inputs' &&
              (loaded && !loaded.allocation ? (
                <section className="panel sim-block">
                  <b>Historical control · v1.0.0 · 10 / 20 / 70</b>
                  <button className="secondary" onClick={() => apply(reference)}>
                    Duplicate into revised model
                  </button>
                </section>
              ) : (
                rate && (
                  <details className="panel sim-block fin-details">
                    <summary>
                      Monthly allocation · {invalidRate(rate) ? 'Check rates' : rateLabel(rate)}
                    </summary>
                    <fieldset disabled={locked}>
                      <RateEditor
                        key={rateKey}
                        r={rate}
                        models={models}
                        change={(r) => {
                          selectRate(r)
                          change({})
                        }}
                      />
                    </fieldset>
                    {loaded?.source && (
                      <small>
                        Source · {items.find((x) => x.id === loaded.source?.id)?.name} r
                        {loaded.source.revision} · {loaded.source.id}
                      </small>
                    )}
                  </details>
                )
              ))}
            {view === 'Inputs' ? (
              <div className="sim-layout">
                <fieldset className="editor" disabled={locked}>
                  <legend className="sr-only">Scenario inputs</legend>
                  <Editor d={d} change={change} r={results} />
                </fieldset>
                <aside className="sim-stack">
                  {results && <Split r={results} view={() => go('Results')} />}
                  <fieldset disabled={locked}>
                    <legend className="sr-only">Planning</legend>
                    <TargetRate value={d.target} r={results} change={(target) => change({ target })} />
                  </fieldset>
                </aside>
              </div>
            ) : results ? (
              <Report input={d} r={results} />
            ) : (
              <button className="secondary" onClick={() => go('Inputs')}>
                Return to inputs
              </button>
            )}
            <div className="sim-end">
              <small>
                Calculation engine v
                {loaded && !dirty ? loaded.engineVersion : rate ? monthlyVersion : engineVersion} ·
                Simulation only
              </small>
              <div className="actions">
                <button
                  className="secondary"
                  onClick={() => go(view === 'Results' ? 'Inputs' : 'Results')}
                >
                  {view === 'Results' ? 'Edit inputs' : 'View results'}
                </button>
                {!locked && (
                  <button
                    className="primary"
                    disabled={!calculated.input || (!!loaded && !dirty)}
                    onClick={() => save()}
                  >
                    Save scenario
                  </button>
                )}
              </div>
            </div>
          </>
        )}
        {view === 'Saved' && (
          <Library items={items} open={open} archive={archive} duplicate={duplicate} />
        )}
        {view === 'Compare' && (
          <>
            <Comparison items={items} />
            <ModelCompare input={calculated.input} models={models} />
          </>
        )}
      </fieldset>
    </div>
  )
}
