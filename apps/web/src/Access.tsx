import { Onboarding } from './partners/Onboarding'
import { useState } from 'react'
import { KeyRound } from 'lucide-react'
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
  const page = setup ? 'setup' : 'login'
  const title = setup ? 'Create your workspace' : 'Welcome back'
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
        {invite ? (
          <Onboarding refresh={refresh} />
        ) : (
          <section className="access-form" key={page}>
            <h1>{title}</h1>
            <p>
              {setup ? 'Set up the first and only owner account.' : 'Sign in to your Revty workspace.'}
            </p>
            {location.state?.notice && (
              <p className="success" role="status">
                {location.state.notice}
              </p>
            )}
            <Form
              label={setup ? 'Create owner account' : 'Sign in'}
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
              {setup && <Input label="Your name" id="name" auto="name" />}
              <Input label="Email address" id="email" type="email" auto="username" initial={email} />
              {setup ? (
                <NewPassword />
              ) : (
                <Input label="Password" id="password" type="password" auto="current-password" />
              )}
            </Form>
            {initialized && (
              <div className="access-link">
                Have an invitation? <Link to="/join">Join your team</Link>
              </div>
            )}
          </section>
        )}
        <footer>Revty Business Model · v{version}</footer>
      </div>
    </main>
  )
}
