import { useState } from 'react'
import { useTime } from './state'

export function ReviewerSettings() {
  const { data, run, busy } = useTime()
  const partners = data.members.filter((p) => p.role === 'PARTNER' && p.status === 'ACTIVE')
  const [hours, set] = useState(data.hours)
  const [saved, show] = useState(false)
  return (
    <section className="panel time-stack time-ui">
      <h2>Time reviewers</h2>
      <p>
        Active managers can independently review the owner’s time. Designate a regular partner to review
        owner time only. Either disables owner self-approval.
      </p>
      <b>
        Eligible reviewers ·{' '}
        {data.members
          .filter((m) => m.reviewer || (m.role === 'MANAGER' && m.status === 'ACTIVE'))
          .map((p) => p.name)
          .join(', ') || 'None'}
      </b>
      {partners.map((m) => (
        <div key={m.id} className="clock-row spread">
          <span>
            {m.name} · {m.reviewer ? 'Designated' : 'Partner'}
          </span>
          <button
            disabled={busy}
            className="secondary"
            onClick={() => {
              if (
                confirm(
                  (m.reviewer ? 'Remove ' : 'Assign ') + m.name + ' as a designated time reviewer?',
                )
              )
                void run({ action: 'assign', userId: m.id, enabled: !m.reviewer })
            }}
          >
            {m.reviewer ? 'Remove reviewer' : 'Assign reviewer'}
          </button>
        </div>
      ))}
      <h3>Working time reminders</h3>
      <p>
        Hours of work in one session, excluding personal pauses. Use increasing whole hours from 1 to
        168.
      </p>
      <div className="time-pair">
        {['Friendly reminder', 'Confirm still working', 'Management review', 'Reconcile clock-out'].map(
          (label, i) => (
            <label key={label}>
              {label}
              <input
                type="number"
                min={1}
                max={168}
                value={hours[i] || ''}
                onChange={(e) => {
                  set(hours.map((v, j) => (j === i ? Number(e.target.value) : v)))
                  show(false)
                }}
              />
            </label>
          ),
        )}
      </div>
      <button
        className="secondary"
        disabled={busy}
        onClick={async () => show(await run({ action: 'hours', hours }))}
      >
        Save reminders
      </button>
      {saved && <p role="status">Reminder hours saved.</p>}
    </section>
  )
}
export function TimeSettings() {
  const { data, me, run, busy } = useTime()
  return (
    <>
      {me.role === 'OWNER' && <ReviewerSettings />}
      <section className="panel time-stack">
        <h2>Work categories</h2>
        <p>
          These describe work. They have no effect on time or compensation. Existing activities keep
          their original labels.
        </p>
        <form
          onSubmit={async (e) => {
            e.preventDefault()
            const form = e.currentTarget
            if (await run({ action: 'category', name: new FormData(form).get('name'), archived: false }))
              form.reset()
          }}
        >
          <label>
            New category
            <input name="name" maxLength={60} required />
          </label>
          <button className="primary" disabled={busy}>
            Create category
          </button>
        </form>
        {data.categories.map((cat) => (
          <div className="clock-row spread" key={cat.id}>
            <b>
              {cat.name} {cat.archived && '· Archived'}
            </b>
            <div className="clock-row">
              {!cat.builtIn && (
                <button
                  className="secondary"
                  disabled={busy}
                  onClick={() => {
                    const name = prompt('Rename category', cat.name)
                    if (name)
                      void run({ action: 'category', name, categoryId: cat.id, archived: cat.archived })
                  }}
                >
                  Rename
                </button>
              )}
              <button
                disabled={busy}
                className="secondary"
                onClick={() => {
                  if (cat.archived || confirm('Archive ' + cat.name + '?'))
                    void run({
                      action: 'category',
                      name: cat.name,
                      categoryId: cat.id,
                      archived: !cat.archived,
                    })
                }}
              >
                {cat.archived ? 'Restore' : 'Archive'}
              </button>
            </div>
          </div>
        ))}
      </section>
    </>
  )
}
