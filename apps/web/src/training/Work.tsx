import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useLearn, Choice, choices, Text, Toggle, Checks, Ref, list } from './common'
import {
  type Access,
  type Position,
  type Gate,
  unrestricted,
  vacant,
  procedureSteps,
  modes,
} from '../../../../packages/shared/learning'
import type { Shift } from '../../../../packages/shared/schedule'
type Fields = { access?: Access; procedure?: string; capacity: number }
export function Requirements({
  d,
  patch,
  steps,
  locked,
}: {
  d: Fields
  locked?: boolean
  patch: (v: Partial<Fields>) => void
  steps?: (v: { text: string; required: boolean }[]) => void
}) {
  const { current, data, find } = useLearn(),
    a = d.access ?? unrestricted()
  const set = (v: Partial<Access>) => patch({ access: { ...a, ...v } })
  const skills = current
    .filter((v) => v.kind === 'Qualification')
    .map((v) => [v.itemId, v.data.title] as [string, string])
  const rules = (
    v: Pick<Access, 'required' | 'any' | 'preferred'>,
    update: (patch: Partial<typeof v>) => void,
  ) => (
    <>
      <Checks
        label="All required"
        options={skills}
        value={v.required}
        change={(required) => update({ required })}
      />
      <Checks
        label="Any one required"
        options={skills}
        value={v.any}
        change={(any) => update({ any })}
      />
      <Checks
        label="Preferred only"
        options={skills}
        value={v.preferred}
        change={(preferred) => update({ preferred })}
      />
    </>
  )
  const procedure = d.procedure && find(d.procedure)
  return (
    <details className="learn-fold">
      <summary>Procedure and operational requirements</summary>
      <div className="time-stack">
        {locked ? (
          d.procedure ? (
            <Ref id={d.procedure} />
          ) : (
            <p>Published work retains its original instructions.</p>
          )
        ) : (
          <Choice
            label="Operating instructions"
            value={d.procedure ?? ''}
            change={(v) => patch({ procedure: v || undefined })}
            options={[
              ['', 'No linked procedure'],
              ...current
                .filter((v) => v.kind === 'Procedure' && !v.data.restricted)
                .map((v) => [v.id, v.data.title + ' · v' + v.number] as [string, string]),
            ]}
          />
        )}
        {!locked && procedure && steps && (
          <button
            type="button"
            className="secondary"
            onClick={() => steps(procedureSteps(procedure.data))}
          >
            Copy checks and steps into checklist
          </button>
        )}
        <p>
          Leave ordinary work unrestricted. Apply each necessary requirement to the specific duty it
          covers.
        </p>
        <Text label="Operational reason" value={a.reason} change={(reason) => set({ reason })} />
        <Toggle
          label="Require validity throughout work"
          value={a.whole}
          change={(whole) => set({ whole })}
        />
        <b>All positions</b>
        {rules(a, set)}
        {a.positions.map((p) => {
          const update = (v: Partial<Position>) =>
            set({ positions: a.positions.map((r) => (p === r ? { ...p, ...v } : r)) })
          return (
            <section className="learn-well time-stack" key={p.slot}>
              <b>Position {p.slot}</b>
              <Text label="Responsibility" short value={p.label} change={(label) => update({ label })} />
              {rules(p, update)}
              <Choice
                label="Position type"
                options={choices(modes)}
                value={p.mode}
                change={(v) =>
                  update({
                    mode: v as Position['mode'],
                    ...(v === 'Independent'
                      ? { supervisor: null, supervisorSkill: null, objective: '', checks: [] }
                      : {}),
                  })
                }
              />
              {p.mode !== 'Independent' && (
                <>
                  <Choice
                    label="Supervisor"
                    options={[
                      ['', 'Choose partner'],
                      ...data.members
                        .filter((m) => m.status === 'ACTIVE')
                        .map((m) => [m.id, m.name] as [string, string]),
                    ]}
                    value={p.supervisor ?? ''}
                    change={(id) => update({ supervisor: id || null })}
                  />
                  <Choice
                    label="Supervisor qualification"
                    options={[['', 'Choose qualification'], ...skills]}
                    value={p.supervisorSkill ?? ''}
                    change={(id) => update({ supervisorSkill: id || null })}
                  />
                  <Text
                    label="Learning objective"
                    value={p.objective}
                    change={(objective) => update({ objective })}
                  />
                  <label>
                    Observation criteria, one per line
                    <textarea
                      defaultValue={p.checks.join('\n')}
                      onChange={(e) => update({ checks: list(e.target.value) })}
                    />
                  </label>
                </>
              )}
              <button
                type="button"
                className="text-btn"
                onClick={() => set({ positions: a.positions.filter((r) => p !== r) })}
              >
                Remove position requirements
              </button>
            </section>
          )
        })}
        <Choice
          label="Configure a position"
          value=""
          options={[
            ['', 'Select position'],
            ...Array.from({ length: Math.min(d.capacity, 500) }, (_, i) => i + 1)
              .filter((i) => !a.positions.some((p) => p.slot === i))
              .map((i) => [String(i), 'Position ' + i] as [string, string]),
          ]}
          change={(n) => n && set({ positions: [...a.positions, vacant(+n)] })}
        />
        {d.access && (
          <button type="button" className="text-btn" onClick={() => patch({ access: undefined })}>
            Clear qualification requirements
          </button>
        )}
      </div>
    </details>
  )
}
function Evaluation({ p, g, id }: { p: Position; g: Gate; id: string }) {
  const { send, name, busy } = useLearn(),
    [text, set] = useState(''),
    [practice, more] = useState(''),
    [checks, choose] = useState<string[]>([])
  return (
    <details className="learn-fold">
      <summary>Record observation · {name(g.trainee!)}</summary>
      <Checks
        label="Observed"
        value={checks}
        change={choose}
        options={p.checks.map((s, i) => [String(i), s])}
      />
      <Text label="Feedback" value={text} change={set} />
      <Text label="Further practice" value={practice} change={more} />
      {[true, false].map((passed) => (
        <button
          key={String(passed)}
          type="button"
          className="secondary"
          disabled={
            busy || !text.trim() || (passed ? checks.length !== p.checks.length : !practice.trim())
          }
          onClick={async () => {
            if (
              await send({
                op: 'evaluate',
                work: id,
                user: g.trainee,
                slot: g.slot,
                text,
                checks: p.checks.map((_, i) => checks.includes(String(i))),
                passed,
                practice,
              })
            ) {
              set('')
              more('')
              choose([])
            }
          }}
        >
          {passed ? 'Confirm demonstration' : 'Request practice'}
        </button>
      ))}
    </details>
  )
}
export function WorkInfo({
  d,
  slot,
  pick,
  selectOnly,
}: {
  d: Fields & { id: string; categories?: string[]; categoryId?: string; templateId?: string | null }
  slot?: number
  pick?: (n: number) => void
  selectOnly?: boolean
}) {
  const { me, gates, current, name, admin } = useLearn(),
    rows = gates[d.id] ?? [],
    open = rows.filter((g) => g.open && g.allowed)
  const related = current.filter((v) =>
    v.data.work.some(
      (id) => id === d.id || id === d.categoryId || id === d.templateId || d.categories?.includes(id),
    ),
  )
  const a = d.access
  return (
    <>
      {!selectOnly && (
        <>
          {d.procedure && <Ref id={d.procedure} />}
          {related.map((v) => (
            <Ref key={v.id} id={v.id} />
          ))}
          {a && (
            <div className="learn-well time-stack">
              <b>Operational requirements</b>
              <p>{a.reason}</p>
              <small>{a.whole ? 'Valid throughout the assignment' : 'Valid at start'}</small>
              {rows.map((g) => {
                const p = a.positions.find((p) => p.slot === g.slot)
                return (
                  <section key={g.slot}>
                    <strong>
                      {g.label} · {g.mode}
                    </strong>
                    <p>
                      {g.mine ? 'Your position' : g.open ? 'Open' : 'Staffed'} ·{' '}
                      {g.allowed ? 'Qualifications met' : g.messages.join(' · ')}
                    </p>
                    {g.preferred.length > 0 && <small>Optional · {g.preferred.join(', ')}</small>}
                    {admin && g.affected && <b>Assignment needs review</b>}
                    {[a, p].map(
                      (rule, i) =>
                        rule && (
                          <div key={i}>
                            {rule.required.length > 0 && (
                              <>
                                <small>Required</small>
                                {rule.required.map((id) => (
                                  <Ref key={id} id={id} />
                                ))}
                              </>
                            )}
                            {rule.any.length > 0 && (
                              <>
                                <small>One of</small>
                                {rule.any.map((id) => (
                                  <Ref key={id} id={id} />
                                ))}
                              </>
                            )}
                          </div>
                        ),
                    )}
                    {p?.supervisor && (
                      <p>
                        Supervisor · {name(p.supervisor)} · {p.objective}
                      </p>
                    )}
                    {p?.supervisor === me.id && g.trainee && <Evaluation p={p} g={g} id={d.id} />}
                  </section>
                )
              })}
              {rows.some((r) => !r.allowed) && (
                <Link className="learn-link" to={d.categoryId ? '/tasks/available' : '/schedule'}>
                  Browse other work
                </Link>
              )}
            </div>
          )}
        </>
      )}
      {pick && open.length > 0 && !rows.some((g) => g.mine) && (
        <Choice
          label="Choose position"
          value={String(open.find((g) => g.slot === slot)?.slot ?? open[0].slot)}
          change={(v) => pick(+v)}
          options={open.map((g) => [String(g.slot), g.label + ' · ' + g.mode])}
        />
      )}
    </>
  )
}
export function Reopen({ s, submit }: { s: Shift; submit: (v: object) => Promise<boolean> }) {
  const { restoration, data, name, busy } = useLearn(),
    rows = restoration[s.id] ?? []
  const [mode, select] = useState('None'),
    [ids, set] = useState<string[]>([]),
    [reason, explain] = useState('')
  const reopen = () =>
    submit({
      op: 'reopen',
      id: s.id,
      version: s.version,
      restoration: {
        mode,
        ids: mode === 'Selected' ? ids : [],
        versions: Object.fromEntries(rows.map((r) => [r.id, r.version])),
        reason,
      },
    })
  if (!rows.length)
    return (
      <button className="secondary" disabled={busy} onClick={reopen}>
        Reopen shift
      </button>
    )
  return (
    <details className="learn-fold">
      <summary>Reopen shift · Review responsibilities</summary>
      <div className="time-stack">
        <p>
          Reopening keeps the previous history. Claims and handovers stay closed. Review staffing before
          work resumes.
        </p>
        <Choice
          label="Restore responsibilities"
          value={mode}
          change={select}
          options={[
            ['None', 'Reopen shift only'],
            ['All', 'All cancelled with this shift'],
            ['Selected', 'Select individual responsibilities'],
          ]}
        />
        {rows.map((r) => {
          const t = data.tasks.rows.find((t) => t.id === r.id)
          return (
            <section className="learn-well" key={r.id}>
              <b>
                {t?.title ?? 'Historical task'} · {r.state}
              </b>
              <p>{r.reason}</p>
              {mode === 'Selected' && r.reason !== 'Protected' && (
                <Toggle
                  label={'Restore ' + t?.title}
                  value={ids.includes(r.id)}
                  change={(v) => set(v ? [...ids, r.id] : ids.filter((i) => i !== r.id))}
                />
              )}
              {r.original.length > 0 && <p>Previously assigned · {r.original.map(name).join(', ')}</p>}
              {t && (
                <>
                  <p>
                    Steps · {t.items.filter((i) => i.at).length} of {t.items.length} · Dependencies ·{' '}
                    {t.priors.length} · Handovers ·{' '}
                    {t.records.filter((x) => x.kind === 'Handover').length}
                  </p>
                  {t.items.map((i) => (
                    <p key={i.id}>
                      {i.workerId ? 'Done by ' + name(i.workerId) : 'Outstanding'} · {i.text}
                    </p>
                  ))}
                  {t.priors.map((id) => {
                    const prior = data.tasks.rows.find((v) => v.id === id)
                    return (
                      <p key={id}>
                        Requires {prior?.title} · {prior?.state ?? 'Review required'}
                      </p>
                    )
                  })}
                  {t.records
                    .filter((r) => r.kind === 'Handover')
                    .map((r) => (
                      <p key={r.id}>
                        Handover · {r.state} · {r.text}
                      </p>
                    ))}
                  {t.access &&
                    [
                      ...new Set(
                        [t.access, ...t.access.positions].flatMap((a) => [...a.required, ...a.any]),
                      ),
                    ].map((id) => <Ref id={id} key={id} />)}
                  {t.access && <p>{t.access.reason}</p>}
                  <Link className="learn-link" to={'/tasks/item/' + t.id}>
                    Review task history
                  </Link>
                </>
              )}
              {r.issues.map((m) => (
                <p key={m}>{m}</p>
              ))}
            </section>
          )
        })}
        <Text label="Reason (required for independent cancellations)" value={reason} change={explain} />
        <button
          className="primary"
          disabled={busy || (mode === 'Selected' && !ids.length)}
          onClick={reopen}
        >
          Confirm reopening
        </button>
      </div>
    </details>
  )
}
