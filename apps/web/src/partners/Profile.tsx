import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { BriefcaseBusiness, Clock3, ShieldCheck, UserRound } from 'lucide-react'
import { roleLabel, type Viewer, type Person } from '../../../../packages/shared'
import {
  manages,
  model,
  statusLabel,
  type PartnerDetails,
  type EventRow,
} from '../../../../packages/shared/partners'
import { Avatar, Form, Input } from '../ui'
import { api } from '../api'
import {
  Confirm,
  date,
  DirectoryLink,
  Explanation,
  Feedback,
  Field,
  infoText,
  reviewText,
  titleCase,
  useRemote,
  useUnsaved,
  type Props,
} from './common'

export function ProfileFields({ viewer, refresh }: Props) {
  const { data: p, loading, retry } = useRemote<PartnerDetails>('partners/' + viewer.id)
  const [dirty, setDirty] = useState(false)
  useUnsaved(dirty)
  if (!p) return loading
  return (
    <div className="partner-area" onChange={() => setDirty(true)}>
      <Form
        label="Save profile"
        success="Profile saved."
        action={async (d) => {
          await api('profile', { ...d, shareWithManagement: d.shareWithManagement === 'on' }, 'PATCH')
          setDirty(false)
          retry()
          await refresh()
        }}
      >
        <Input label="Display name" id="name" auto="name" initial={p.name} />
        <div className="team-fields">
          <Field label="First name" id="firstName" initial={p.firstName} />
          <Field label="Last name" id="lastName" initial={p.lastName} />
        </div>
        <Field label="Skills" id="skills" initial={p.skills} max={240} />
        <Field label="Short biography" id="bio" initial={p.bio} max={600} long />
        <small>
          These fields are shared in your partner profile. Keep private contact details out of them.
        </small>
        <Field
          label="Contact preference"
          id="contactPreference"
          initial={p.contactPreference}
          max={240}
        />
        <label className="check-line">
          <input type="checkbox" name="shareWithManagement" defaultChecked={p.shareWithManagement} />
          Share my contact preference with people authorized to manage my profile.
        </label>
        <small>Your sign-in email is always private.</small>
      </Form>
      <Link to={'/partners/' + viewer.id} className="text-btn">
        My membership history and model review
      </Link>
    </div>
  )
}

const actions: Record<string, string> = {
  ACCOUNT_CREATED: 'Account created',
  ACCOUNT_ACTIVATED: 'Partner activated',
  ACCOUNT_DEACTIVATED: 'Partner deactivated',
  PARTNER_RESTORED: 'Former partner restored',
  PARTNER_DEPARTED: 'Departure recorded',
  RESPONSIBILITY_CHANGED: 'Business responsibility changed',
  MODEL_ACKNOWLEDGED: 'Model reviewed',
  RECOMMENDATION_CHANGED: 'Recommendation status changed',
}
function Timeline({ rows, zone }: { rows: EventRow[]; zone: string }) {
  return (
    <section className="panel team-stack">
      <h2>Membership history</h2>
      <small>Times shown in {zone}</small>
      {!rows.length && <p>No events recorded yet.</p>}
      <ol className="timeline">
        {rows.map((row) => (
          <li key={row.id}>
            <strong>
              {row.action === 'ROLE_CHANGED'
                ? row.next === 'MANAGER'
                  ? 'Promoted to manager'
                  : 'Demoted to partner'
                : (actions[row.action] ?? titleCase(row.action))}
            </strong>
            {row.previous && row.next && row.previous !== row.next && (
              <span>
                {' '}
                · {titleCase(row.previous)} → {titleCase(row.next)}
              </span>
            )}
            <p>
              {new Date(row.occurredAt).toLocaleString('en-US', { timeZone: zone })} ·{' '}
              {row.actor ?? 'System'}
            </p>
            {row.reason && <p>Private reason · {row.reason}</p>}
          </li>
        ))}
      </ol>
    </section>
  )
}

