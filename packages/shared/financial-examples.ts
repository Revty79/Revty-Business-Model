import { emptyYear, emptyPeriod, type Year, methods } from './annual.js'
import { reference, type Allocation } from './allocation.js'

export const configurations: [string, Allocation][] = [
  ['Reference 10/20/70', reference],
  ['Equal 25/25', { owner: 2500, growth: 2500 }],
  ['Half ownership', { owner: 5000, growth: 0 }],
  ['Half growth', { owner: 0, growth: 5000 }],
  ['All labor', { owner: 0, growth: 0 }],
  ['5/15/80', { owner: 500, growth: 1500 }],
]
// Reconcile each person's exact annual minutes over twelve actual input rows.
export function adopted(): Year {
  const s = emptyYear(2026)
  s.name = 'Adopted example · $600,000'
  s.notes =
    'Fictional calendar year. Twelve $50,000 monthly profits, $30,000 equipment spending and a $30,000 protection target.'
  s.people = ['Owner', 'Partner A', 'Partner B', 'Partner C', 'Partner D'].map((name, i) => ({
    name,
    id: 'p0' + (i + 1),
    role: i === 0 ? 'OWNER' : i === 1 ? 'MANAGER' : 'PARTNER',
  }))
  s.months = s.months.map((_, index) => {
    const m = emptyPeriod(s.people)
    m.sales = '75000'
    m.costs = '25000'
    for (const [j, row] of m.time.entries()) row.minutes = [1200, 2000, 1800, 1600, 1400][j] * 5
    if (index === 5) m.growth = '30000'
    return m
  })
  s.retention.method = 'Fixed balance'
  s.retention.balance = '30000'
  return s
}
export function examplesAnnual() {
  const rows = [adopted()]
  const add = (name: string, patch: (s: Year) => void) => {
    const s = adopted()
    s.name = name
    s.notes =
      'Fictional comparison against the adopted example. Review assumptions before drawing conclusions.'
    patch(s)
    rows.push(s)
  }
  for (const [name, rate] of configurations.slice(1))
    add(name, (s) => s.months.forEach((m) => (m.rate = { ...rate })))
  for (const method of methods.slice(1))
    add('Protection · ' + method, (s) => {
      s.retention = {
        ...s.retention,
        method,
        percent: 2500,
        months: 2,
        assumption: 'Projected cost of a planned shutdown.',
      }
    })
  add('Protection shortfall', (s) => (s.retention.balance = '140000'))
  add('Join in July · leave in October', (s) =>
    s.months.forEach((m, j) => {
      if (j < 6) m.time[1].minutes = 0
      if (j >= 10) m.time[2].minutes = 0
    }),
  )
  add('Owner records no labor', (s) => s.months.forEach((m) => (m.time[0].minutes = 0)))
  add('Midyear configuration change', (s) =>
    s.months.slice(6).forEach((m) => (m.rate = { owner: 1250, growth: 1750 })),
  )
  add('Losses and unfunded plans', (s) => {
    s.months[0].sales = '0'
    s.months[0].growth = '8000'
    s.months[7].sales = '18000'
    s.months[10].commit = '7000'
    s.months[11].settle = '4000'
  })
  add('No annual work', (s) => s.months.forEach((m) => m.time.forEach((p) => (p.minutes = 0))))
  add('Previously protected funds', (s) => {
    s.protected = '20000'
    s.opening = '9000'
  })
  return rows
}
