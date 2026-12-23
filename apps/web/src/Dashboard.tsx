import {
  ArrowRight,
  ArrowUpRight,
  CalendarDays,
  ChartColumn,
  ChevronRight,
  Clock3,
  Wallet,
  UsersRound,
  Settings2,
  House,
  UserRound,
  LockKeyhole,
} from 'lucide-react'
import { Link } from 'react-router-dom'
import { roleLabel, type Person, type Viewer } from '../../../packages/shared'
import { Landscape } from './Landscape'
import { Avatar } from './ui'

export const modules = [
  {
    path: '/schedule',
    label: 'Schedule',
    Icon: CalendarDays,
    color: 'purple',
    description: 'View and claim available shifts.',
    detail:
      'You’ll be able to choose available shifts, see who you’re working with, and exchange shifts with other partners.',
  },
  {
    path: '/time',
    label: 'Time',
    Icon: Clock3,
    color: 'teal',
    description: 'Track your working hours.',
    detail: 'You’ll be able to clock in and out, review accepted hours, and request corrections.',
  },
  {
    path: '/financials',
    label: 'Financials',
    Icon: Wallet,
    color: 'orange',
    description: 'Explore earnings and expenses.',
    detail:
      'You’ll be able to review revenue, expenses, reserve activity, and the hours behind every simulated distribution.',
  },
  {
    path: '/reports',
    label: 'Reports',
    Icon: ChartColumn,
    color: 'purple',
    description: 'Review business performance.',
    detail:
      'Monthly comparisons and spreadsheet exports will help you evaluate how the model works over time.',
  },
]
export const destinations = [
  { path: '/', label: 'Home', Icon: House },
  ...modules.slice(0, 3),
  { path: '/partners', label: 'Partners', Icon: UsersRound },
  modules[3],
  { path: '/administration', label: 'Administration', Icon: Settings2 },
]
export function Allocation() {
  return (
    <section className="panel allocation">
      <div className="panel-heading">
        <h2>Profit sharing</h2>
        <span className="flex items-center gap-1.5">
          <LockKeyhole size={15} />
          Fixed split
        </span>
      </div>
      <div className="split-content">
        <div className="donut" aria-hidden="true"></div>
        <ul className="legend">
          {['Working partners', 'Growth & reserve', 'Ownership'].map((name, i) => (
            <li key={name}>
              <i />
              {name}
              <b>{['70%', '20%', '10%'][i]}</b>
            </li>
          ))}
        </ul>
      </div>
      <p>Applies to positive monthly profit after expenses.</p>
    </section>
  )
}
export function Dashboard({ viewer, people }: { viewer: Viewer; people: Person[] | null }) {
  const active = people?.filter((p) => p.status === 'ACTIVE')
  const date = new Date().toLocaleDateString('en-US', {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
    year: 'numeric',
    timeZone: viewer.business.timezone,
  })
  return (
    <div className="dashboard">
      <section className="hero">
        <Landscape />
        <div className="hero-copy">
          <p className="flex items-center gap-2">
            <CalendarDays size={17} />
            {date}
          </p>
          <h1>Welcome back, {viewer.name.split(' ')[0]}!</h1>
          <Link to="/profile" className="hero-link">
            <UserRound size={18} />
            My profile
            <ChevronRight size={16} />
          </Link>
        </div>
      </section>
      <section className="workspace">
        <h2>My workspace</h2>
        <div className="module-grid">
          {modules.slice(0, 3).map(({ path, color, label, Icon, description }) => (
            <Link to={path} key={path} className={'panel module ' + color}>
              <div className="flex items-center justify-between">
                <span className="tile-icon">
                  <Icon size={24} />
                </span>
                <ArrowUpRight className="jump" size={20} />
              </div>
              <div>
                <h3>{label}</h3>
                <p>{description}</p>
              </div>
              <span className="pending">Coming soon</span>
            </Link>
          ))}
        </div>
      </section>
      <div className="overview">
        <Allocation />
        <section className="panel team">
          <div className="panel-heading">
            <h2>Active partners</h2>
            <Link to="/partners">
              View all <ArrowRight size={16} />
            </Link>
          </div>
          {!active ? (
            <p>Loading partners…</p>
          ) : (
            <ul>
              {active.slice(0, 3).map((p) => (
                <li key={p.id}>
                  <Avatar name={p.name} />
                  <b>
                    {p.name}
                    {p.id === viewer.id ? ' (you)' : ''}
                  </b>
                  <span>{roleLabel[p.role]}</span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  )
}
export function Pending({ item }: { item: (typeof modules)[number] }) {
  const { color, label, Icon, detail } = item
  return (
    <div className="page narrow">
      <section className={'panel preview ' + color}>
        <span className="tile-icon">
          <Icon size={38} />
        </span>
        <span className="pending">Coming soon</span>
        <h1>{label}</h1>
        <p>{detail}</p>
        <Link to="/" className="primary">
          Back to home
          <ArrowRight size={18} />
        </Link>
      </section>
      {item.path === '/financials' && <Allocation />}
    </div>
  )
}
