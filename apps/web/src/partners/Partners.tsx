import { useMemo, useState } from 'react'
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom'
import { ChevronRight, ContactRound, Mail, Search, UsersRound, UserPlus } from 'lucide-react'
import { roleLabel, type Person } from '../../../../packages/shared'
import { statusLabel, type Invitation } from '../../../../packages/shared/partners'
import { Avatar } from '../ui'
import { date, useRemote, type Props } from './common'
import { Invitations } from './Invitations'
import { Recommendations } from './Recommendations'

type PageProps = Props & { people: Person[] | null }
export function Partners(props: PageProps) {
  return props.viewer.role === 'PARTNER' ? <Directory {...props} /> : <Management {...props} />
}
function Management(props: PageProps) {
  const invites = useRemote<Invitation[]>('invitations')
  return <Directory {...props} invites={invites} />
}
function Directory({
  viewer,
  people,
  invites,
}: PageProps & { invites?: ReturnType<typeof useRemote<Invitation[]>> }) {
  const { pathname } = useLocation()
  const navigate = useNavigate()
  const [query, setQuery] = useState(''),
    [filter, setFilter] = useState('ALL'),
    [sort, setSort] = useState('Role')
  const results = useMemo(() => {
    const text = query.trim().toLowerCase()
    const subset = (people ?? []).filter(
      (p) =>
        (filter === 'ALL' || p.role === filter || p.status === filter) &&
        [p.name, p.title, roleLabel[p.role]].some((s) => s.toLowerCase().includes(text)),
    )
    if (sort === 'Name') subset.sort((a, b) => a.name.localeCompare(b.name))
    if (sort === 'Newest') subset.sort((a, b) => b.joinedAt.localeCompare(a.joinedAt))
    if (sort === 'Oldest') subset.sort((a, b) => a.joinedAt.localeCompare(b.joinedAt))
    if (sort === 'Status') subset.sort((a, b) => a.status.localeCompare(b.status))
    return subset
  }, [people, query, filter, sort])
  const options: Record<string, string> = {
    ALL: invites ? 'All partners' : 'Active directory',
    ACTIVE: 'Active',
    ...(invites ? { INACTIVE: 'Inactive', FORMER: 'Former' } : {}),
    OWNER: 'Owners',
    MANAGER: 'Managers',
    PARTNER: 'Regular partners',
    ...(invites ? { PENDING: 'Pending invitations' } : {}),
  }
  const stats = [
    ['ALL', invites ? 'Registered' : 'Active partners'],
    ...(invites
      ? [
          ['ACTIVE', 'Active'],
          ['INACTIVE', 'Inactive'],
          ['FORMER', 'Former'],
          ['PENDING', 'Pending invites'],
        ]
      : []),
    ['MANAGER', invites ? 'Managers' : 'Active managers'],
  ]
  function choose(value: string) {
    if (value === 'PENDING') navigate('/partners/invitations?status=Pending')
    else setFilter(value)
  }
  return (
    <div className="partner-area page">
      <div className="team-between team-heading">
        <div>
          <h1>Partners</h1>
          <p>{viewer.business.name}</p>
        </div>
        {invites && pathname !== '/partners/invitations' && (
          <Link className="primary" to="/partners/invitations">
            <UserPlus size={18} />
            Invite partner
          </Link>
        )}
      </div>
      <nav className="team-tabs" aria-label="Partners">
        <NavLink end to="/partners">
          <UsersRound size={17} />
          Directory
        </NavLink>
        {invites && (
          <NavLink to="/partners/invitations">
            <Mail size={17} />
            Invitations
          </NavLink>
        )}
        <NavLink to="/partners/recommendations">
          <ContactRound size={17} />
          Recommendations
        </NavLink>
      </nav>
      {pathname === '/partners/recommendations' ? (
        <Recommendations viewer={viewer} />
      ) : pathname === '/partners/invitations' && invites ? (
        invites.data ? (
          <Invitations viewer={viewer} items={invites.data} reload={invites.retry} />
        ) : (
          invites.loading
        )
      ) : !people ? (
        <p>Loading partners…</p>
      ) : (
        <>
          <div className="team-counts">
            {stats.map(([key, label]) => (
              <button
                key={key}
                className="panel"
                aria-pressed={key === filter}
                onClick={() => choose(key)}
              >
                <span>{label}</span>
                <b>
                  {key === 'PENDING'
                    ? (invites?.data?.filter((i) => i.status === 'Pending').length ?? '—')
                    : people.filter((p) => key === 'ALL' || p.role === key || p.status === key).length}
                </b>
              </button>
            ))}
          </div>
          <section className="panel directory">
            <div className="team-query">
              <label className="search-team">
                <Search size={18} />
                <input
                  aria-label="Search partners"
                  type="search"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search name, role or position"
                />
              </label>
              <select
                aria-label="Filter partners"
                value={filter}
                onChange={(e) => choose(e.target.value)}
              >
                {Object.entries(options).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </select>
              <select aria-label="Sort partners" value={sort} onChange={(e) => setSort(e.target.value)}>
                {['Role', 'Name', 'Newest', 'Oldest', 'Status'].map((k) => (
                  <option key={k} value={k}>
                    Sort by {k.toLowerCase()}
                  </option>
                ))}
              </select>
            </div>
            <div className="team-between directory-note">
              <small>
                {results.length} {results.length === 1 ? 'person' : 'people'} · Select a profile for
                details
              </small>
              <Link className="text-btn" to={'/partners/' + viewer.id}>
                My history
              </Link>
            </div>
            {results.length ? (
              <ul>
                {results.map((p) => (
                  <li key={p.id}>
                    <Link to={'/partners/' + p.id} className="directory-person">
                      <Avatar name={p.name} />
                      <div>
                        <b>
                          {p.name}
                          {viewer.id === p.id ? ' (you)' : ''}
                        </b>
                        <p>{p.title || 'No position set'}</p>
                      </div>
                      <span className={'role-chip role-' + p.role}>{roleLabel[p.role]}</span>
                      <span className={'status-text status-' + p.status}>{statusLabel[p.status]}</span>
                      <small>Joined {date(p.joinedAt, viewer.business.timezone)}</small>
                      <ChevronRight size={19} />
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <div className="team-tip">
                <h3>No partners match this view</h3>
                <button
                  className="text-btn"
                  onClick={() => {
                    setQuery('')
                    setFilter('ALL')
                  }}
                >
                  Clear search and filters
                </button>
              </div>
            )}
          </section>
        </>
      )}
    </div>
  )
}
