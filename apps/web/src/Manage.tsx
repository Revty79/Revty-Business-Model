import { ReviewerSettings } from './time/TimeSettings'
import { TimeGate } from './time/state'
import { ProfileFields } from './partners/Profile'
import { Link, useNavigate } from 'react-router-dom'
import { ArrowRight, UserPlus, Lightbulb } from 'lucide-react'
import { roleLabel, type Viewer } from '../../../packages/shared'
import { api } from './api'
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
        <ProfileFields viewer={viewer} refresh={refresh} />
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
      <TimeGate>
        <ReviewerSettings />
      </TimeGate>
      <Link className="panel manage-link" to="/simulator?workspace=models">
        Financial model configuration
        <ArrowRight size={18} />
      </Link>
      <Link className="panel manage-link" to="/ideas/manage">
        <Lightbulb size={21} />
        Review ideas and decisions
        <ArrowRight size={18} />
      </Link>
      <Link className="panel manage-link" to="/partners">
        <UserPlus size={21} />
        Manage partner access
        <ArrowRight size={18} />
      </Link>
    </div>
  )
}
