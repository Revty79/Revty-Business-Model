import { useState } from 'react'
import { ArrowLeft, KeyRound } from 'lucide-react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { version } from '../../../packages/shared'
import { Brand, Form, Input, NewPassword, Simulation, Theme } from './ui'
import { Landscape } from './Landscape'
import { api } from './api'

export function Access({
  initialized,
  refresh,
}: {
  initialized: boolean
  refresh: () => Promise<void>
}) {
  const location = useLocation()
  const navigate = useNavigate()
  const [email, setEmail] = useState('')
  const setup = !initialized
  const invite = initialized && location.pathname === '/join'
  const page = setup ? 'setup' : invite ? 'accept' : 'login'
  const title = setup ? 'Create your workspace' : invite ? 'Join your team' : 'Welcome back'
  return (
    <main className="access">
      <aside className="art-panel">
        <Brand />
        <div className="statement">
          Every hour carries
          <br /> equal value.
        </div>
        <Landscape />
      </aside>
      <div className="access-content">
        <header>
          <div className="mobile-brand">
            <Brand />
          </div>
          <Simulation />
          <Theme />
        </header>
        <section className="access-form" key={page}>
          <h1>{title}</h1>
          <p>
            {setup
              ? 'Set up the first and only owner account.'
              : invite
                ? 'Use the email and private code from your invitation.'
                : 'Sign in to your Revty workspace.'}
          </p>
          {location.state?.notice && (
            <p className="success" role="status">
              {location.state.notice}
            </p>
          )}
          <Form
            label={setup ? 'Create owner account' : invite ? 'Accept invitation' : 'Sign in'}
            action={async (data) => {
              await api(page, data)
              setEmail(data.email)
              navigate(page === 'login' ? '/' : '/login', {
                replace: true,
                state:
                  page === 'login'
                    ? null
                    : { notice: 'Account created. Sign in with your new password.' },
              })
              await refresh()
            }}
          >
            {setup && (
              <>
                <div className="setup-tip">
                  <KeyRound size={20} />
                  <div>
                    Run <code>npm run owner:key</code> in the project terminal. The key expires in 15
                    minutes.
                  </div>
                </div>
                <Input label="Owner setup key" id="key" type="password" />
                <Input label="Business name" id="businessName" auto="organization" />
              </>
            )}
            {invite && <Input label="Invitation code" id="invitation" type="password" />}
            {(setup || invite) && <Input label="Your name" id="name" auto="name" />}
            <Input label="Email address" id="email" type="email" auto="username" initial={email} />
            {setup || invite ? (
              <NewPassword />
            ) : (
              <Input label="Password" id="password" type="password" auto="current-password" />
            )}
          </Form>
          {initialized && (
            <div className="access-link">
              {invite ? (
                <Link to="/login">
                  <ArrowLeft size={17} />
                  Back to sign in
                </Link>
              ) : (
                <>
                  Have an invitation? <Link to="/join">Join your team</Link>
                </>
              )}
            </div>
          )}
        </section>
        <footer>Revty Business Model · v{version}</footer>
      </div>
    </main>
  )
}