export function MemberActions({
  p,
  viewer,
  update,
}: {
  p: Person
  viewer: Viewer
  update: () => Promise<void>
}) {
  const [choice, setChoice] = useState('')
  const [reason, setReason] = useState('')
  const [notice, setNotice] = useState('')
  useUnsaved(!!reason)
  if (!manages(viewer.role, p.role) || p.role === 'OWNER' || p.id === viewer.id) return null
  const owner = viewer.role === 'OWNER'
  const former = p.status === 'FORMER'
  const choices: Record<string, string> = {}
  if (!former && owner)
    choices[p.role === 'PARTNER' ? 'MANAGER' : 'PARTNER'] =
      p.role === 'PARTNER' ? 'Make manager' : 'Remove manager access'
  if (!former)
    choices[p.status === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE'] =
      p.status === 'ACTIVE' ? 'Deactivate' : 'Activate'
  if (owner) choices[former ? 'ACTIVE' : 'FORMER'] = former ? 'Restore partner' : 'Record departure'
  const statusChange = choice in statusLabel
  return (
    <div className="member-actions">
      {choice ? (
        <Confirm
          title={choices[choice] + ' for ' + p.name + '?'}
          close={() => {
            setChoice('')
            setReason('')
          }}
          action={async () => {
            await api(
              'admin/partners/' + p.id,
              statusChange ? { status: choice, reason } : { role: choice },
              'PATCH',
            )
            setNotice('Updated ' + p.name + '.')
            await update()
          }}
        >
          {statusChange && (
            <>
              <p>
                {choice === 'ACTIVE'
                  ? 'Access returns on the next sign-in. Their existing role is retained.'
                  : 'Access ends immediately. Existing records and eligibility for prior work are preserved.'}
              </p>
              <label className="field">
                Private management reason (optional)
                <textarea maxLength={500} value={reason} onChange={(e) => setReason(e.target.value)} />
              </label>
            </>
          )}
          {p.role === 'MANAGER' && choice !== 'ACTIVE' && (
            <p>Their pending invitations will be revoked.</p>
          )}
          {choice === 'FORMER' && (
            <p>Departure will be recorded today. Only the owner can restore this membership.</p>
          )}
        </Confirm>
      ) : (
        <div className="team-actions">
          {Object.entries(choices).map(([key, label]) => (
            <button
              key={key}
              className={'text-btn ' + (['INACTIVE', 'FORMER'].includes(key) ? 'danger' : '')}
              onClick={() => {
                setChoice(key)
                setNotice('')
              }}
            >
              {label}
            </button>
          ))}
        </div>
      )}
      <Feedback notice={notice} />
    </div>
  )
}

function ModelReview({
  p,
  self,
  retry,
  zone,
}: {
  zone: string
  p: PartnerDetails
  self: boolean
  retry: () => void
}) {
  const [review, setReview] = useState(false)
  return (
    <section className="panel team-stack">
      <h2>Model acknowledgment</h2>
      <p>
        {p.acknowledgedAt
          ? 'Reviewed ' +
            new Date(p.acknowledgedAt).toLocaleString('en-US', { timeZone: zone }) +
            ' ' +
            zone +
            ' · Model ' +
            model.modelVersion +
            ' · Explanation ' +
            model.explanationVersion
          : 'Review pending. No acknowledgment is recorded for this version.'}
      </p>
      <small>
        {p.onboardedAt
          ? 'Onboarding completed ' + date(p.onboardedAt, zone)
          : 'No onboarding completion recorded.'}
      </small>
      {self &&
        !p.acknowledgedAt &&
        (!review ? (
          <button className="secondary" onClick={() => setReview(true)}>
            Review model
          </button>
        ) : (
          <>
            <Explanation />
            <p>{infoText}</p>
            <Form
              label="Record my review"
              action={async (data) => {
                await api('acknowledge', { ...model, agreed: data.agreed === 'on' })
                retry()
              }}
            >
              <label className="check-line">
                <input type="checkbox" name="agreed" required />
                {reviewText}
              </label>
            </Form>
          </>
        ))}
    </section>
  )
}
export function PartnerProfile({ viewer, refresh }: Props) {
  const { id } = useParams()
  const { data: p, retry, loading } = useRemote<PartnerDetails>('partners/' + id)
  const [dirty, setDirty] = useState(false)
  useUnsaved(dirty)
  if (!p)
    return (
      <div className="page">
        <DirectoryLink />
        {loading}
      </div>
    )
  const self = p.id === viewer.id
  const update = async () => {
    retry()
    await refresh()
  }
  return (
    <div className="page partner-area">
      <DirectoryLink />
      <section className="panel team-stack">
        <div className="team-lead">
          <Avatar name={p.name} />
          <div>
            <h1>{p.name}</h1>
            <Link className="resource-link" to={'/inventory?person=' + p.id}>
              Equipment and custody
            </Link>
            <Link className="text-btn" to={'/ideas/person/' + p.id}>
              Ideas and contributions
            </Link>
            {(self || viewer.role !== 'PARTNER') && (
              <Link
                className="text-btn"
                to={self ? '/training/credentials' : '/training/coverage/' + p.id}
              >
                Qualifications
              </Link>
            )}
            <Link className="text-btn" to={'/tasks/person/' + p.id}>
              Team responsibilities
            </Link>
            <p>
              {roleLabel[p.role]} · {statusLabel[p.status]}
              {p.title ? ' · ' + p.title : ''}
            </p>
          </div>
        </div>
        <div className="team-split">
          <div className="team-stack">
            <h2>
              <UserRound size={20} />
              Partner profile
            </h2>
            <dl className="profile-dl">
              {Object.entries({
                'First name': p.firstName,
                'Last name': p.lastName,
                'Display name': p.name,
                Joined: date(p.joinedAt, viewer.business.timezone),
                Position: p.title,
                Skills: p.skills,
                Biography: p.bio,
                ...(p.contactPreference ? { 'Contact preference': p.contactPreference } : {}),
                ...(p.departedAt ? { Departed: date(p.departedAt, viewer.business.timezone) } : {}),
              }).map(([key, value]) => (
                <div key={key}>
                  <dt>{key}</dt>
                  <dd>{value || 'Not provided'}</dd>
                </div>
              ))}
            </dl>
            {self && (
              <Link className="secondary" to="/profile">
                Edit my profile
              </Link>
            )}
          </div>
          {manages(viewer.role, p.role) && (
            <div className="team-stack business-tools">
              <h2>
                <BriefcaseBusiness size={20} />
                Responsibilities
              </h2>
              <div onChange={() => setDirty(true)}>
                <Form
                  label="Save position"
                  success="Position saved."
                  action={async (d) => {
                    await api('admin/partners/' + p.id, d, 'PATCH')
                    setDirty(false)
                    await update()
                  }}
                >
                  <Field id="title" label="Position or responsibility" initial={p.title} />
                </Form>
              </div>
              {p.role !== 'OWNER' && (
                <>
                  <h2>
                    <ShieldCheck size={20} />
                    Access and role
                  </h2>
                  <MemberActions p={p} viewer={viewer} update={update} />
                </>
              )}
            </div>
          )}
        </div>
      </section>
      <div className="team-split">
        {p.history && <Timeline zone={viewer.business.timezone} rows={p.history} />}
        <div className="team-stack">
          {p.history && <ModelReview zone={viewer.business.timezone} p={p} self={self} retry={retry} />}
          <section className="panel team-stack">
            <h2>
              <Clock3 size={19} />
              Participation
            </h2>
            <p>
              <Link className="text-btn" to="/time/team">
                View team hours and participation
              </Link>
              <br />
              Shift history, compensation history, task completion and reliability history are
              unavailable until later passes.
            </p>
          </section>
        </div>
      </div>
    </div>
  )
}
