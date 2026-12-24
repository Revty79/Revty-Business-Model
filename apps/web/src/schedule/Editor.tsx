import { Requirements } from '../training/Work'
import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { dayOf, hour, localInstant, zoned } from '../../../../packages/shared/time'
import {
  definition,
  generate,
  move,
  validate,
  modes,
  intersects,
  type Rule,
  type Definition,
  type Shift,
  type ScheduleData,
} from '../../../../packages/shared/schedule'
import { detailsOf, local, useSchedule, fmt, ref } from './base'
import { lengthOf } from '../time/state'

const weekdays = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
export function Checks<T extends number | string>({
  items,
  values,
  set,
}: {
  items: [T, string][]
  values: T[]
  set: (values: T[]) => void
}) {
  return (
    <div className="clock-row">
      {items.map(([v, label]) => (
        <label className="tick" key={v}>
          <input
            type="checkbox"
            checked={values.includes(v)}
            onChange={() => set(values.includes(v) ? values.filter((o) => o !== v) : [...values, v])}
          />
          {label}
        </label>
      ))}
    </div>
  )
}
export function Days({ values, set }: { values: number[]; set: (v: number[]) => void }) {
  return <Checks values={values} set={set} items={weekdays.map((d, i) => [i + 1, d])} />
}
export function Categories({ values, set }: { values: string[]; set: (v: string[]) => void }) {
  const { data } = useSchedule()
  return (
    <Checks
      values={values}
      set={set}
      items={data.categories
        .filter((c) => !c.archived || values.includes(c.id))
        .map((c) => [c.id, c.name + (c.archived ? ' (archived)' : '')])}
    />
  )
}
type Props = {
  s?: Shift
  base?: Definition
  recurring?: boolean
  propose?: boolean
  request?: ScheduleData['proposals'][number]
}
export function Editor({ s, base, recurring, propose, request }: Props) {
  const { zone, now, send, busy, shifts, data } = useSchedule()
  const go = useNavigate()
  const [initial] = useState(() => {
    const start = localInstant(
      dayOf(+zoned(now, zone).add({ days: 1 }).epochMilliseconds, zone) + 'T09:00',
      zone,
    )
    const orig = s ? detailsOf(s) : (base ?? request?.data)
    if (orig) {
      if (!s && !request)
        try {
          return move(
            orig,
            Math.max(
              1,
              zoned(orig.start, zone).toPlainDate().until(zoned(start, zone).toPlainDate()).days,
            ),
            zone,
          )
        } catch {
          return orig
        }
      return orig
    }
    return {
      title: '',
      description: '',
      responsibilities: '',
      instructions: '',
      equipment: '',
      notes: '',
      location: '',
      mode: 'On-site',
      categories: data.categories
        .filter((o) => !o.archived)
        .slice(0, 1)
        .map((o) => o.id),
      minimum: 1,
      capacity: 1,
      flexible: false,
      start,
      end: start + 4 * hour,
      opens: null,
      deadline: null,
    } satisfies Definition
  })
  const [d, set] = useState<Definition>(initial)
  const update = (patch: Partial<Definition>) => set({ ...d, ...patch })
  const [dates, change] = useState({
    start: local(initial.start, zone),
    end: local(initial.end, zone),
    opens: initial.opens ? local(initial.opens, zone) : '',
    deadline: initial.deadline ? local(initial.deadline, zone) : '',
  })
  const [repeat, toggle] = useState(!!recurring),
    [rule, recur] = useState<Rule>({
      frequency: 'Weekly',
      count: 4,
      days: [zoned(d.start, zone).dayOfWeek],
      interval: 1,
      until: null,
    })
  const [ending, finish] = useState('Count'),
    [scope, select] = useState('One'),
    [text, explain] = useState('')
  const [fold, choose] = useState<'earlier' | 'later'>('earlier')
  const field = (
    k:
      'title' | 'description' | 'responsibilities' | 'instructions' | 'equipment' | 'notes' | 'location',
    label: string,
  ) => {
    const props = {
      value: d[k],
      required: k === 'responsibilities',
      onChange: (e: { target: { value: string } }) => update({ [k]: e.target.value }),
    }
    return (
      <label>
        {label}
        {k === 'title' || k === 'location' ? (
          <input {...props} required={k === 'title' && !propose} maxLength={120} />
        ) : (
          <textarea {...props} maxLength={1000} />
        )}
      </label>
    )
  }
  const [duties, plan] = useState<
    { title: string; required: boolean; every: boolean; library?: string }[]
  >([])
  const when = (k: keyof typeof dates, label: string) => (
    <label>
      {label}
      <input
        type="datetime-local"
        required={k === 'start' || k === 'end'}
        value={dates[k]}
        onChange={(e) => change({ ...dates, [k]: e.target.value })}
      />
    </label>
  )
  let value = d,
    error = '',
    list: { data: Definition; ordinal: number }[] = [],
    skipped: string[] = []
  try {
    const parse = (v: string) => localInstant(v, zone, fold)
    value = {
      ...d,
      title: propose && !d.title ? 'Additional work' : d.title,
      start: parse(dates.start),
      end: parse(dates.end),
      opens: dates.opens ? parse(dates.opens) : null,
      deadline: dates.deadline ? parse(dates.deadline) : null,
    }
    const batch = repeat
      ? generate(value, rule, zone)
      : { shifts: [{ data: value, ordinal: 0 }], skipped: [] }
    list = batch.shifts
    skipped = batch.skipped
    error = list.map((o) => validate(o.data)).find(Boolean) ?? ''
    if (!list.length || value.start <= now) error = 'Choose future dates.'
    if (ending === 'Date' && !rule.until && repeat) error = 'Choose an ending date.'
    if (value.deadline && value.deadline <= now) error = 'Deadline must be in the future.'
    if (s && s.assignments.filter((a) => a.state === 'Claimed').length > value.capacity)
      error = 'Existing claims exceed capacity.'
  } catch (e) {
    error =
      e instanceof Error && e.message.startsWith('Include')
        ? e.message
        : 'Check the local dates and times, including clock changes.'
  }
  const submit = async (op: string) => {
    const command = propose
      ? { op: 'propose', data: value, benefit: text }
      : request
        ? { op: 'respond', ...ref(request), decision: 'Modify', data: value, text }
        : s
          ? { op: 'edit', ...ref(s), scope, data: value }
          : {
              op: op === 'template' ? 'template' : 'create',
              data: value,
              publish: op === 'publish',
              duties: op === 'template' ? undefined : duties,
              rule: repeat && op !== 'template' ? rule : undefined,
            }
    if (
      await send(
        command,
        propose
          ? 'Additional work requested'
          : request
            ? 'Changes sent for confirmation'
            : op === 'template'
              ? 'Template saved'
              : s
                ? 'Shift updated'
                : op === 'publish'
                  ? 'Published to the team'
                  : 'Draft saved',
      )
    )
      go(propose || request ? '/schedule/requests' : '/schedule/manage')
  }
  const disabled = busy || !!error || !definition.safeParse(value).success
  const simple = propose || request
  return (
    <section className="panel time-stack">
      <h2>
        {propose
          ? 'Propose additional work'
          : request
            ? 'Suggest changes'
            : s
              ? 'Edit shift'
              : base
                ? 'New shift from copy'
                : 'Create Shift'}
      </h2>
      <p>
        {zone} ·{' '}
        {simple
          ? 'This request creates no working time.'
          : 'Only partners who choose to claim will be scheduled.'}
      </p>
      <form
        onSubmit={(e) => {
          e.preventDefault()
          void submit(s ? 'edit' : 'publish')
        }}
      >
        {!s && !propose && !request && (
          <details>
            <summary>Shift responsibilities · {duties.length}</summary>
            <p>Each published occurrence gets its own tasks. Individual instances follow the roster.</p>
            {duties.map((d, i) => {
              const change = (v: Partial<typeof d>) =>
                plan(duties.map((old, j) => (i === j ? { ...old, ...v } : old)))
              return (
                <div className="time-block time-stack" key={i}>
                  <label>
                    Task template
                    <select
                      value={d.library ?? ''}
                      onChange={(e) =>
                        change({
                          library: e.target.value || undefined,
                          title:
                            data.tasks.templates.find((v) => v.id === e.target.value)?.spec.title ??
                            d.title,
                        })
                      }
                    >
                      <option value="">Custom task</option>
                      {data.tasks.templates
                        .filter((v) => v.kind === 'Library')
                        .map((v) => (
                          <option key={v.id} value={v.id}>
                            {v.spec.title}
                          </option>
                        ))}
                    </select>
                  </label>
                  <label>
                    Responsibility title
                    <input
                      required
                      maxLength={120}
                      value={d.title}
                      onChange={(e) => change({ title: e.target.value })}
                    />
                  </label>
                  <label className="tick">
                    <input
                      type="checkbox"
                      checked={d.required}
                      onChange={() => change({ required: !d.required })}
                    />
                    Required
                  </label>
                  <label className="tick">
                    <input
                      type="checkbox"
                      checked={d.every}
                      onChange={() => change({ every: !d.every })}
                    />
                    Each partner completes a separate copy
                  </label>
                  <button
                    type="button"
                    className="text-btn"
                    onClick={() => plan(duties.filter((v) => v !== d))}
                  >
                    Remove responsibility
                  </button>
                </div>
              )
            })}
            <button
              disabled={duties.length >= 8}
              className="secondary"
              type="button"
              onClick={() => plan([...duties, { title: '', required: true, every: false }])}
            >
              Add responsibility
            </button>
          </details>
        )}
        {field('title', propose ? 'Suggested title (optional)' : 'Shift title')}
        <div className="time-pair">
          {when('start', 'Shift start')}
          {when('end', 'Shift end')}
        </div>
        <details>
          <summary>Repeated time at a clock change</summary>
          <label>
            Use occurrence
            <select value={fold} onChange={(e) => choose(e.target.value as typeof fold)}>
              <option>earlier</option>
              <option>later</option>
            </select>
          </label>
        </details>
        <div className="time-pair">
          {field('location', 'Work location')}
          <label>
            Work setting
            <select
              value={d.mode}
              onChange={(e) => update({ mode: e.target.value as Definition['mode'] })}
            >
              {modes.map((m) => (
                <option key={m}>{m}</option>
              ))}
            </select>
          </label>
        </div>
        <fieldset>
          <legend>Work categories</legend>
          <Categories values={d.categories} set={(categories) => update({ categories })} />
        </fieldset>
        {field('responsibilities', 'Responsibilities')}
        {!propose && <Requirements d={d} patch={update} />}
        <div className="time-pair">
          <label>
            Minimum desired
            <input
              type="number"
              required
              min={0}
              max={500}
              value={d.minimum}
              onChange={(e) => update({ minimum: +e.target.value })}
            />
          </label>
          <label>
            Positions (maximum)
            <input
              type="number"
              required
              min={1}
              max={500}
              value={d.capacity || ''}
              onChange={(e) => update({ capacity: +e.target.value })}
            />
          </label>
        </div>
        {!simple && (
          <>
            <label className="tick">
              <input
                type="checkbox"
                checked={d.flexible}
                onChange={() => update({ flexible: !d.flexible })}
              />
              Flexible work within this window
            </label>
            <details>
              <summary>Description, instructions & requirements</summary>
              <div className="time-stack">
                {field('description', 'Description')}
                {field('instructions', 'Instructions')}
                {field('equipment', 'Equipment')}
                {field('notes', 'Team-visible notes')}
              </div>
            </details>
            <details open={!!dates.opens || !!dates.deadline || undefined}>
              <summary>Claim window</summary>
              <div className="time-pair">
                {when('opens', 'Open claims (default now)')}
                {when('deadline', 'Claim deadline (default shift end)')}
              </div>
            </details>
            {s ? (
              s.seriesId && (
                <label>
                  Apply edits to
                  <select value={scope} onChange={(e) => select(e.target.value)}>
                    <option value="One">Only this occurrence</option>
                    <option value="Following">This and following occurrences</option>
                    <option value="Series">Entire eligible future series</option>
                  </select>
                </label>
              )
            ) : (
              <label className="tick">
                <input type="checkbox" checked={repeat} onChange={() => toggle(!repeat)} />
                Repeat this shift
              </label>
            )}
            {repeat && (
              <div className="time-block time-stack">
                <div className="time-pair">
                  <label>
                    Frequency
                    <select
                      value={rule.frequency}
                      onChange={(e) =>
                        recur({ ...rule, frequency: e.target.value as Rule['frequency'] })
                      }
                    >
                      {['Daily', 'Weekly', 'Selected weekdays', 'Every other week', 'Monthly'].map(
                        (v) => (
                          <option key={v}>{v}</option>
                        ),
                      )}
                    </select>
                  </label>
                  <label>
                    Interval (cycles)
                    <input
                      type="number"
                      min={1}
                      max={52}
                      required
                      value={rule.interval || ''}
                      onChange={(e) => recur({ ...rule, interval: +e.target.value })}
                    />
                  </label>
                </div>
                {rule.frequency === 'Selected weekdays' && (
                  <Days values={rule.days} set={(days) => recur({ ...rule, days })} />
                )}
                <div className="time-pair">
                  <label>
                    Repeat until
                    <select
                      value={ending}
                      onChange={(e) => {
                        finish(e.target.value)
                        recur({ ...rule, count: e.target.value === 'Count' ? 4 : null, until: null })
                      }}
                    >
                      {['Count', 'Date', 'Ongoing'].map((v) => (
                        <option key={v}>{v}</option>
                      ))}
                    </select>
                  </label>
                  {ending === 'Count' ? (
                    <label>
                      Occurrences
                      <input
                        type="number"
                        required
                        min={1}
                        max={1000}
                        value={rule.count || ''}
                        onChange={(e) => recur({ ...rule, count: +e.target.value })}
                      />
                    </label>
                  ) : ending === 'Date' ? (
                    <label>
                      Ending date
                      <input
                        required
                        type="date"
                        value={rule.until ?? ''}
                        onChange={(e) => recur({ ...rule, until: e.target.value })}
                      />
                    </label>
                  ) : null}
                </div>
                <p>Up to 60 dates at a time. Extend the series in management.</p>
              </div>
            )}
          </>
        )}
        {simple && (
          <label>
            {request ? 'Explain the proposed change' : 'How will this work help?'}
            <textarea required maxLength={1000} value={text} onChange={(e) => explain(e.target.value)} />
          </label>
        )}
        <div className="time-tip">
          <b>
            Preview · {list.length} {list.length === 1 ? 'shift' : 'shifts'}
          </b>
          {error && <p>{error}</p>}
          {skipped.length > 0 && <p>Skipped at a clock change · {skipped.join(', ')}</p>}
          <div className="occurrences">
            {list.map(({ data: o, ordinal }, i) => (
              <p key={ordinal}>
                {fmt(o.start, zone)} – {fmt(o.end, zone)} · {lengthOf(o.end - o.start)}
                {shifts.some((q) => q.id !== s?.id && q.state !== 'Cancelled' && intersects(o, q)) ||
                (i > 0 && intersects(o, list[i - 1].data))
                  ? ' · Overlaps another shift. Check coverage.'
                  : ''}
              </p>
            ))}
          </div>
        </div>
        <div className="clock-row">
          <button className="primary" disabled={disabled}>
            {propose
              ? 'Send request'
              : request
                ? 'Request confirmation'
                : s
                  ? 'Save changes'
                  : repeat
                    ? 'Publish series'
                    : 'Publish shift'}
          </button>
          {!simple && !s && (
            <>
              <button
                type="button"
                className="secondary"
                disabled={disabled}
                onClick={() => submit('draft')}
              >
                Save draft
              </button>
              <button
                type="button"
                className="secondary"
                disabled={disabled}
                onClick={() => submit('template')}
              >
                Save as template
              </button>
            </>
          )}
        </div>
      </form>
    </section>
  )
}
