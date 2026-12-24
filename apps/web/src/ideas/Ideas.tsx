import { useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { ArrowRight, MessagesSquare, Lightbulb, FileText } from 'lucide-react'
import { Choice, choices, Text, Toggle } from '../training/common'
import { dayOf } from '../../../../packages/shared/time'
import {
  activeBallot,
  approved,
  decisions,
  implemented,
  invitation,
  latest,
  ongoing,
  type Idea,
} from '../../../../packages/shared/ideas'
import { useIdeas, view } from './common'
import { Detail } from './Detail'
import { Editor } from './Editor'
import './ideas.css'
const sections: Record<string, string> = {
  suggestions: 'Suggestions',
  proposals: 'Business proposals',
  discussion: 'Open discussions',
  votes: 'Advisory votes',
  decisions: 'Decisions',
  implementation: 'Implementation',
  outcomes: 'Historical outcomes',
  mine: 'My contributions',
  manage: 'Management review',
}
function Settings() {
  const { send, options, busy } = useIdeas()
  const [kind, choose] = useState('Category'),
    [id, select] = useState(''),
    [name, set] = useState(''),
    [prompt, edit] = useState('')
  const o = options.find((o) => o.id === id)
  function load(id: string) {
    const v = options.find((o) => o.id === id)
    select(id)
    set(v?.name ?? '')
    edit(v?.prompt ?? '')
  }
  async function save(archived: boolean) {
    if (await send({ op: 'Option', kind, id: o?.id, name, prompt, version: o?.version ?? 0, archived }))
      load('')
  }
  return (
    <details className="panel time-stack">
      <summary>Categories and proposal templates</summary>
      <Choice
        label="Configure"
        value={kind}
        change={(v) => {
          choose(v)
          load('')
        }}
        options={choices(['Category', 'Template'])}
      />
      <Choice
        label="Existing entry"
        value={id}
        change={load}
        options={[
          ['', 'Create new'],
          ...options
            .filter((v) => v.kind === kind)
            .map((v) => [v.id, v.name + (v.archived ? ' · Archived' : '')] as [string, string]),
        ]}
      />
      <Text label="Name" short value={name} change={set} />
      {kind === 'Template' && <Text label="Guidance for authors" value={prompt} change={edit} />}
      <div className="clock-row">
        <button
          className="secondary"
          disabled={busy || !name.trim()}
          onClick={() => save(!!o?.archived)}
        >
          Save {kind.toLowerCase()}
        </button>
        {o && (
          <button
            className="secondary"
            disabled={busy || !name.trim()}
            onClick={() => save(!o.archived)}
          >
            {o.archived ? 'Restore' : 'Archive'}
          </button>
        )}
      </div>
    </details>
  )
}
function Card({ i, tab }: { i: Idea; tab: string }) {
  const { name, when, me } = useIdeas(),
    v = i.history[0],
    decision = latest(i, 'Decision'),
    outcome = latest(i, 'Outcome'),
    ballot = activeBallot(i)
  const reports = i.events.filter(
    (e) => e.kind === 'Report' && !i.events.some((r) => r.data.report === e.id),
  )
  return (
    <article className="panel time-stack learn-card">
      <div className="clock-row spread">
        <span className="learn-kind">
          {i.kind === 'Suggestion' ? <Lightbulb size={18} /> : <FileText size={18} />}
          {i.kind} · v{v.number}
        </span>
        <small>{i.state}</small>
      </div>
      <h3>
        <Link to={view(i.id)}>{v.data.title || 'Untitled draft'}</Link>
      </h3>
      <small>
        {name(i.authorId)} · {when(i.submittedAt ?? i.createdAt)}
      </small>
      {invitation(i, me.id) === 'Invited' && <b>Invitation to contribute</b>}
      {tab === 'manage' && !!reports.length && <b>Report awaiting review</b>}
      <p className="idea-summary">{v.data.summary}</p>
      {ballot && (
        <b>
          {ballot.state} · {ballot.title}
        </b>
      )}
      {decision && (
        <div className="learn-well">
          Owner · {decision.data.decision}
          <p className="idea-summary">{decision.text}</p>
        </div>
      )}
      {outcome && <small>Reported outcome · {outcome.data.result}</small>}
      <div className="clock-row spread">
        <Link className="learn-link" to={view(i.id)}>
          View record <ArrowRight size={17} />
        </Link>
        {i.roomId && (
          <Link className="learn-link" to={'/messages/' + i.roomId}>
            <MessagesSquare size={17} />
            Discussion
          </Link>
        )}
      </div>
    </article>
  )
}
function Register({ tab, id }: { tab: string; id?: string }) {
  const { rows, me, admin, data, options, names, enabled, send, name } = useIdeas()
  const [f, set] = useState<Record<string, string>>({})
  const bind = (k: string) => ({
    value: f[k] ?? '',
    change: (value: string) => set({ ...f, [k]: value }),
  })
  const filter = (k: string, label: string, values: [string, string][]) => (
    <Choice label={label} {...bind(k)} options={[['', 'All'], ...values]} />
  )
  const responsible = (r: Idea, user: string) =>
    r.authorId === user ||
    r.events.some((e) => e.scope === 'Team' && (e.actorId === user || e.data.user === user))
  const dates = (r: Idea) =>
    tab === 'decisions'
      ? r.events
          .filter((e) => e.kind === 'Decision' && (!f.decision || e.data.decision === f.decision))
          .map((e) => e.at)
      : [r.submittedAt ?? r.createdAt]
  function match(r: Idea) {
    if (tab === 'mine') return responsible(r, me.id)
    if (!r.submittedAt) return false
    switch (tab) {
      case 'suggestions':
        return r.kind === 'Suggestion'
      case 'proposals':
        return r.kind === 'Proposal'
      case 'discussion':
        return !['Archived', 'Withdrawn', 'Closed'].includes(r.state)
      case 'votes':
        return r.ballots.length > 0
      case 'decisions':
        return !!latest(r, 'Decision')
      case 'implementation':
        return !!latest(r, 'Plan') || approved.includes(r.state)
      case 'outcomes':
        return !!latest(r, 'Outcome')
      case 'person':
        return !!id && responsible(r, id)
      case 'manage':
        return admin
    }
  }
  const visible = rows
    .filter((r) => {
      const d = r.history[0].data
      return (
        match(r) &&
        (!f.search ||
          [d.title, d.summary, d.problem, d.solution, name(r.authorId)]
            .join(' ')
            .toLowerCase()
            .includes(f.search.toLowerCase())) &&
        (!f.category || d.category === f.category) &&
        (!f.template || d.template === f.template) &&
        (!f.status || r.state === f.status) &&
        (!f.author || r.authorId === f.author) &&
        (!f.decision || r.events.some((e) => e.data.decision === f.decision)) &&
        (!f.stage || r.state === f.stage) &&
        (!f.type || r.kind === f.type) &&
        dates(r).some((at) => {
          const day = dayOf(at, data.zone)
          return (!f.from || day >= f.from) && (!f.until || day <= f.until)
        })
      )
    })
    .sort((a, b) =>
      tab === 'votes'
        ? Number(!!activeBallot(b)) - Number(!!activeBallot(a))
        : Math.max(...dates(b)) - Math.max(...dates(a)),
    )
  return (
    <>
      {tab === 'manage' && admin && <Settings />}
      {tab === 'mine' && (
        <section className="panel time-stack">
          <Toggle
            label="Receive idea and decision notifications"
            value={enabled}
            change={(enabled) => send({ op: 'Preference', enabled })}
          />
          <small>
            Accepted responsibilities still receive operational updates. Discussion alerts follow
            messaging preferences.
          </small>
        </section>
      )}
      <section className="panel time-stack">
        <h2>
          {tab === 'person' && id ? name(id) + ' · contributions' : sections[tab]} · {visible.length}
        </h2>
        {tab === 'votes' && (
          <p>
            Voting is voluntary and confidential. Results appear after closing. The owner decides
            separately.
          </p>
        )}
        {tab === 'manage' && (
          <p>
            {visible.filter(ongoing).length} pending · Review reports and recommendations inside each
            record.
          </p>
        )}
        <label>
          Search
          <input
            type="search"
            value={f.search ?? ''}
            onChange={(e) => bind('search').change(e.target.value)}
            placeholder="Title, topic or author"
          />
        </label>
        <details className="learn-fold">
          <summary>Filters and dates</summary>
          <div className="learn-fields">
            {filter('type', 'Record type', choices(['Proposal', 'Suggestion']))}
            {filter(
              'category',
              'Category',
              options.filter((o) => o.kind === 'Category').map((o) => [o.id, o.name]),
            )}
            {filter(
              'template',
              'Proposal type',
              options.filter((o) => o.kind === 'Template').map((o) => [o.id, o.name]),
            )}
            {filter('status', 'Status', choices([...new Set(rows.map((i) => i.state))].sort()))}
            {filter('author', 'Author', Object.entries(names))}
            {filter('decision', 'Owner decision', choices(decisions))}
            {filter(
              'stage',
              'Implementation status',
              choices([...approved, ...implemented, 'Closed', 'Archived']),
            )}
            {['from', 'until'].map((k) => (
              <label key={k}>
                {tab === 'decisions' ? 'Decision' : 'Submission'} {k}
                <input type="date" value={f[k] ?? ''} onChange={(e) => bind(k).change(e.target.value)} />
              </label>
            ))}
          </div>
          <button className="text-btn" onClick={() => set({})}>
            Clear filters
          </button>
        </details>
      </section>
      {visible.length ? (
        <div className="learn-cards">
          {visible.map((i) => (
            <Card key={i.id} i={i} tab={tab} />
          ))}
        </div>
      ) : (
        <p className="panel">No matching records here.</p>
      )}
    </>
  )
}
export default function Ideas() {
  const { tab = 'suggestions', id } = useParams(),
    { rows, me, admin } = useIdeas(),
    go = useNavigate(),
    [q] = useSearchParams()
  const i = rows.find((v) => v.id === id),
    menu = Object.entries(sections).filter(([k]) => admin || k !== 'manage')
  return (
    <div className="page time-ui learn-page idea-page">
      <div className="clock-row spread">
        <h1>Ideas &amp; Decisions</h1>
        {['new', 'view', 'edit'].includes(tab) ? (
          <Link className="text-btn" to="/ideas/mine">
            My contributions
          </Link>
        ) : (
          <div className="clock-row">
            <Link className="primary" to="/ideas/new/Suggestion">
              New suggestion
            </Link>
            <Link className="secondary" to="/ideas/new/Proposal">
              New proposal
            </Link>
          </div>
        )}
      </div>
      <nav aria-label="Idea sections" className="learn-nav">
        {menu.map(([k, t]) => (
          <Link key={k} to={'/ideas/' + k} aria-current={k === tab ? 'page' : undefined}>
            {t}
          </Link>
        ))}
      </nav>
      <select
        aria-label="Idea sections"
        className="learn-mobile"
        value={sections[tab] ? tab : ''}
        onChange={(e) => go('/ideas/' + e.target.value)}
      >
        <option value="" disabled>
          Idea sections
        </option>
        {menu.map(([k, t]) => (
          <option key={k} value={k}>
            {t}
          </option>
        ))}
      </select>
      <div key={tab + id} className="time-stack">
        {q.has('saved') && <p role="status">Private draft saved.</p>}
        {q.has('submitted') && <p role="status">Submitted to the team under your name.</p>}
        {tab === 'new' ? (
          <Editor proposal={id === 'Proposal'} />
        ) : tab === 'edit' && i && (i.authorId === me.id || invitation(i, me.id) === 'Joined') ? (
          <Editor i={i} proposal={i.kind === 'Proposal'} />
        ) : tab === 'view' && i ? (
          <Detail i={i} />
        ) : menu.some(([k]) => k === tab) || tab === 'person' ? (
          <Register tab={tab} id={id} />
        ) : (
          <p>Record unavailable.</p>
        )}
      </div>
    </div>
  )
}
