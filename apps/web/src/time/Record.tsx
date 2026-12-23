import { useState } from 'react'
import { Link } from 'react-router-dom'
import { ChevronDown } from 'lucide-react'
import {
  concerns,
  totals,
  duration,
  openRequest,
  type Concern,
  type Entry,
  type Proposal,
  type Span,
} from '../../../../packages/shared/time'
import { lengthOf, refOf, stamp, statusOf, Stats, useTime } from './state'
import { Activities, Summary } from './Clock'

function Dates({ span, zone }: { span: Span; zone: string }) {
  return (
    <div>
      <p>
        {stamp(span.start, zone)} – {span.end ? stamp(span.end, zone) : 'In progress'}
      </p>
      {span.pauses.map((p, i) => (
        <p key={i}>
          Pause {i + 1} · {stamp(p.start, zone)} – {p.end ? stamp(p.end, zone) : 'Now'}
        </p>
      ))}
    </div>
  )
}
function Review({ row, q }: { row: Entry; q: Proposal }) {
  const { data, run, busy, me } = useTime()
  const [text, set] = useState('')
  const pending = openRequest(q)
  const blocked = q.overlap
    ? totals(
        [
          ...data.entries.filter(
            (r) => r.id !== row.id && r.userId === row.userId && (r.state === 'Accepted' || !r.end),
          ),
          { ...row, ...q.proposed, state: 'Needs review' },
        ],
        { from: q.proposed.start, until: q.proposed.end! },
        data.now,
      )
    : null
  const answer = q.state === 'Clarification' && q.actorId === me.id
  const submit = (decision: string, override = false) => {
    if (
      override &&
      !confirm(
        'No independent reviewer is available. Approve your own time? All active partners will see this override and justification.',
      )
    )
      return
    if (!override && decision === 'Accepted' && !confirm('Accept these hours and update participation?'))
      return
    void run({
      action: 'decision',
      ...refOf(row),
      requestId: q.id,
      step: q.decisions.length,
      decision,
      reason: text,
      override,
    }).then((ok) => {
      if (ok) set('')
    })
  }
  const choice = q.canDecide && q.state === 'Pending'
  return (
    <div className="time-block time-stack">
      <h3>
        {q.kind} · {q.state}
      </h3>
      <p>
        Submitted by {q.actor} · {stamp(q.at, data.zone)}
      </p>
      {q.reason && <p>{q.reason}</p>}
      <div className="time-pair">
        {[q.original, q.proposed].map((t, i) => (
          <div key={i}>
            <b>
              {i ? 'Proposed' : 'Recorded'} · {lengthOf(i && q.kind === 'Voiding' ? 0 : t.net)}
            </b>
            <Dates span={t} zone={data.zone} />
            {t.summary && <p>{t.summary}</p>}
          </div>
        ))}
      </div>
      <strong className="time-delta">
        Adjustment {q.adjustment > 0 ? '+' : ''}
        {lengthOf(q.adjustment)}
      </strong>
      {q.overlap && (
        <p className="error">
          Overlapping time. Correct this entry or reject the request. Acceptance is blocked.
          {blocked && (
            <>
              <br />
              Proposed work outside conflict · {lengthOf(blocked.pending)}. Conflicting work ·{' '}
              {lengthOf(blocked.conflicting)}.
              {blocked.conflicts.get(row.id)?.map((w) => (
                <span key={w.from}>
                  <br />
                  {stamp(w.from, data.zone)} – {stamp(w.until, data.zone)}
                </span>
              ))}
              {!blocked.conflicting && ' The sessions still share clock time during a pause.'}
            </>
          )}
        </p>
      )}
      {q.decisions.map((d, i) => (
        <div className="time-tip" key={i}>
          <b>
            {d.override ? 'Owner override · independent review unavailable' : d.action} · {d.actor}
          </b>
          <p>
            {stamp(d.at, data.zone)} {d.reason}
          </p>
          {d.change && <p>Previous reviewer change · {d.change}</p>}
        </div>
      ))}
      {pending && q.waiting && !q.canOverride && (
        <p>
          Waiting for an eligible independent reviewer. The requester and the person whose time is
          affected cannot approve this.
        </p>
      )}
      {pending && (choice || answer || q.canOverride) && (
        <>
          {q.canOverride && (
            <p>
              Independent review unavailable. Your justification and decision will be visible to all
              active partners.
            </p>
          )}
          <label>
            {answer
              ? 'Clarification'
              : q.canOverride
                ? 'Public override justification'
                : 'Review explanation'}
            <textarea
              value={text}
              onChange={(e) => set(e.target.value)}
              maxLength={1000}
              placeholder={choice ? 'Required to reject or ask for clarification' : 'Required'}
            />
          </label>
          <div className="clock-row">
            {answer && (
              <button
                disabled={busy || !text.trim()}
                className="primary"
                onClick={() => submit('Response')}
              >
                Send clarification
              </button>
            )}
            {choice && (
              <>
                <button
                  disabled={busy || q.overlap}
                  className="primary"
                  onClick={() => submit('Accepted')}
                >
                  Accept
                </button>
                <button
                  disabled={busy || !text.trim()}
                  className="secondary"
                  onClick={() => submit('Clarification')}
                >
                  Request clarification
                </button>
                <button
                  disabled={busy || !text.trim()}
                  className="secondary"
                  onClick={() => submit('Rejected')}
                >
                  Reject
                </button>
              </>
            )}
            {q.canOverride && (
              <button
                className="primary"
                disabled={busy || !text.trim() || q.overlap}
                onClick={() => submit('Accepted', true)}
              >
                Use owner override
              </button>
            )}
          </div>
        </>
      )}
    </div>
  )
}
function Discussion({ row, d }: { row: Entry; d?: Concern }) {
  const { data, run, busy } = useTime()
  const [concern, choose] = useState<string>(concerns[0])
  const [reason, set] = useState('')
  const send = async (decision: string) => {
    const ok = await run({
      ...refOf(row),
      reason,
      ...(d ? { action: 'discuss', disputeId: d.id, decision } : { action: 'dispute', concern }),
    })
    if (ok) set('')
  }
  return (
    <div className="time-block time-stack">
      {d ? (
        <>
          <h3>
            {d.concern} · {d.state}
          </h3>
          <small>
            Reported by {d.reporter} · Session version {d.version}
          </small>
          {d.messages.map((m, i) => (
            <p key={i}>
              <b>
                {m.action} · {m.actor}
              </b>{' '}
              · {stamp(m.at, data.zone)}
              <br />
              {m.text}
            </p>
          ))}
        </>
      ) : (
        <label>
          Concern
          <select value={concern} onChange={(e) => choose(e.target.value)}>
            {concerns.map((t) => (
              <option key={t}>{t}</option>
            ))}
          </select>
        </label>
      )}
      {d?.state !== 'Resolved' && (
        <>
          <p>
            This is shared with the person affected, the reporter and eligible reviewers. Accepted hours
            stay in place. Any adjustment needs a separate reviewed correction or void.
          </p>
          <label>
            {d ? 'Response or resolution' : 'Explain the concern'}
            <textarea maxLength={1000} value={reason} onChange={(e) => set(e.target.value)} />
          </label>
          <div className="clock-row">
            {(d
              ? ['Additional information', ...(d.canResolve ? ['Under review', 'Resolved'] : [])]
              : ['Submit concern']
            ).map((a) => (
              <button
                key={a}
                className="secondary"
                disabled={busy || !reason.trim()}
                onClick={() => send(a)}
              >
                {a === 'Resolved' ? 'Resolve concern' : a === 'Under review' ? 'Start review' : a}
              </button>
            ))}
          </div>
        </>
      )}
    </div>
  )
}
function Overlaps({ row, now }: { row: Entry; now: number }) {
  const { data } = useTime()
  if (!row.end || !['Summary required', 'Needs review'].includes(row.state)) return null
  const intervals = totals(
    data.entries.filter((r) => r.userId === row.userId),
    { from: row.start, until: row.end },
    now,
  ).conflicts.get(row.id)
  if (!intervals) return null
  const conflict = intervals.reduce((v, r) => v + r.until - r.from, 0)
  return (
    <div className="time-block">
      <b>
        {lengthOf(duration(row, now).net - conflict)} pending · {lengthOf(conflict)} already counted
      </b>
      {intervals.map((i) => (
        <p key={i.from}>
          Conflict · {stamp(i.from, data.zone)} – {stamp(i.until, data.zone)}
        </p>
      ))}
      <p>
        The complete submission is saved. Review the overlapping records and correct the times. No part
        is approved here.
      </p>
    </div>
  )
}
export function RecordCard({ row, now, opened = false }: { row: Entry; now: number; opened?: boolean }) {
  const { me, person, data } = useTime()
  const own = row.userId === me.id
  const [expanded, toggle] = useState(opened)
  const pending = row.requests.find(openRequest)
  const disputed = row.disputes.some((d) => d.state !== 'Resolved')
  return (
    <article className="panel time-record">
      <button className="time-open" aria-expanded={expanded} onClick={() => toggle(!expanded)}>
        <div>
          <b>
            {person(row.userId).name} · {lengthOf(duration(row, now).net)}
          </b>
          <p>
            {stamp(row.start, data.zone)} · {row.method}
          </p>
          <div className="clock-row">
            <span className="time-status">{statusOf(row)}</span>
            {row.flag && <b>{row.flag}</b>}
            {pending && (
              <small>
                {pending.kind} · {pending.state}
                {pending.overlap ? ' · Overlap' : ''}
              </small>
            )}
            {disputed && <b>Disputed</b>}
          </div>
        </div>
        <ChevronDown size={20} />
      </button>
      {expanded && (
        <div className="time-stack">
          {row.link && (
            <div className="time-tip">
              <b>
                {row.link.assignmentId
                  ? (data.schedule.shifts.find((s) =>
                      s.assignments.some((a) => a.id === row.link!.assignmentId),
                    )?.title ?? 'Scheduled work')
                  : 'Unscheduled work'}
              </b>
              {row.link.variance}
              {row.link.marker && <p>Provisional ending · {stamp(row.link.marker, data.zone)}</p>}
              {row.link.extension && <p>Extension · {row.link.extension}</p>}
            </div>
          )}
          <Stats row={row} now={now} />
          <Overlaps row={row} now={now} />
          <Dates span={row} zone={data.zone} />
          <p>
            Recorded by {row.author} · Version {row.version}
          </p>
          {row.summary && (
            <div>
              <b>Work summary</b>
              <p>{row.summary}</p>
            </div>
          )}
          {row.activities.map((a) => (
            <div key={a.id}>
              <b>
                {a.done ? 'Completed' : 'Listed'} · {a.label}
              </b>
              <p>{a.text}</p>
              {a.notes && <small>Private · {a.notes}</small>}
            </div>
          ))}
          {row.events.length > 0 && (
            <details>
              <summary>Clock history</summary>
              {row.events.map((e, i) => (
                <p key={i}>
                  {stamp(e.at, data.zone)} · {e.action} {e.note && '· Private note · ' + e.note}
                </p>
              ))}
            </details>
          )}
          {own && row.state === 'Summary required' && (
            <>
              <Activities row={row} />
              <Summary row={row} key={row.version} />
            </>
          )}
          {row.canEdit &&
            row.end !== null &&
            row.state !== 'Voided' &&
            (!pending || own || pending.actorId === me.id) && (
              <Link className="secondary" to={'/time/correct/' + row.id}>
                Request correction or void
              </Link>
            )}
          {row.requests.map((q) => (
            <Review key={q.id} row={row} q={q} />
          ))}
          {row.disputes.map((d) => (
            <Discussion key={d.id} row={row} d={d} />
          ))}
          {(row.state === 'Accepted' || (own && row.end !== null)) && (
            <details>
              <summary>Flag time or dispute a decision</summary>
              <Discussion row={row} />
            </details>
          )}
        </div>
      )}
    </article>
  )
}
