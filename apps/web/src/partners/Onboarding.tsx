import { useState, useEffect } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { ArrowLeft, CheckCircle2 } from 'lucide-react'
import { model, type Welcome } from '../../../../packages/shared/partners'
import { roleLabel } from '../../../../packages/shared'
import { api, message } from '../api'
import { Input, NewPassword, Form } from '../ui'
import { Explanation, Feedback, infoText, reviewText, useUnsaved } from './common'
export function Onboarding({ refresh }: { refresh: () => Promise<void> }) {
  const navigate = useNavigate()
  const [invitation, setCode] = useState(() => window.location.hash.slice(1))
  const [welcome, setWelcome] = useState<Welcome>()
  const [step, setStep] = useState(1)
  const [profile, setProfile] = useState<Record<string, string>>({})
  const [error, setError] = useState('')
  const [checking, setChecking] = useState(!!invitation)
  const [dirty, setDirty] = useState(false)
  useUnsaved(dirty)
  async function preview(code: string) {
    setChecking(true)
    setError('')
    try {
      const data = await api<Welcome>('invitation-preview', { invitation: code })
      setCode(code)
      setWelcome(data)
    } catch (e) {
      setError(message(e))
    } finally {
      setChecking(false)
    }
  }
  useEffect(() => {
    if (!invitation) return
    window.history.replaceState(window.history.state, '', location.pathname)
    void preview(invitation)
  }, [])
  function next(value: number) {
    setStep(value)
    window.scrollTo(0, 0)
  }
  const parts = welcome?.name.split(/\s+/) ?? []
  return (
    <section className="access-form partner-area join-team">
      <p className="eyebrow">Join your team · Step {step} of 5</p>
      <h1>
        {
          ['Welcome', 'Create your account', 'How sharing works', 'Review and confirm', 'You’re ready'][
            step - 1
          ]
        }
      </h1>
      {step === 1 &&
        (checking ? (
          <p>Checking your invitation…</p>
        ) : welcome ? (
          <div className="team-stack">
            <p>
              You’re invited to join <b>{welcome.business}</b> as a <b>{roleLabel[welcome.role]}</b>.
            </p>
            {welcome.message && <div className="team-tip">{welcome.message}</div>}
            <button className="primary" onClick={() => next(2)}>
              Get started
            </button>
          </div>
        ) : (
          <>
            <p>Paste a private invitation code or open the link you received.</p>
            <Feedback error={error} />
            <Form
              label="Check invitation"
              action={async (d) => preview(d.invitation.trim().split('#').at(-1)!)}
            >
              <Input label="Invitation code" id="invitation" type="password" />
            </Form>
          </>
        ))}
      {step === 2 && (
        <div onChange={() => setDirty(true)}>
          <Form
            label="Continue to model"
            action={async (d) => {
              setProfile(d)
              setDirty(true)
              next(3)
            }}
          >
            <div className="team-fields">
              <Input
                id="firstName"
                label="First name"
                auto="given-name"
                initial={profile.firstName ?? parts[0]}
              />
              <Input
                id="lastName"
                label="Last name"
                auto="family-name"
                initial={profile.lastName ?? parts.slice(1).join(' ')}
              />
            </div>
            <Input id="name" label="Display name" initial={profile.name ?? welcome?.name} />
            <Input
              id="email"
              type="email"
              label="Email address"
              auto="username"
              initial={profile.email}
              hint="Use the address that received the invitation."
            />
            <NewPassword />
          </Form>
        </div>
      )}
      {step === 3 && (
        <div className="team-stack">
          <Explanation />
          <button className="primary" onClick={() => next(4)}>
            Continue to acknowledgment
          </button>
        </div>
      )}
      {step === 4 && (
        <>
          <p>{infoText}</p>
          <Form
            label="Accept invitation"
            action={async (data) => {
              await api('accept', {
                ...profile,
                invitation,
                review: { ...model, agreed: data.agreed === 'on' },
              })
              setDirty(false)
              setProfile({})
              setCode('')
              next(5)
            }}
          >
            <label className="check-line">
              <input type="checkbox" name="agreed" required />
              {reviewText}
            </label>
          </Form>
        </>
      )}
      {step === 5 ? (
        <div className="team-stack">
          <p className="success">
            <CheckCircle2 size={20} />
            Welcome to {welcome?.business}. Your account is active.
          </p>
          <button
            className="primary"
            onClick={async () => {
              navigate('/', { replace: true })
              await refresh()
            }}
          >
            Open dashboard
          </button>
        </div>
      ) : (
        <div className="team-actions">
          {step > 1 && (
            <button
              className="text-btn"
              onClick={() => {
                if (step === 2 && dirty) {
                  if (!window.confirm('Discard the account details you entered?')) return
                  setProfile({})
                  setDirty(false)
                }
                next(step - 1)
              }}
            >
              <ArrowLeft size={16} />
              Back
            </button>
          )}
          <Link className="text-btn" to="/login">
            Back to sign in
          </Link>
        </div>
      )}
    </section>
  )
}
