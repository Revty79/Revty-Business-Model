import { useState } from 'react'
import { Link } from 'react-router-dom'
import { UserRoundPlus } from 'lucide-react'
import type { Viewer } from '../../../../packages/shared'
import { pendingReview, reviewLabel, type Recommendation } from '../../../../packages/shared/partners'
import { api } from '../api'
import { Form, Input } from '../ui'
import { Confirm, date, Feedback, Field, useRemote, useUnsaved } from './common'

function Review({
  item,
  viewer,
  refresh,
}: {
  item: Recommendation
  viewer: Viewer
  refresh: () => void
}) {
  const admin = viewer.role !== 'PARTNER'
  const [choice, setChoice] = useState('')
  const [notes, setNotes] = useState(item.internalNotes ?? '')
  const [notice, setNotice] = useState('')
  useUnsaved(notes !== (item.internalNotes ?? '') && !!choice)
  return (
    <article className="team-row">
      <div className="team-between">
        <h3>{item.name}</h3>
        <span className="role-chip">{reviewLabel[item.status]}</span>
      </div>
      <small>
        From {item.recommender.name} · {date(item.createdAt)}
      </small>
      <p>{item.reason}</p>
      {item.contact && <p>Contact · {item.contact}</p>}
      {item.skills && <p>Skills · {item.skills}</p>}
      {item.notes && <p>Notes · {item.notes}</p>}
      {admin && item.internalNotes && (
        <div className="team-tip">Management only · {item.internalNotes}</div>
      )}
      {pendingReview(item.status) &&
        (choice ? (
          <Confirm
            title={
              choice === 'WITHDRAWN'
                ? 'Withdraw this recommendation?'
                : choice === 'DECLINED'
                  ? 'Decline this recommendation?'
                  : 'Mark as under review?'
            }
            close={() => setChoice('')}
            action={async () => {
              await api(
                'recommendations/' + item.id,
                { status: choice, ...(choice === 'WITHDRAWN' ? {} : { internalNotes: notes }) },
                'PATCH',
              )
              setNotice('Recommendation updated.')
              refresh()
            }}
          >
            {choice !== 'WITHDRAWN' && (
              <label className="field">
                Private management notes
                <textarea maxLength={600} value={notes} onChange={(e) => setNotes(e.target.value)} />
              </label>
            )}
          </Confirm>
        ) : (
          <div className="team-actions">
            {admin && (
              <>
                <button className="text-btn" onClick={() => setChoice('UNDER_REVIEW')}>
                  {item.status === 'SUBMITTED' ? 'Review' : 'Edit review'}
                </button>
                <Link className="text-btn" to={'/partners/invitations?recommendation=' + item.id}>
                  Invite
                </Link>
                <button className="text-btn danger" onClick={() => setChoice('DECLINED')}>
                  Decline
                </button>
              </>
            )}
            {item.recommenderId === viewer.id && (
              <button className="text-btn danger" onClick={() => setChoice('WITHDRAWN')}>
                Withdraw
              </button>
            )}
          </div>
        ))}
      <Feedback notice={notice} />
    </article>
  )
}
export function Recommendations({ viewer }: { viewer: Viewer }) {
  const { data, retry, loading } = useRemote<Recommendation[]>('recommendations')
  const [dirty, setDirty] = useState(false)
  useUnsaved(dirty)
  return (
    <div className="team-split invitation-layout">
      <section className="panel form-panel" onChange={() => setDirty(true)}>
        <h2>
          <UserRoundPlus size={20} />
          Recommend someone
        </h2>
        <p>
          Only you and management can view your submission. A recommendation creates no account or
          invitation.
        </p>
        <Form
          label="Submit recommendation"
          reset
          success="Recommendation submitted."
          action={async (d) => {
            await api('recommendations', d)
            setDirty(false)
            retry()
          }}
        >
          <Input id="name" label="Prospective partner name" />
          <Field id="contact" label="Contact information (optional)" max={254} />
          <Field id="skills" label="Skills (optional)" max={240} />
          <Field id="reason" label="Why do you recommend them?" max={600} required long />
          <Field id="notes" label="Additional notes (optional)" max={600} long />
        </Form>
      </section>
      <section className="panel team-stack">
        <h2>{viewer.role === 'PARTNER' ? 'My recommendations' : 'Recommendation review'}</h2>
        {!data ? (
          loading
        ) : !data.length ? (
          <p className="team-tip">No recommendations yet. Your first submission will appear here.</p>
        ) : (
          data.map((item) => <Review item={item} key={item.id} viewer={viewer} refresh={retry} />)
        )}
      </section>
    </div>
  )
}
