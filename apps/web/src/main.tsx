import { MessageProvider, MessageLink } from './messages/state'
import { Schedule } from './schedule/Schedule'
import { TimeProvider, TimeGate, BellLink } from './time/state'
import { Time } from './time/Time'
import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import {
  BrowserRouter,
  Link,
  NavLink,
  Navigate,
  Route,
  Routes,
  useLocation,
  useNavigate,
} from 'react-router-dom'
import { Building2, ChevronRight, Ellipsis, LogOut, UserRound, X } from 'lucide-react'
import '@fontsource-variable/dm-sans'
import './style.css'
import { roleLabel, version, type State, type Person, type Viewer } from '../../../packages/shared'
import { api, message } from './api'
import { Access } from './Access'
import { Dashboard, destinations, modules, Pending } from './Dashboard'
import { Administration, Profile } from './Manage'
import { Partners } from './partners/Partners'
import { PartnerProfile } from './partners/Profile'
import { Avatar, Brand, Simulation, Theme } from './ui'

const Inventory = lazy(() => import('./inventory/Inventory'))
const Financials = lazy(() => import('./ledger/Financials'))
const Ideas = lazy(() => import('./ideas/Ideas'))
const Training = lazy(() => import('./training/Training'))
const Tasks = lazy(() => import('./tasks/Tasks'))
const Messages = lazy(() => import('./messages/Messages'))
const Published = lazy(() =>
  import('./simulator/FinancialControls').then((c) => ({ default: c.Published })),
)
const Simulator = lazy(() => import('./simulator/Simulator'))

function Workspace({
  viewer,
  people,
  refresh,
}: {
  viewer: Viewer
  people: Person[] | null
  refresh: () => Promise<void>
}) {
  const menu = useRef<HTMLDialogElement>(null)
  const navigate = useNavigate()
  const { pathname } = useLocation()
  const [error, setError] = useState('')
  const owner = viewer.role === 'OWNER'
  const links = destinations.filter((d) => owner || !['/administration', '/simulator'].includes(d.path))
  const nav = links.map(({ label, Icon, path }) => (
    <NavLink
      key={path}
      to={path}
      end={
        !['/partners', '/time', '/messages', '/training', '/ideas', '/tasks', '/schedule'].includes(path)
      }
      className="nav-item"
      onClick={() => menu.current?.close()}
    >
      <Icon size={21} />
      {label}
    </NavLink>
  ))
  const props = { viewer, refresh }
  const account = (
    <Link className="account" to="/profile" aria-label="Open my profile">
      <Avatar name={viewer.name} />
      <div>
        <strong>{viewer.name}</strong>
        <span>{roleLabel[viewer.role]}</span>
      </div>
      <ChevronRight size={17} />
    </Link>
  )
  const logout = (
    <button
      className="nav-item logout"
      onClick={async () => {
        menu.current?.close()
        try {
          await api('logout', {})
          navigate('/login', { replace: true })
          await refresh()
        } catch (e) {
          setError(message(e))
        }
      }}
    >
      <LogOut size={20} />
      Sign out
    </button>
  )
  useEffect(() => {
    menu.current?.close()
    window.scrollTo(0, 0)
    document.title =
      (links.find((l) => l.path === pathname || pathname.startsWith(l.path + '/'))?.label ??
        'My profile') + ' · Revty Business Model'
  }, [pathname])
  return (
    <>
      <a className="skip" href="#content">
        Skip to content
      </a>
      <aside className="sidebar">
        <Brand />
        <nav aria-label="Main">
          {nav.slice(0, 6)}
          {owner && <div className="nav-divider" />}
          {nav.slice(6)}
        </nav>
        <div className="side-end">
          {account}
          {logout}
          <footer>Revty Business Model · v{version}</footer>
        </div>
      </aside>
      <div className="shell">
        <header className="topbar">
          <div className="business">
            <Building2 size={20} />
            <b>{viewer.business.name}</b>
          </div>
          <div className="mobile-brand">
            <Brand />
          </div>
          <div className="top-actions">
            {pathname === '/inventory' ? (
              <small>Physical records</small>
            ) : pathname === '/financials' ? (
              <small>Recorded activity · USD</small>
            ) : (
              <Simulation />
            )}
            <MessageLink />
            <BellLink />
            <Theme />
          </div>
        </header>
        <main id="content" tabIndex={-1}>
          {error && (
            <p role="alert" className="error">
              {error}
            </p>
          )}
          <Routes>
            <Route
              path="/ideas/:tab?/:id?"
              element={
                <TimeGate>
                  <Suspense fallback={<p>Opening ideas…</p>}>
                    <Ideas />
                  </Suspense>
                </TimeGate>
              }
            />
            <Route
              path="/training/:tab?/:id?"
              element={
                <TimeGate>
                  <Suspense fallback={<p>Opening training…</p>}>
                    <Training />
                  </Suspense>
                </TimeGate>
              }
            />
            <Route
              path="/tasks/:tab?/:id?"
              element={
                <TimeGate>
                  <Suspense fallback={<p>Opening tasks…</p>}>
                    <Tasks />
                  </Suspense>
                </TimeGate>
              }
            />
            <Route
              path="/messages/:room?/:id?"
              element={
                <Suspense fallback={<p>Opening Messages…</p>}>
                  <Messages />
                </Suspense>
              }
            />
            <Route
              path="/join"
              element={
                <section className="panel page">
                  <h1>Already signed in</h1>
                  <p>
                    To join as a different person, open your private invitation link in a private browser
                    window. Or sign out and reopen the link.
                  </p>
                  <Link className="text-btn" to="/">
                    Back to Home
                  </Link>
                </section>
              }
            />
            <Route
              path="/inventory"
              element={
                <Suspense fallback={<p>Opening inventory…</p>}>
                  <Inventory key={viewer.id + viewer.role} />
                </Suspense>
              }
            />
            <Route
              path="/financials"
              element={
                <Suspense fallback={<p>Opening Financials…</p>}>
                  <Financials key={viewer.id + viewer.role} viewer={viewer} />
                </Suspense>
              }
            />
            <Route path="/" element={<Dashboard viewer={viewer} people={people} />} />
            <Route path="/profile" element={<Profile {...props} />} />
            {[
              '/partners',
              '/partners/recommendations',
              ...(owner || viewer.role === 'MANAGER' ? ['/partners/invitations'] : []),
            ].map((path) => (
              <Route
                key={path}
                path={path}
                element={<Partners key={viewer.role + path} {...props} people={people} />}
              />
            ))}
            <Route
              path="/partners/:id"
              element={<PartnerProfile key={viewer.role + pathname} {...props} />}
            />
            <Route
              path="/financial-models"
              element={
                <Suspense fallback={<p>Opening models…</p>}>
                  <Published />
                </Suspense>
              }
            />
            {owner && <Route path="/administration" element={<Administration {...props} />} />}
            {owner && (
              <Route
                path="/simulator"
                element={
                  <Suspense fallback={<p>Opening simulator…</p>}>
                    <Simulator timezone={viewer.business.timezone} />
                  </Suspense>
                }
              />
            )}
            <Route
              path="/time/:tab?/:id?"
              element={
                <TimeGate>
                  <Time />
                </TimeGate>
              }
            />
            <Route
              path="/schedule/:tab?/:id?"
              element={
                <TimeGate>
                  <Schedule />
                </TimeGate>
              }
            />
            {modules
              .filter(
                (item) =>
                  item.path !== '/financials' && item.path !== '/time' && item.path !== '/schedule',
              )
              .map((item) => (
                <Route key={item.path} path={item.path} element={<Pending item={item} />} />
              ))}
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </main>
      </div>
      <nav className="bottom-nav" aria-label="Mobile">
        {nav.slice(0, 4)}
        <button
          aria-haspopup="dialog"
          className={'nav-item ' + (!links.slice(0, 4).some((l) => l.path === pathname) ? 'active' : '')}
          onClick={() => menu.current?.showModal()}
        >
          <Ellipsis size={21} />
          More
        </button>
      </nav>
      <dialog
        ref={menu}
        aria-label="More navigation"
        onClick={(e) => {
          if (e.target === menu.current) menu.current?.close()
        }}
      >
        <div className="sheet">
          <div className="flex items-center justify-between">
            <b>{viewer.business.name}</b>
            <button
              aria-label="Close menu"
              className="icon-button"
              onClick={() => menu.current?.close()}
            >
              <X />
            </button>
          </div>
          {account}
          {nav.slice(4)}
          <Link to="/profile" className="nav-item">
            <UserRound size={21} />
            My profile
          </Link>
          {logout}
          <footer>Revty Business Model · v{version}</footer>
        </div>
      </dialog>
    </>
  )
}

