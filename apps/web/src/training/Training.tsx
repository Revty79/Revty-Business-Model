import { Peers } from './Peers'
import { useState } from 'react'
import { Link, useParams, useNavigate } from 'react-router-dom'
import { BookOpen, FileText, GraduationCap, ClipboardCheck, Search } from 'lucide-react'
import {
  documentKind,
  kinds,
  matches,
  pending,
  type Revision,
  type Kind,
} from '../../../../packages/shared/learning'
import { useLearn, Ref, Choice, choices, route } from './common'
import { Reader } from './Learning'
import { Builder } from './Builder'
import { Management, Queue, Coverage } from './Management'
const pages: Record<string, string> = {
  mine: 'My Training',
  peers: 'Peer learning',
  knowledge: 'Knowledge Base',
  procedures: 'Procedures',
  courses: 'Available Courses',
  credentials: 'My Qualifications',
  faq: 'Frequently Asked Questions',
  review: 'Evaluation requests',
  manage: 'Training Management',
  coverage: 'Qualification Management',
}
function Card({ v }: { v: Revision }) {
  const { items, needs, standing, own, me, when } = useLearn()
  const d = v.data,
    Icon = {
      Article: BookOpen,
      Procedure: FileText,
      Course: GraduationCap,
      Qualification: ClipboardCheck,
    }[v.kind]
  const s = standing.find((r) => r.id === v.itemId && r.userId === me.id)
  const current = own.filter((f) => f.revisionId === v.id),
    en = current.find((f) => f.kind === 'Enrollment')
  return (
    <article className="panel time-stack learn-card">
      <div className="clock-row spread">
        <span className="learn-kind">
          <Icon size={18} />
          {d.category}
        </span>
        <small>
          {items.find((i) => i.id === v.itemId)?.pinned ? 'Pinned · ' : ''}v{v.number}
        </small>
      </div>
      <h3>
        <Link className="learn-link" to={route(v)}>
          {d.title}
        </Link>
      </h3>
      <p>{d.description}</p>
      {s && (
        <b>
          {s.status} {s.until && ' · ' + when(s.until)}
        </b>
      )}
      {v.kind === 'Course' &&
        (needs[v.itemId]?.length ? (
          <small>Prerequisites outstanding</small>
        ) : en ? (
          <small>
            {current.some((r) => r.kind === 'Completion' && r.parentId === en.id)
              ? 'Completed'
              : 'Resume course'}{' '}
            · {current.filter((r) => r.parentId === en.id && r.kind === 'Module').length} of{' '}
            {d.modules.length} modules
          </small>
        ) : (
          <small>
            {d.modules.length} modules {d.minutes > 0 && ' · ' + d.minutes + ' min estimated'}
          </small>
        ))}
      {documentKind(v.kind) && (
        <small>
          {d.ack ? 'Acknowledgment required · ' : ''}
          {d.tags.join(' · ') || v.change}
        </small>
      )}
    </article>
  )
}
function Catalog({ tab }: { tab: string }) {
  const { current, own, categories, items } = useLearn()
  const [term, type] = useState(''),
    [category, set] = useState(''),
    [tag, pick] = useState(''),
    [order, sort] = useState('Recently updated')
  const rows = current.filter((v) =>
    tab === 'credentials'
      ? v.kind === 'Qualification'
      : tab === 'faq'
        ? v.data.topic === 'FAQ'
        : tab === 'courses'
          ? v.kind === 'Course'
          : tab === 'procedures'
            ? v.kind === 'Procedure'
            : documentKind(v.kind),
  )
  const seen = (r: Revision) => own.find((f) => f.kind === 'Viewed' && f.itemId === r.itemId)?.at ?? 0
  const pinned = (r: Revision) => Number(items.find((i) => i.id === r.itemId)?.pinned)
  const list = rows
    .filter(
      (v) =>
        (!category || category === v.data.category) &&
        (!tag || v.data.tags.includes(tag)) &&
        matches(v, term) &&
        (order === 'Bookmarks'
          ? own.find((f) => f.kind === 'Bookmark' && f.itemId === v.itemId)?.state === 'On'
          : order !== 'Recently viewed' || seen(v)),
    )
    .sort(
      (a, b) =>
        matches(b, term) - matches(a, term) ||
        (order === 'Recently viewed' ? seen(b) - seen(a) : pinned(b) - pinned(a) || b.at - a.at),
    )
  return (
    <>
      <section className="panel time-stack">
        <div className="clock-row spread">
          <h2>{pages[tab]}</h2>
          <small>
            {list.length} {list.length === 1 ? 'result' : 'results'}
          </small>
        </div>
        <label className="learn-search">
          <Search size={18} />
          <input
            type="search"
            aria-label="Search training"
            placeholder="Search titles, steps and topics"
            value={term}
            onChange={(e) => type(e.target.value)}
          />
        </label>
        <div className="learn-fields">
          <Choice
            label="Category"
            options={[['', 'All categories'], ...choices(categories.map((k) => k.name))]}
            value={category}
            change={set}
          />
          <Choice
            label="Tag"
            options={[['', 'All tags'], ...choices([...new Set(rows.flatMap((v) => v.data.tags))])]}
            value={tag}
            change={pick}
          />
          <Choice
            label="Show"
            options={choices(['Recently updated', 'Recently viewed', 'Bookmarks'])}
            value={order}
            change={sort}
          />
        </div>
      </section>
      <div className="learn-cards">
        {list.map((v) => (
          <Card key={v.id} v={v} />
        ))}
      </div>
      {!list.length && <p className="panel">No matching published materials.</p>}
    </>
  )
}
function Mine() {
  const { own, current, me, standing, when, find, data, admin } = useLearn()
  const active = own.filter(
    (f) =>
      f.kind === 'Enrollment' &&
      !own.some((r) => r.parentId === f.id && r.kind === 'Completion') &&
      own.find((r) => r.kind === 'Enrollment' && r.revisionId === f.revisionId) === f,
  )
  const renewals = standing.filter(
    (r) => r.userId === me.id && ['Expired', 'Renewal required', 'Expiring soon'].includes(r.status),
  )
  const reading = current.filter(
    (v) =>
      v.data.ack &&
      !own.some(
        (f) => f.kind === 'Acknowledgment' && f.revisionId === v.id && (!f.until || f.until > data.now),
      ),
  )
  const assigned = own.filter(
    (f) =>
      f.kind === 'Assignment' &&
      !own.some((r) => r.kind === 'Completion' && r.itemId === f.itemId && r.at >= f.at) &&
      own.find((r) => r.kind === 'Assignment' && r.itemId === f.itemId) === f,
  )
  const review = own.filter(
    (f) => (f.kind === 'Request' || (f.kind === 'Attempt' && f.state === 'Pending')) && pending(own, f),
  )
  const completed = own.filter((f) => f.kind === 'Completion')
  const issues = own.filter(
    (f) =>
      ['Attempt', 'Decision', 'Evaluation'].includes(f.kind) &&
      f.state === 'Practice needed' &&
      !own.some(
        (r) =>
          r.revisionId === f.revisionId && r.at > f.at && ['Completion', 'Credential'].includes(r.kind),
      ),
  )
  return (
    <>
      <section className="panel learn-intro time-stack">
        <div className="clock-row spread">
          <h2>My Training</h2>
          <Link className="secondary" to="/training/knowledge">
            <BookOpen size={18} /> Find instructions
          </Link>
        </div>
        <p>
          Review assigned materials, continue a course or check the requirements for a specific
          responsibility.
        </p>
        <small>Time is recorded only through your normal work clock.</small>
      </section>
      <div className="learn-cards">
        <section className="panel time-stack">
          <h3>Training requests</h3>
          {assigned.map((f) => (
            <div key={f.id}>
              <b>
                {f.state} {f.data.date && ' · Due ' + f.data.date}
              </b>
              <Ref id={f.revisionId!} />
              <p>{f.data.text}</p>
            </div>
          ))}
          {!assigned.length && <p>No outstanding training assignments.</p>}
          <Link className="learn-link" to="/training/courses">
            Browse optional courses
          </Link>
        </section>
        <section className="panel time-stack">
          <h3>Reading to acknowledge</h3>
          {reading.map((v) => (
            <div key={v.id}>
              <Ref id={v.id} />
              {v.data.deadline && <small>Due {v.data.deadline}</small>}
            </div>
          ))}
          {!reading.length && <p>No outstanding acknowledgments.</p>}
        </section>
        {renewals.length > 0 && (
          <section className="panel time-stack">
            <h3>Renewal review</h3>
            {renewals.map((r) => (
              <div key={r.id}>
                <Ref id={r.id} />
                {r.status} {r.until && ' · ' + when(r.until)}
              </div>
            ))}
          </section>
        )}
        <section className="panel time-stack">
          <h3>In progress</h3>
          {active.map((f) => (
            <div key={f.id}>
              <Ref id={f.revisionId!} />
              <small>
                {own.filter((r) => r.parentId === f.id && r.kind === 'Module').length} of{' '}
                {find(f.revisionId!)?.data.modules.length} modules
              </small>
            </div>
          ))}
          {!active.length && <p>No unfinished courses.</p>}
          {review.map((f) => (
            <div key={f.id}>
              Awaiting verification
              <Ref id={f.revisionId!} />
            </div>
          ))}
          {issues.map((f) => (
            <div key={f.id}>
              Review requested
              <Ref id={f.revisionId!} />
            </div>
          ))}
        </section>
        <section className="panel time-stack">
          <h3>Qualification records</h3>
          {standing
            .filter((s) => s.userId === me.id && s.status !== 'Not started')
            .map((s) => (
              <div key={s.id}>
                <Ref id={s.id} />
                <small>
                  {s.status} {s.until && ' · ' + when(s.until)}
                </small>
              </div>
            ))}
          <Link className="learn-link" to="/training/credentials">
            Review qualifications
          </Link>
        </section>
        <section className="panel time-stack">
          <h3>Completion history</h3>
          {own
            .filter((f) => f.kind === 'Supervision')
            .map((f) => (
              <div key={f.id}>
                <Ref id={f.revisionId!} />
                <b>
                  {f.state} · {when(f.at)}
                </b>
                <p>
                  {f.data.feedback} {f.data.text}
                </p>
              </div>
            ))}
          {completed.map((f) => (
            <div key={f.id}>
              <Ref id={f.revisionId!} />
              <small>{when(f.at)}</small>
            </div>
          ))}
          {!completed.length && <p>No completed courses.</p>}
        </section>
        {admin && (
          <section className="panel time-stack">
            <h3>Management</h3>
            <Link className="learn-link" to="/training/manage">
              Manage materials and reviews
            </Link>
            <Link className="learn-link" to="/training/coverage">
              Review qualification coverage
            </Link>
          </section>
        )}
      </div>
    </>
  )
}
export default function Training() {
  const { tab = 'mine', id } = useParams(),
    go = useNavigate()
  const { admin, items, find, reviewable } = useLearn()
  const item = items.find((i) => i.id === id),
    v = id && find(id)
  const shown = Object.entries(pages).filter(([k]) =>
    k === 'review' ? !admin && reviewable.length : !['manage', 'coverage'].includes(k) || admin,
  )
  return (
    <div className="page time-ui learn-page">
      <div className="clock-row spread">
        <h1>Training</h1>
        {!pages[tab] && (
          <button className="text-btn" onClick={() => history.back()}>
            Back
          </button>
        )}
      </div>
      <nav aria-label="Training sections" className="learn-nav">
        {shown.map(([k, title]) => (
          <Link aria-current={tab === k ? 'page' : undefined} key={k} to={'/training/' + k}>
            {title}
          </Link>
        ))}
      </nav>
      <select
        className="learn-mobile"
        aria-label="Training sections"
        value={shown.some(([k]) => k === tab) ? tab : ''}
        onChange={(e) => go('/training/' + e.target.value)}
      >
        <option value="" disabled>
          Training sections
        </option>
        {shown.map(([k, title]) => (
          <option value={k} key={k}>
            {title}
          </option>
        ))}
      </select>
      <div className="time-stack" key={tab + id}>
        {tab === 'peers' ? (
          <Peers />
        ) : tab === 'mine' ? (
          <Mine />
        ) : tab === 'read' && v ? (
          <Reader v={v} />
        ) : tab === 'manage' && admin ? (
          <Management />
        ) : tab === 'coverage' && admin ? (
          <Coverage user={id} />
        ) : tab === 'review' && reviewable.length ? (
          <Queue />
        ) : tab === 'edit' && item && admin ? (
          <Builder item={item} kind={item.kind} />
        ) : tab === 'new' && admin && kinds.includes(id as Kind) ? (
          <Builder kind={id as Kind} />
        ) : ['courses', 'knowledge', 'procedures', 'faq', 'credentials'].includes(tab) ? (
          <Catalog tab={tab} />
        ) : (
          <p className="panel">Content unavailable. Check your access or choose another section.</p>
        )}
      </div>
    </div>
  )
}
