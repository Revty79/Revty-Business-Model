import type { Scenario } from './finance.js'

export function blank(month: string): Scenario {
  return {
    name: 'Untitled scenario',
    month,
    description: '',
    notes: '',
    reserve: '0',
    cash: '',
    target: '',
    revenue: [],
    expenses: [],
    participants: [{ id: 'p01', name: 'Owner', minutes: 0, role: 'OWNER' }],
  }
}

function example(
  name: string,
  revenue: string,
  expenses: string,
  hours: number[],
  description: string,
): Scenario {
  const start = blank('2026-01')
  return {
    ...start,
    name,
    description,
    revenue: [{ id: 'r01', description: 'Monthly sales', amount: revenue }],
    expenses:
      expenses === '0'
        ? []
        : [{ id: 'e01', description: 'Monthly operating costs', category: 'Other', amount: expenses }],
    participants: hours.map((h, i) => ({
      id: 'p0' + (i + 1),
      name:
        i === 0
          ? 'Owner'
          : hours.length === 2
            ? 'Partner A'
            : ['Owner', 'Manager', 'Partner A', 'Partner B'][i],
      role: i === 0 ? 'OWNER' : i === 1 && hours.length > 2 ? 'MANAGER' : 'PARTNER',
      minutes: h * 60,
    })),
  }
}
export const examples = [
  example(
    'Standard profitable month',
    '50000',
    '20000',
    [160, 120, 120, 100],
    'Four people share the worker pool by time. The owner also receives ownership income.',
  ),
  example(
    'Break-even month',
    '20000',
    '20000',
    [100, 100, 100, 100],
    'Revenue covers expenses exactly. There is no profit to share.',
  ),
  example(
    'Operating loss',
    '15000',
    '20000',
    [100, 100, 100, 100],
    'The business has a shortfall. Nobody receives negative compensation.',
  ),
  example(
    'Sole working partner',
    '30000',
    '10000',
    [0, 100],
    'The owner contributes no hours. One working partner receives the entire worker pool.',
  ),
  example(
    'Extraordinary profitability',
    '1100000',
    '100000',
    [100, 100, 100, 100],
    'The same rules apply without an earnings ceiling.',
  ),
  example(
    'Zero working hours',
    '10000',
    '0',
    [0, 0, 0, 0],
    'The worker pool remains undistributed. No reserve withdrawal or carry-forward occurs.',
  ),
  example(
    'Participation A · 500 hours',
    '50000',
    '20000',
    [160, 120, 120, 100],
    'With the same revenue and expenses, compare this month with Participation B.',
  ),
  example(
    'Participation B · 1,000 hours',
    '50000',
    '20000',
    [320, 240, 240, 200],
    'Doubling every person’s time leaves the pool unchanged and halves labor earnings per hour.',
  ),
]
