import { Requirements } from '../training/Work'
import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { ArrowDown, ArrowUp, Plus, Trash2 } from 'lucide-react'
import {
  emptySpec,
  spec,
  priorities,
  reviews,
  types,
  instances,
  type Task,
  type Template,
  type Spec,
} from '../../../../packages/shared/tasks'
import { localInstant, zoned } from '../../../../packages/shared/time'
import { recurrence, type Rule } from '../../../../packages/shared/schedule'
import { useTasks } from './common'

function initial(t: Task): Spec {
  const values = Object.fromEntries(Object.keys(spec.shape).map((k) => [k, t[k as keyof Task]]))
  return spec.parse({ ...values, items: t.items.map(({ text, required }) => ({ text, required })) })
}
const labels = {
  Individual: 'Individual · one partner',
  Shared: 'Shared · one team result',
  Shift: 'Shift · once for the roster',
  Each: 'Each · separate copies',
  Available: 'Available · volunteer to claim',
  Ongoing: 'Ongoing responsibility',
}
export function Editor({
  task,
  shiftId,
  template,
}: {
  task?: Task
  shiftId?: string
  template?: Template
}) {
  const { rows, send, templates, when, data, busy } = useTasks(),
    go = useNavigate()
  const { zone } = data
  const [version] = useState(task?.version ?? template?.version)
  const stale = version !== (task?.version ?? template?.version)
  const [d, set] = useState<Spec>(() =>
    task
      ? initial(task)
      : (template?.spec ?? {
          ...emptySpec(data.categories.find((c) => !c.archived)?.id ?? ''),
          ...(shiftId ? { kind: 'Shift', shiftId } : {}),
        }),
  )
  const [save, remember] = useState(false),
    [scope, choose] = useState('One')
  const [repeat, toggle] = useState(!!template?.series),
    [parents, depend] = useState<string[]>(template?.series?.parents ?? [])
  const [rule, change] = useState<Rule>(
    template?.series?.rule ?? { frequency: 'Weekly', days: [], count: 4, until: null, interval: 1 },
  )
  const [error, warn] = useState('')
  const patch = (value: Partial<Spec>) => set({ ...d, ...value })
  const shifts = data.schedule.shifts.filter((s) => s.state === 'Published' || s.id === d.shiftId)
  const people = data.members.filter(
    (m) =>
      m.status === 'ACTIVE' &&
      (!d.shiftId ||
        shifts
          .find((s) => s.id === d.shiftId)
          ?.assignments.some((a) => a.userId === m.id && a.state === 'Claimed')),
  )
  const edit = !!task
  const fixed = task?.state !== 'Draft' && edit ? task.items.length : 0
  const field = (
    key: 'description' | 'requirements' | 'instructions' | 'notes' | 'location',
    label: string,
  ) => (
    <label>
      {label}
      <textarea
        rows={2}
        maxLength={1000}
        value={d[key]}
        onChange={(e) => patch({ [key]: e.target.value })}
      />
    </label>
  )
  const dateField = (key: 'earliest' | 'due' | 'suggested', label: string) => (
    <label>
      {label}
      <input
        type="datetime-local"
        required={key === 'earliest' && repeat}
        value={d[key] ? zoned(d[key]!, zone).toPlainDateTime().toString({ smallestUnit: 'minute' }) : ''}
        onChange={(e) => {
          try {
            patch({ [key]: e.target.value ? localInstant(e.target.value, zone) : null })
            warn('')
          } catch {
            warn('Choose a valid unambiguous local time.')
          }
        }}
      />
    </label>
  )
  const move = (i: number, j: number) => {
    const copy = [...d.items]
    ;[copy[i], copy[j]] = [copy[j], copy[i]]
    patch({ items: copy })
  }
  const toggleId = (list: string[], id: string) =>
    list.includes(id) ? list.filter((k) => k !== id) : [...list, id]
  const submit = async (publish: boolean) => {
    if (stale) {
      warn('This responsibility changed. Reopen it to check the latest details.')
      return
    }
    warn('')
    const series = repeat ? { rule, parents } : undefined
    if (!spec.safeParse(d).success || (repeat && !recurrence.safeParse(rule).success)) {
      warn('Check the title, capacity, steps and repeat interval.')
      return
    }
    const ok = await send(
      task
        ? { op: 'edit', id: task.id, version, data: d, scope }
        : template
          ? { op: 'template', id: template.id, version, data: d, series: series ?? null }
          : { op: 'create', data: d, publish, save, series },
    )
    if (ok)
      go(
        task
          ? '/tasks/item/' + task.id
          : template
            ? '/tasks/manage'
            : !publish
              ? '/tasks/manage?drafts'
              : d.shiftId
                ? '/tasks/shift/' + d.shiftId
                : '/tasks/team',
      )
  }
  let preview = ''
  if (repeat && d.earliest)
    try {
      const dates = instances(d, rule, zone, template?.cursor)
      preview =
        dates.rows.length +
        ' occurrences · ' +
        dates.rows
          .slice(0, 3)
          .map((v) => when(v.spec.earliest!))
          .join(' · ') +
        (dates.skipped.length ? ' · Skipped ' + dates.skipped.join(', ') : '')
    } catch {
      preview = 'Check the selected weekdays and starting date.'
    }
  const library = templates.filter((t) => t.kind === 'Library')
  return (
    <section className="panel time-stack">
      <h2>{edit ? 'Edit task' : template ? 'Update template' : 'Create task'}</h2>
      <p>Published responsibilities are visible to the team. Dates use {zone}.</p>
      {!edit && !template && library.length > 0 && (
        <label>
          Start from template
          <select
            value=""
            onChange={(e) => {
              const v = library.find((t) => t.id === e.target.value)
              if (v) set({ ...v.spec, ...(shiftId ? { shiftId } : {}) })
            }}
          >
            <option value="">Choose a template</option>
            {library.map((t) => (
              <option key={t.id} value={t.id}>
                {t.spec.title}
              </option>
            ))}
          </select>
        </label>
      )}
      <form
        onSubmit={(e) => {
          e.preventDefault()
          void submit(true)
        }}
      >
        <label>
          Task title
          <input
            required
            maxLength={120}
            value={d.title}
            onChange={(e) => patch({ title: e.target.value })}
          />
        </label>
        <div className="time-pair">
          <label>
            Work category
            <select value={d.categoryId} onChange={(e) => patch({ categoryId: e.target.value })}>
              {data.categories
                .filter((c) => !c.archived || c.id === d.categoryId)
                .map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
            </select>
          </label>
          <label>
            Responsibility type
            <select
              disabled={edit}
              value={d.kind}
              onChange={(e) => patch({ kind: e.target.value as Spec['kind'], people: [] })}
            >
              {types.map((k) => (
                <option value={k} key={k}>
                  {labels[k]}
                </option>
              ))}
            </select>
          </label>
        </div>
        <label>
          Shift occurrence
          <select
            disabled={edit}
            required={d.kind === 'Shift'}
            value={d.shiftId ?? ''}
            onChange={(e) => patch({ shiftId: e.target.value || null, people: [] })}
          >
            <option value="">Independent of a shift</option>
            {shifts.map((s) => (
              <option value={s.id} key={s.id}>
                {s.title} · {when(s.start)}
              </option>
            ))}
          </select>
        </label>
        {d.kind === 'Each' && d.shiftId ? (
          <p>One separate task per shift participant, including later claimants.</p>
        ) : (
          d.kind !== 'Shift' &&
          (d.kind !== 'Available' || edit) && (
            <fieldset>
              <legend>Assigned partners · first selection is primary</legend>
              {people.map((m) => (
                <label key={m.id} className="tick">
                  <input
                    type={d.kind === 'Individual' ? 'radio' : 'checkbox'}
                    name="partners"
                    checked={d.people.includes(m.id)}
                    onChange={() =>
                      patch({ people: d.kind === 'Individual' ? [m.id] : toggleId(d.people, m.id) })
                    }
                  />
                  {m.name}
                  {d.people[0] === m.id ? ' · Primary' : ''}
                </label>
              ))}
              {!people.length && <p>Choose a shift with active claimants.</p>}
            </fieldset>
          )
        )}
        {['Available', 'Shared', 'Shift'].includes(d.kind) && (
          <label>
            Staffing capacity
            <input
              type="number"
              min={1}
              max={500}
              value={d.capacity}
              onChange={(e) => patch({ capacity: +e.target.value })}
            />
          </label>
        )}
        <div className="time-pair">
          <label>
            Priority
            <select
              value={d.priority}
              onChange={(e) => patch({ priority: e.target.value as Spec['priority'] })}
            >
              {priorities.map((v) => (
                <option key={v}>{v}</option>
              ))}
            </select>
          </label>
          <label>
            Completion verification
            <select
              value={d.review}
              onChange={(e) => patch({ review: e.target.value as Spec['review'] })}
            >
              {reviews.map((v) => (
                <option key={v}>{v}</option>
              ))}
            </select>
          </label>
        </div>
        <label className="tick">
          <input
            type="checkbox"
            checked={d.required}
            onChange={() => patch({ required: !d.required })}
          />
          Required responsibility
        </label>
        <details className="task-fold">
          <summary>Instructions, timing and location</summary>
          <div className="time-stack">
            {field('description', 'Description')}
            {field('location', 'Location')}
            {field('instructions', 'Instructions')}
            {field('requirements', 'Completion requirements')}
            {field('notes', 'Confidential management notes')}
            <div className="time-pair">
              {dateField('suggested', 'Suggested completion')}
              <label>
                Estimated minutes · information only
                <input
                  type="number"
                  min={0}
                  max={100000}
                  value={d.minutes}
                  onChange={(e) => patch({ minutes: +e.target.value })}
                />
              </label>
            </div>
            <label className="tick">
              <input
                type="checkbox"
                checked={d.exclusive}
                onChange={() => patch({ exclusive: !d.exclusive })}
              />
              Prevent overlapping exclusive task windows
            </label>
          </div>
        </details>
        <div className="time-pair">
          {dateField('earliest', 'Available from')}
          {dateField('due', 'Due by')}
        </div>
        <Requirements
          locked={!!task && task.state !== 'Draft'}
          d={d}
          patch={patch}
          steps={(items) => patch({ items: [...d.items, ...items] })}
        />
        <details className="task-fold">
          <summary>Checklist · {d.items.length} steps</summary>
          {d.items.map((v, i) => (
            <div className="task-slice" key={i}>
              <label>
                Step {i + 1}
                <input
                  required
                  disabled={i < fixed}
                  maxLength={120}
                  value={v.text}
                  onChange={(e) =>
                    patch({
                      items: d.items.map((s, j) => (i === j ? { ...v, text: e.target.value } : s)),
                    })
                  }
                />
              </label>
              <div className="task-row">
                <label className="tick">
                  <input
                    type="checkbox"
                    disabled={i < fixed}
                    checked={v.required}
                    onChange={() =>
                      patch({
                        items: d.items.map((s, j) => (i === j ? { ...v, required: !v.required } : s)),
                      })
                    }
                  />
                  Required
                </label>
                <button
                  type="button"
                  className="icon-button"
                  disabled={i <= fixed}
                  aria-label="Move up"
                  onClick={() => move(i, i - 1)}
                >
                  <ArrowUp size={16} />
                </button>
                <button
                  type="button"
                  className="icon-button"
                  disabled={i < fixed || i === d.items.length - 1}
                  aria-label="Move down"
                  onClick={() => move(i, i + 1)}
                >
                  <ArrowDown size={16} />
                </button>
                <button
                  type="button"
                  className="icon-button"
                  aria-label="Remove step"
                  disabled={i < fixed || i < (task?.items.length ?? 0)}
                  onClick={() => patch({ items: d.items.filter((_, j) => j !== i) })}
                >
                  <Trash2 size={16} />
                </button>
              </div>
            </div>
          ))}
          <button
            className="secondary"
            type="button"
            disabled={d.items.length >= 60}
            onClick={() => patch({ items: [...d.items, { text: '', required: true }] })}
          >
            <Plus size={16} /> Add step
          </button>
        </details>
        {!edit && !repeat && (
          <details className="task-fold">
            <summary>Prerequisites · {d.priors.length} selected</summary>
            {rows
              .filter((r) => r.state !== 'Draft' && !r.archivedAt)
              .map((r) => (
                <label className="tick" key={r.id}>
                  <input
                    type="checkbox"
                    checked={d.priors.includes(r.id)}
                    onChange={() => patch({ priors: toggleId(d.priors, r.id) })}
                  />
                  {r.title} · {r.state}
                </label>
              ))}
          </details>
        )}
        {!edit && !template && (
          <>
            <label className="tick">
              <input type="checkbox" checked={save} onChange={() => remember(!save)} />
              Also save a reusable template
            </label>
            {!d.shiftId && d.kind !== 'Each' && (
              <label className="tick">
                <input
                  type="checkbox"
                  checked={repeat}
                  onChange={() => {
                    toggle(!repeat)
                    patch({ priors: [] })
                  }}
                />
                Repeat on a calendar
              </label>
            )}
          </>
        )}
        {repeat && (
          <div className="time-block time-stack">
            <label>
              Frequency
              <select
                value={rule.frequency}
                onChange={(e) => change({ ...rule, frequency: e.target.value as Rule['frequency'] })}
              >
                {recurrence.shape.frequency.options.map((v) => (
                  <option key={v}>{v}</option>
                ))}
              </select>
            </label>
            {rule.frequency === 'Selected weekdays' && (
              <div className="task-row">
                {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((v, i) => (
                  <label className="tick" key={v}>
                    <input
                      type="checkbox"
                      checked={rule.days.includes(i + 1)}
                      onChange={() =>
                        change({
                          ...rule,
                          days: rule.days.includes(i + 1)
                            ? rule.days.filter((j) => j !== i + 1)
                            : [...rule.days, i + 1],
                        })
                      }
                    />
                    {v}
                  </label>
                ))}
              </div>
            )}
            <div className="time-pair">
              <label>
                Interval
                <input
                  type="number"
                  min={1}
                  max={52}
                  value={rule.interval}
                  onChange={(e) => change({ ...rule, interval: +e.target.value })}
                />
              </label>
              <label>
                Occurrences · blank for ongoing
                <input
                  type="number"
                  min={1}
                  max={1000}
                  value={rule.count ?? ''}
                  onChange={(e) => change({ ...rule, count: +e.target.value || null })}
                />
              </label>
            </div>
            <label>
              Last date
              <input
                type="date"
                value={rule.until ?? ''}
                onChange={(e) => change({ ...rule, until: e.target.value || null })}
              />
            </label>
            <b>Prerequisite series on matching dates</b>
            {templates
              .filter((v) => v.kind === 'Series' && v.id !== template?.id)
              .map((v) => (
                <label className="tick" key={v.id}>
                  <input
                    type="checkbox"
                    checked={parents.includes(v.id)}
                    onChange={() => depend(toggleId(parents, v.id))}
                  />
                  {v.spec.title}
                </label>
              ))}
            <p>Set Available from above. Up to 60 dates per batch. {preview}</p>
          </div>
        )}
        {task?.templateId &&
          templates.some((v) => v.id === task.templateId && v.kind === 'Series') &&
          task.ordinal !== null && (
            <label>
              Apply changes to
              <select value={scope} onChange={(e) => choose(e.target.value)}>
                <option value="One">This occurrence</option>
                <option value="Following">This and following untouched future dates</option>
                <option value="Future">All untouched future instances</option>
              </select>
            </label>
          )}
        {stale && <p role="alert">The saved version changed. Reopen before editing.</p>}
        {error && <p role="alert">{error}</p>}
        <div className="task-row">
          <button className="primary" disabled={busy || stale}>
            {edit || template ? 'Save changes' : 'Publish task'}
          </button>
          {!edit && !template && !repeat && d.kind !== 'Each' && (
            <button type="button" disabled={busy} className="secondary" onClick={() => submit(false)}>
              Save draft
            </button>
          )}
        </div>
      </form>
    </section>
  )
}
