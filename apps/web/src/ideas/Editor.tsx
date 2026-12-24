import { useState, useEffect } from 'react'
import { Link, useSearchParams, useNavigate } from 'react-router-dom'
import {
  ongoing,
  fields,
  prices,
  content,
  decimal,
  estimate,
  type Content,
  type Idea,
  type Details,
} from '../../../../packages/shared/ideas'
import { Text, Choice, Checks, Ref } from '../training/common'
import { useIdeas, view } from './common'
const keys = <T extends object>(o: T) => Object.keys(o) as (keyof T)[]
export function Estimate({ d }: { d: Content }) {
  const e = estimate(d)
  return (
    <div className="learn-well time-stack">
      <h3>Estimate only</h3>
      <p>
        Revenue is additional money coming in. Savings reduce existing expenses. Neither is guaranteed.
        Enter 0 for a known zero and leave unknowns blank.
      </p>
      {e ? (
        <>
          <div className="idea-stats">
            <span>
              Monthly change<b>${decimal(e.monthly)}</b>
            </span>
            <span>
              Annual before initial cost<b>${decimal(e.annual)}</b>
            </span>
            <span>
              Year one after initial cost
              <b>{e.firstYear === null ? 'Unknown' : '$' + decimal(e.firstYear)}</b>
            </span>
            <span>
              Simple payback
              <b>{e.payback === null ? 'Not calculable' : decimal(e.payback) + ' months'}</b>
            </span>
          </div>
          <small>
            Monthly change is revenue plus savings less operating expenses. Payback divides initial cost
            by positive monthly change.
          </small>
        </>
      ) : (
        <small>Monthly expense, revenue and savings are needed to estimate the change.</small>
      )}
      <small>
        Additional partner hours · {d.hours || 'Unknown'}. Hours are separate from cash expenses. No
        funds move or rules change here.
      </small>
    </div>
  )
}
export function Body({ d, proposal }: { d: Details; proposal: boolean }) {
  const { data } = useIdeas()
  return (
    <div className="time-stack">
      <p>{d.summary}</p>
      {!!d.prompt && (
        <small>
          {d.templateName} · {d.prompt}
        </small>
      )}
      {keys(fields).map((k) =>
        d[k] ? (
          <div key={k}>
            <b>{fields[k]}</b>
            <p>{d[k]}</p>
          </div>
        ) : null,
      )}
      {keys(prices).map((k) =>
        d[k] ? (
          <span key={k}>
            {prices[k]} · {k === 'hours' ? '' : '$'}
            {d[k]}
          </span>
        ) : null,
      )}
      {proposal && keys(prices).some((k) => d[k]) && <Estimate d={d} />}
      {d.tasks.map((id) => (
        <Link key={id} className="learn-link" to={'/tasks/item/' + id}>
          Task · {data.tasks.rows.find((t) => t.id === id)?.title}
        </Link>
      ))}
      {d.materials.map((id) => (
        <Ref key={id} id={id} />
      ))}
      {d.categories.map((id) => (
        <span key={id}>Work · {data.categories.find((c) => c.id === id)?.name}</span>
      ))}
      {d.shifts.map((id) => {
        const t = data.schedule.templates.find((t) => t.id === id)
        return t ? (
          <Link className="learn-link" key={id} to={'/schedule/template/' + id}>
            Shift template · {t.data.title}
          </Link>
        ) : (
          <small key={id}>Management shift template</small>
        )
      })}
    </div>
  )
}
export function Editor({ i, proposal }: { i?: Idea; proposal: boolean }) {
  const { options, send, data, learning, work, taskOptions, admin, busy } = useIdeas(i),
    go = useNavigate(),
    [q] = useSearchParams()
  const [base] = useState(i),
    [d, set] = useState<Content>(() => {
      if (i) {
        const { categoryName, templateName, prompt, ...v } = i.history[0].data
        return v
      }
      const task = q.get('task'),
        material = q.get('material')
      return content.parse({
        tasks: task && taskOptions.some(([id]) => id === task) ? [task] : [],
        materials: material && learning.some((v) => v.id === material) ? [material] : [],
      })
    })
  const [dirty, touch] = useState(false),
    [text, explain] = useState(''),
    [error, warn] = useState('')
  useEffect(() => {
    if (!dirty) return
    const unload = (e: BeforeUnloadEvent) => e.preventDefault()
    const leave = (e: MouseEvent) => {
      if ((e.target as Element)?.closest('a') && !confirm('Discard unsaved changes?')) {
        e.preventDefault()
        e.stopPropagation()
      }
    }
    window.addEventListener('beforeunload', unload)
    document.addEventListener('click', leave, true)
    return () => {
      window.removeEventListener('beforeunload', unload)
      document.removeEventListener('click', leave, true)
    }
  }, [dirty])
  function change<K extends keyof Content>(k: K, value: Content[K]) {
    touch(true)
    set({ ...d, [k]: value })
  }
  const picker = (k: 'category' | 'template', label: string) => (
    <Choice
      label={label}
      value={d[k]}
      change={(v) => change(k, v)}
      options={[
        ['', 'None'],
        ...options
          .filter((o) => o.kind.toLowerCase() === k && (!o.archived || o.id === d[k]))
          .map((o) => [o.id, o.name] as [string, string]),
      ]}
    />
  )
  const edit = (k: keyof typeof fields) => (
    <Text key={k} label={fields[k]} value={d[k]} change={(v) => change(k, v)} />
  )
  const money = (k: keyof typeof prices) => (
    <label key={k}>
      {prices[k]}
      {k !== 'hours' ? ' ($)' : ''}
      <input
        value={d[k]}
        placeholder="Unknown"
        inputMode="decimal"
        onChange={(e) => change(k, e.target.value)}
      />
    </label>
  )
  const kind = proposal ? 'Proposal' : 'Suggestion',
    stale = i?.version !== base?.version || (!!i?.submittedAt && !ongoing(i))
  async function save(publish: boolean) {
    if (!content.safeParse(d).success) {
      warn(
        'Check amounts and hours. Use nonnegative numbers with up to two decimals, without commas or currency symbols.',
      )
      return
    }
    if (
      await send({ op: 'Save', kind, id: base?.id, version: base?.version ?? 0, text, data: d, publish })
    ) {
      touch(false)
      go((i ? view(i.id) : '/ideas/mine') + (publish ? '?submitted=1' : '?saved=1'), { replace: true })
    }
  }
  return (
    <article className="panel time-stack">
      <h2>
        {i ? 'Edit' : 'New'} {kind.toLowerCase()}
      </h2>
      <p>
        Submissions show your name to the team. Keep personal details and private conversations out of
        shared records.
      </p>
      {proposal && (
        <>
          {picker('template', 'Proposal template')}
          <p>{options.find((o) => o.id === d.template)?.prompt}</p>
        </>
      )}
      <Text label="Title" short value={d.title} change={(v) => change('title', v)} />
      <Text
        label={proposal ? 'Executive summary' : 'Description'}
        value={d.summary}
        change={(v) => change('summary', v)}
      />
      {picker('category', 'Category (optional)')}
      <details className="learn-fold">
        <summary>{proposal ? 'Opportunity, solution and impact' : 'More details (optional)'}</summary>
        <div className="time-stack">
          {keys(fields).slice(0, 6).map(edit)}
          {!proposal && money('initial')}
          {proposal && keys(fields).slice(6, 14).map(edit)}
        </div>
      </details>
      {proposal && (
        <details className="learn-fold">
          <summary>Financial assumptions and partner hours</summary>
          <div className="learn-fields">{keys(prices).map(money)}</div>
          <Estimate d={d} />
        </details>
      )}
      <details className="learn-fold">
        <summary>Work and internal references</summary>
        {edit('references')}
        <Checks
          label="Related tasks"
          value={d.tasks}
          change={(v) => change('tasks', v)}
          options={taskOptions}
        />
        <Checks
          label="Knowledge, courses and qualifications"
          value={d.materials}
          change={(v) => change('materials', v)}
          options={learning.map((v) => [v.id, v.kind + ' · ' + v.data.title])}
        />
        <Checks
          label="Work categories"
          value={d.categories}
          change={(v) => change('categories', v)}
          options={work}
        />
        {admin && (
          <Checks
            label="Shift templates"
            value={d.shifts}
            change={(v) => change('shifts', v)}
            options={data.schedule.templates.map((t) => [t.id, t.data.title])}
          />
        )}
      </details>
      {i?.submittedAt && (
        <Text
          label="What changed?"
          value={text}
          change={(v) => {
            touch(true)
            explain(v)
          }}
        />
      )}
      {stale && (
        <p role="alert">
          This submission changed or is frozen. Copy any unsaved changes and reopen the editor to
          compare.
        </p>
      )}
      {error && <p role="alert">{error}</p>}
      <div className="clock-row">
        <button
          className="primary"
          disabled={
            busy || stale || !d.title.trim() || !d.summary.trim() || (!!i?.submittedAt && !text.trim())
          }
          onClick={() => save(true)}
        >
          {i?.submittedAt ? 'Publish revision' : 'Submit ' + kind.toLowerCase()}
        </button>
        {!i?.submittedAt && (
          <button className="secondary" disabled={busy || stale} onClick={() => save(false)}>
            Save private draft
          </button>
        )}
        <Link className="text-btn" to={i ? view(i.id) : '/ideas'}>
          Cancel
        </Link>
      </div>
    </article>
  )
}
