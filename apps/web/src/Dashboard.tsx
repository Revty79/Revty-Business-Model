import { Clock } from './time/Clock'
import { TimeGate } from './time/state'
import {
  Boxes,
  Lightbulb,
  BookOpen,
  ArrowRight,
  ArrowUpRight,
  MessageSquare,
  CalendarDays,
  ChartColumn,
  ChevronRight,
  Clock3,
  Wallet,
  UsersRound,
  Settings2,
  House,
  ClipboardList,
  UserRound,
  LockKeyhole,
  Calculator,
} from 'lucide-react'
import { Link } from 'react-router-dom'
import { roleLabel, type Person, type Viewer } from '../../../packages/shared'
import { shares } from '../../../packages/shared/rules'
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
      'Choose available shifts, see who you’re working with, and exchange shifts with other partners.',
  },
  {
    path: '/time',
    label: 'Time',
    Icon: Clock3,
    color: 'teal',
    description: 'Track your working hours.',
    detail: 'Clock in and out, review accepted hours, and request corrections.',
  },
  {
    path: '/financials',
    label: 'Financials',
    Icon: Wallet,
    color: 'orange',
    description: 'Inspect cash, costs and reserves.',
    detail: 'Inspect recorded business activity.',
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
  { path: '/tasks', label: 'Tasks', Icon: ClipboardList },
  { path: '/inventory', label: 'Inventory', Icon: Boxes },
  { path: '/ideas', label: 'Ideas & Decisions', Icon: Lightbulb },
  { path: '/training', label: 'Training', Icon: BookOpen },
  { path: '/messages', label: 'Messages', Icon: MessageSquare },
  modules[3],
  { path: '/simulator', label: 'Simulator', Icon: Calculator },
  { path: '/administration', label: 'Administration', Icon: Settings2 },
]
export function Allocation() {
  return (
    <section className="panel allocation">
      <div className="panel-heading">
        <h2>Profit sharing</h2>
        <span className="flex items-center gap-1.5">
          <LockKeyhole size={15} />
          Original reference
        </span>
      </div>
      <div className="split-content">
        <svg className="donut" aria-hidden="true" viewBox="0 0 100 100">
          {[shares.workers, shares.reserve, shares.owner].map((value, i, all) => (
            <circle
              key={i}
              cx="50"
              cy="50"
              r="42"
              fill="none"
              stroke={['#6162ea', '#2cb4a3', '#ffb65f'][i]}
              pathLength="100"
              transform="rotate(-90 50 50)"
              strokeDasharray={String(value - 0.5) + ' ' + String(100 - value + 0.5)}
              strokeDashoffset={-all.slice(0, i).reduce((sum, n) => sum + n, 0)}
            />
          ))}
        </svg>
        <ul className="legend">
          {['Working partners', 'Growth & reserve', 'Ownership'].map((name, i) => (
            <li key={name}>
              <i />
              {name}
              <b>{[shares.workers, shares.reserve, shares.owner][i]}%</b>
            </li>
          ))}
        </ul>
      </div>
      <p>Applies to positive monthly profit after expenses.</p>
      <Link className="text-btn" to="/financial-models">
        Published financial models
      </Link>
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
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
            {viewer.role === 'OWNER' && (
              <Link to="/simulator" className="hero-link">
                <Calculator size={18} />
                Simulator
                <ChevronRight size={16} />
              </Link>
            )}
            <Link to="/profile" className={viewer.role === 'OWNER' ? 'home-profile' : 'hero-link'}>
              <UserRound size={18} />
              My profile
              <ChevronRight size={16} />
            </Link>
          </div>
        </div>
      </section>
      <TimeGate>
        <Clock />
      </TimeGate>
      <section className="workspace">
        <div className="panel-heading">
          <h2>My workspace</h2>
          <Link className="secondary" to="/inventory">
            <Boxes size={17} /> Inventory
          </Link>
        </div>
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
              <span className="pending">
                {path === '/time'
                  ? 'Open time'
                  : path === '/schedule'
                    ? 'Open schedule'
                    : 'Open financials'}
              </span>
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
    </div>
  )
}