function App() {
  const [state, setState] = useState<State>()
  const [people, setPeople] = useState<Person[] | null>(null)
  const [error, setError] = useState('')
  const sequence = useRef(0)
  const refresh = useCallback(async () => {
    const id = ++sequence.current
    try {
      const state = await api<State>('state')
      const people = state.user ? await api<Person[]>('partners') : null
      if (id !== sequence.current) return
      setPeople(people)
      setState(state)
      setError('')
    } catch (e) {
      if (id === sequence.current) setError(message(e))
    }
  }, [])
  useEffect(() => {
    void refresh()
    const timer = setInterval(() => {
      if (!document.hidden) void refresh()
    }, 60000)
    window.addEventListener('focus', refresh)
    window.addEventListener('session-ended', refresh)
    return () => {
      clearInterval(timer)
      window.removeEventListener('focus', refresh)
      window.removeEventListener('session-ended', refresh)
    }
  }, [refresh])
  if (error || !state)
    return (
      <main className="loading">
        <Brand />
        {error && (
          <>
            <p role="alert">{error}</p>
            <button className="primary" onClick={refresh}>
              Try again
            </button>
          </>
        )}
      </main>
    )
  return (
    <>
      {state.demo && (
        <div className="demo-label" role="status">
          Fictional demo · revty_test · Changes are temporary
        </div>
      )}
      {state.user ? (
        <TimeProvider key={state.user.id + state.user.role} user={state.user.id}>
          <MessageProvider user={state.user.id}>
            {' '}
            <Workspace viewer={state.user} people={people} refresh={refresh} />
          </MessageProvider>
        </TimeProvider>
      ) : (
        <Access initialized={state.initialized} refresh={refresh} />
      )}
    </>
  )
}
document.documentElement.classList.toggle('dark', localStorage.getItem('appearance') === 'dark')
createRoot(document.getElementById('root')!).render(
  <BrowserRouter>
    <App />
  </BrowserRouter>,
)
