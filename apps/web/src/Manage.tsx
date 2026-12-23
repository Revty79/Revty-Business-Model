import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { ArrowRight, Copy, UserPlus } from 'lucide-react'
import { roleLabel, type Viewer, type Person, type Invite } from '../../../packages/shared'
import { api, message } from './api'
import { Avatar, Form, Input, NewPassword } from './ui'

interface Props {
  viewer: Viewer
  refresh: () => Promise<void>
}
export function Profile({ viewer, refresh }: Props) {
  const navigate = useNavigate()
  return (
    <div className="page narrow">
      <h1>My profile</h1>
      <section className="panel form-panel">
        <div className="flex items-center gap-4">
          <Avatar name={viewer.name} />
          <div>
            <h2>{viewer.name}</h2>
            <p>
              {roleLabel[viewer.role]} · {viewer.email}
            </p>
          </div>
        </div>
        <Form
          label="Save profile"
          success="Profile saved."
          action={async (data) => {
            await api('profile', data, 'PATCH')
            await refresh()
          }}
        >
          <Input label="Display name" id="name" auto="name" initial={viewer.name} />
        </Form>
      </section>
      <section className="panel form-panel">
        <h2>Change password</h2>
        <p>Changing your password signs you out on every device.</p>
        <Form
          label="Change password"
          action={async (data) => {
            await api('password', data)
            navigate('/login', { replace: true, state: { notice: 'Password changed. Sign in again.' } })
            await refresh()
          }}
        >
          <Input label="Current password" id="currentPassword" type="password" auto="current-password" />
          <NewPassword />
        </Form>
      </section>
    </div>
  )
}

export function Administration({ viewer, refresh }: Props) {
  const { business } = viewer
  return (
    <div className="page narrow">
      <h1>Administration</h1>
      <section className="panel form-panel">
        <h2>Business settings</h2>
        <p>The business time zone sets the local calendar for everyone.</p>
        <Form
          label="Save settings"
          success="Business settings saved."
          action={async (data) => {
            await api('admin/settings', data, 'PATCH')
            await refresh()
          }}
        >
          <Input label="Business name" id="name" initial={business.name} />
          <div className="field">
            <label htmlFor="timezone">Time zone</label>
            <select name="timezone" id="timezone" defaultValue={business.timezone}>
              {[...new Set(['UTC', business.timezone, ...Intl.supportedValuesOf('timeZone')])]
                .sort()
                .map((t) => (
                  <option key={t}>{t}</option>
                ))}
            </select>
          </div>
          <div className="field">
            <label htmlFor="currency">Currency</label>
            <select name="currency" id="currency" defaultValue={business.currency}>
              {Intl.supportedValuesOf('currency').map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
          </div>
        </Form>
      </section>
      <Link className="panel manage-link" to="/partners">
        <UserPlus size={21} />
        Manage partner access
        <ArrowRight size={18} />
      </Link>
    </div>
  )
}

function Invitation() {
  const [invite, setInvite] = useState<Invite>()
  const [copied, setCopied] = useState('')
  return (
    <section className="panel form-panel">
      <h2>Invite a partner</h2>
      <p>Create a private code for one email address. A new code replaces the previous one.</p>
      <Form
        label="Create invitation"
        action={async (data) => {
          setInvite(undefined)
          setCopied('')
          setInvite(await api<Invite>('invitations', data))
        }}
      >
        <Input label="Partner email" id="email" type="email" />
      </Form>
      {invite && (
        <div className="setup-tip block-tip" role="status">
          <p>
            Share this code privately. The partner can select “Join your team” on the sign-in page. The
            code expires {new Date(invite.expiresAt).toLocaleString()} on this device.
          </p>
          <code>{invite.code}</code>
          <div className="flex gap-3 flex-wrap">
            <button
              className="secondary"
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(invite.code)
                  setCopied('Copied')
                } catch {
                  setCopied('Select the code above to copy it.')
                }
              }}
            >
              <Copy size={16} />
              Copy code
            </button>
            <button className="secondary" onClick={() => setInvite(undefined)}>
              Dismiss
            </button>
          </div>
          {copied}
        </div>
      )}
    </section>
  )
}

function Member({ person, viewer, refresh }: Props & { person: Person }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [confirm, setConfirm] = useState('')
  const active = person.status === 'ACTIVE'
  const role = person.role === 'MANAGER' ? 'PARTNER' : 'MANAGER'
  const status = active ? 'INACTIVE' : 'ACTIVE'
  const canManage =
    person.role !== 'OWNER' &&
    (viewer.role === 'OWNER' || (viewer.role === 'MANAGER' && person.role === 'PARTNER'))
  async function update() {
    setBusy(true)
    setError('')
    try {
      await api('admin/partners/' + person.id, confirm === 'role' ? { role } : { status }, 'PATCH')
      setConfirm('')
      await refresh()
    } catch (e) {
      setError(message(e))
    } finally {
      setBusy(false)
    }
  }
  const roleLabelText = role === 'PARTNER' ? 'Remove manager access' : 'Make manager'
  const statusText = active ? 'Deactivate' : 'Activate'
  return (
    <li className="member">
      <div className="flex items-center gap-3">
        <Avatar name={person.name} />
        <div>
          <b>
            {person.name}
            {viewer.id === person.id ? ' (you)' : ''}
          </b>
          <p>
            {roleLabel[person.role]} · {active ? 'Active' : 'Inactive'}
          </p>
        </div>
      </div>
      {canManage &&
        (confirm ? (
          <div className="confirm">
            <p>
              {confirm === 'role' ? roleLabelText : statusText} for {person.name}?
            </p>
            <button className="secondary" disabled={busy} onClick={() => setConfirm('')}>
              Cancel
            </button>
            <button className="primary" disabled={busy} onClick={update}>
              Confirm
            </button>
          </div>
        ) : (
          <div className="flex flex-wrap gap-x-3">
            {viewer.role === 'OWNER' && (
              <button className="text-btn" onClick={() => setConfirm('role')}>
                {roleLabelText}
              </button>
            )}
            <button
              className={'text-btn ' + (active ? 'danger' : '')}
              onClick={() => setConfirm('status')}
            >
              {statusText}
            </button>
          </div>
        ))}
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
    </li>
  )
}
export function Partners({ viewer, refresh, people }: Props & { people: Person[] | null }) {
  return (
    <div className="page narrow">
      <h1>Partners</h1>
      <section className="panel form-panel">
        <h2>{viewer.business.name}</h2>
        {people ? (
          <ul>
            {people.map((p) => (
              <Member key={p.id} person={p} viewer={viewer} refresh={refresh} />
            ))}
          </ul>
        ) : (
          <p>Loading partners…</p>
        )}
      </section>
      {viewer.role !== 'PARTNER' && <Invitation />}
    </div>
  )
}
