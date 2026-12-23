import { useState } from 'react'
import { Copy, Link2, MailPlus } from 'lucide-react'
import { Link, useSearchParams } from 'react-router-dom'
import { api } from '../api'
import { Form, Input } from '../ui'
import { roleLabel, type Invite, type Viewer } from '../../../../packages/shared'
import {
  pendingReview,
  type Invitation,
  type Recommendation,
} from '../../../../packages/shared/partners'
import { Confirm, date, Feedback, Field, useRemote, useUnsaved } from './common'

function PrivateLink({ invite, dismiss }: { invite: Invite; dismiss: () => void }) {
  const [notice, setNotice] = useState('')
  const url = location.origin + '/join#' + invite.code
  const copy = async (value: string) => {
    try {
      await navigator.clipboard.writeText(value)
      setNotice('Copied. Share it privately.')
    } catch {
      setNotice('Select and copy the link or code manually.')
    }
  }
  return (
    <div className="team-tip private-link team-stack">
      <h3>
        <Link2 size={18} />
        Private invitation ready
      </h3>
      <p>
        Copy now. The link expires {new Date(invite.expiresAt).toLocaleString()}. Only a replacement link
        can be generated later.
      </p>
      <label className="field">
        Invitation link
        <input readOnly value={url} onFocus={(e) => e.target.select()} />
      </label>
      <button className="primary" onClick={() => copy(url)}>
        <Copy size={16} />
        Copy invitation link
      </button>
      <details className="block-tip">
        <summary>Use a private code instead</summary>
        <code>{invite.code}</code>
        <button className="text-btn" onClick={() => copy(invite.code)}>
          Copy code
        </button>
      </details>
      <Feedback notice={notice} />
      <button className="secondary" onClick={dismiss}>
        Dismiss
      </button>
    </div>
  )
}
export function Invitations({
  viewer,
  items,
  reload,
}: {
  viewer: Viewer
  items: Invitation[]
  reload: () => void
}) {
  const [params, setParams] = useSearchParams()
  const recId = params.get('recommendation')
  const [invite, setInvite] = useState<Invite>()
  const [operation, setOperation] = useState<{ id: string; action: 'renew' | 'revoke' }>()
  const [dirty, setDirty] = useState(false)
  const [formKey, setFormKey] = useState(0)
  const [notice, setNotice] = useState('')
  useUnsaved(dirty)
  const filter = params.get('status') ?? 'All'
  const visible = items.filter((i) => filter === 'All' || i.status === filter)
  function done(value?: Invite) {
    setDirty(false)
    setInvite(value)
    setNotice(value ? '' : 'Invitation revoked. The link no longer works.')
    setParams({}, { replace: true })
    reload()
    window.scrollTo(0, 0)
  }
  return (
    <div className="team-split invitation-layout">
      <section className="panel team-stack">
        <h2>
          <MailPlus size={20} />
          Invite a partner
        </h2>
        <p>
          No email is sent. A localhost link works only on this computer. Another device needs authorized
          network access in a later deployment.
        </p>
        {invite ? (
          <PrivateLink invite={invite} dismiss={() => setInvite(undefined)} />
        ) : recId ? (
          <Candidate key={recId} id={recId} viewer={viewer} done={done} dirty={setDirty} />
        ) : (
          <InviteForm key={formKey} viewer={viewer} done={done} dirty={setDirty} />
        )}
        {dirty && (
          <button
            className="secondary"
            onClick={() => {
              if (confirm('Discard this invitation draft?')) {
                setDirty(false)
                setParams({}, { replace: true })
                setFormKey((k) => k + 1)
              }
            }}
          >
            Discard draft
          </button>
        )}
      </section>
      <section className="panel team-stack">
        <h2>Invitation history</h2>
        <Feedback notice={notice} />
        <label className="field">
          Invitation status
          <select
            aria-label="Invitation status"
            value={filter}
            onChange={(e) => {
              params.set('status', e.target.value)
              setParams(params, { replace: true })
            }}
          >
            {['All', 'Pending', 'Expired', 'Revoked', 'Accepted'].map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
        </label>
        {!visible.length && (
          <p className="team-tip">
            No invitations in this view. Create a private link or try another status.
          </p>
        )}
        {visible.map((row) => (
          <article className="team-row" key={row.id}>
            <div className="team-between">
              <h3>{row.name || 'Earlier invitation'}</h3>
              <span className="role-chip">{row.status}</span>
            </div>
            {row.email && <p>{row.email}</p>}
            <small>
              {roleLabel[row.role]} · Invited by {row.inviter} · {date(row.createdAt)}
            </small>
            <p>
              {row.acceptedAt
                ? 'Accepted ' + date(row.acceptedAt)
                : row.revokedAt
                  ? 'Revoked ' + date(row.revokedAt)
                  : row.status === 'Expired'
                    ? 'Expired ' + date(row.expiresAt)
                    : 'Expires ' + new Date(row.expiresAt).toLocaleString()}
            </p>
            {row.status !== 'Accepted' &&
              (operation?.id === row.id ? (
                <Confirm
                  title={
                    operation.action === 'revoke'
                      ? 'Revoke this invitation?'
                      : 'Create a new private link?'
                  }
                  close={() => setOperation(undefined)}
                  action={async () => {
                    if (
                      dirty &&
                      operation.action === 'renew' &&
                      !confirm('Discard the draft invitation?')
                    )
                      return
                    const value = await api<Invite>('invitations/' + row.id + '/change', {
                      action: operation.action,
                    })
                    done(operation.action === 'renew' ? value : undefined)
                  }}
                >
                  <p>The previous link will stop working immediately.</p>
                </Confirm>
              ) : (
                <div className="team-actions">
                  <button
                    className="text-btn"
                    disabled={!!invite || dirty}
                    onClick={() => setOperation({ id: row.id, action: 'renew' })}
                  >
                    {row.status === 'Pending' ? 'Replace link' : 'Renew invitation'}
                  </button>
                  {row.status === 'Pending' && (
                    <button
                      className="text-btn danger"
                      disabled={!!invite || dirty}
                      onClick={() => setOperation({ id: row.id, action: 'revoke' })}
                    >
                      Revoke
                    </button>
                  )}
                </div>
              ))}
          </article>
        ))}
      </section>
    </div>
  )
}
type FormProps = { viewer: Viewer; done: (i: Invite) => void; dirty: (v: boolean) => void }
function Candidate({ id, ...props }: FormProps & { id: string }) {
  const { data, loading } = useRemote<Recommendation[]>('recommendations')
  if (!data) return loading
  const candidate = data.find((r) => r.id === id && pendingReview(r.status))
  return candidate ? (
    <InviteForm {...props} candidate={candidate} />
  ) : (
    <p>
      This recommendation is no longer pending.{' '}
      <Link className="text-btn" to="/partners/recommendations">
        Return to recommendations
      </Link>
    </p>
  )
}
function InviteForm({ viewer, done, dirty, candidate }: FormProps & { candidate?: Recommendation }) {
  const [role, setRole] = useState('PARTNER')
  return (
    <div onChange={() => dirty(true)}>
      {candidate && (
        <div className="team-tip">
          <b>From a recommendation</b>
          <p>
            {candidate.name} · {candidate.contact || 'No contact supplied'}
          </p>
          <p>{candidate.skills}</p>
        </div>
      )}
      <Form
        label="Create invitation"
        action={async (d) => {
          if (
            role === 'MANAGER' &&
            !window.confirm('Grant manager authority to this person when they join?')
          )
            return
          done(await api<Invite>('invitations', { ...d, role, recommendationId: candidate?.id }))
        }}
      >
        <Input id="name" label="Prospective partner name" initial={candidate?.name} />
        <Input
          id="email"
          label="Partner email"
          type="email"
          initial={candidate?.contact.includes('@') ? candidate.contact : ''}
        />
        {viewer.role === 'OWNER' && (
          <label className="field">
            Assigned role
            <select aria-label="Assigned role" value={role} onChange={(e) => setRole(e.target.value)}>
              <option value="PARTNER">Partner</option>
              <option value="MANAGER">Manager</option>
            </select>
          </label>
        )}
        <Field label="Personal message (optional)" id="message" max={600} long />
      </Form>
    </div>
  )
}
