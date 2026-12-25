import { it } from 'vitest'
import { isDeepStrictEqual as same } from 'node:util'
import { blank } from '../packages/shared/examples.js'
import { calculate, percentage, cents } from '../packages/shared/finance.js'
import {
  allocate,
  monthly,
  worker,
  sum,
  targetProfit,
  reference,
} from '../packages/shared/allocation.js'
import { emptyPeriod, emptyYear, annual, methods } from '../packages/shared/annual.js'
function generator(seed: number) {
  let state = seed
  const next = (n: number) => {
    state ^= state << 13
    state ^= state >>> 17
    state ^= state << 5
    return (state >>> 0) % n
  }
  function rate() {
    const owner = next(5001)
    return next(4) ? { owner, growth: next(5001 - owner) } : { owner, growth: 5000 - owner }
  }
  function amount() {
    return !next(6)
      ? '0'
      : String(BigInt(next(90000)) * (!next(40) ? 10n ** 23n : 1n)) +
          '.' +
          String(next(100)).padStart(2, '0')
  }
  return { next, rate, amount }
}
function verify(i: number, b: boolean, label: string) {
  if (!b) throw Error('Reproduce case ' + i + ' · ' + label)
}
const big = BigInt
it('25,000 configurable months · xorshift32 0x6c202601', () => {
  const { next, rate, amount } = generator(0x6c202601)
  for (let i = 0; i < 25000; i++) {
    const s = blank('2026-01'),
      r = rate(),
      idle = !next(10)
    s.revenue = [{ id: 'sale', amount: amount(), description: '' }]
    s.expenses = [{ id: 'cost', amount: amount(), category: 'Other', description: '' }]
    s.participants = Array.from({ length: 1 + next(12) }, (_, j) => ({
      id: 'p' + j,
      name: 'Sample',
      role: j === 0 ? 'OWNER' : j % 2 ? 'MANAGER' : 'PARTNER',
      minutes: idle ? 0 : next(20000),
    }))
    s.reserve = amount()
    s.target = amount()
    const x = monthly(s, r),
      d = big(x.distributable),
      pool = big(x.pool)
    verify(
      i,
      r.owner + r.growth <= 5000 &&
        worker(r) >= 5000 &&
        big(x.owner) >= 0n &&
        big(x.reserve) >= 0n &&
        pool * 2n >= d,
      'floor',
    )
    verify(
      i,
      big(x.owner) + big(x.reserve) + pool === d &&
        big(x.closing) === cents(s.reserve) + big(x.reserve) &&
        d === big(x.paid) + big(x.reserve) + big(x.undistributed),
      'conservation',
    )
    verify(
      i,
      sum(x.participants.map((p) => big(p.labor))) + big(x.undistributed) === pool &&
        x.participants.every((p) => big(p.labor) >= 0n),
      'labor',
    )
    verify(
      i,
      same(x, monthly(s, r)) &&
        same(x, monthly({ ...s, participants: [...s.participants].reverse() }, r)),
      'reproduction',
    )
    const old = calculate(s),
      { allocation: _, ...baseline } = monthly(s, reference)
    verify(i, same({ ...baseline, version: old.version }, old), 'historical control')
    const roles = monthly(
      {
        ...s,
        participants: s.participants.map((p) => ({
          ...p,
          role: p.role === 'OWNER' ? 'OWNER' : p.role === 'MANAGER' ? 'PARTNER' : 'MANAGER',
        })),
      },
      r,
    )
    verify(
      i,
      roles.participants.every((p, j) => p.labor === x.participants[j].labor),
      'role',
    )
    if (x.minutes) {
      const goal = (cents(s.target) * big(x.minutes) + 59n) / 60n,
        n = targetProfit(goal, r)
      verify(
        i,
        big(x.targetRevenue!) === n + big(x.expenses) &&
          allocate(n, r).workers >= goal &&
          (!n || allocate(n - 1n, r).workers < goal),
        'target',
      )
    }
  }
}, 120000)
it('10,000 annual simulations · xorshift32 0x6c202602', () => {
  const { next, rate, amount } = generator(0x6c202602)
  for (let i = 0; i < 10000; i++) {
    const s = emptyYear(2026),
      idle = !next(13)
    s.people = Array.from({ length: 1 + next(10) }, (_, j) => ({
      id: 'p' + j,
      name: 'Simulated',
      role: !j ? 'OWNER' : j % 2 ? 'PARTNER' : 'MANAGER',
    }))
    s.retention = {
      method: methods[next(methods.length)],
      balance: amount(),
      months: next(20) + 1,
      percent: next(10001),
      assumption: 'Forecast',
    }
    s.opening = amount()
    s.protected = amount()
    if (!next(5)) {
      s.release = s.protected
      s.releaseReason = 'Model release'
    }
    s.months = s.months.map(() => {
      const m = emptyPeriod(s.people)
      m.time.forEach((p) => (p.minutes = idle || !next(5) ? 0 : next(30000)))
      m.commit = amount()
      if (!next(3)) m.settle = m.commit
      return {
        ...m,
        rate: rate(),
        sales: amount(),
        costs: amount(),
        growth: amount(),
        emergency: amount(),
        add: !next(8) ? amount() : '0',
        remove: !next(9) ? amount() : '0',
        reason: 'Simulated',
      }
    })
    const a = annual(s)
    verify(
      i,
      a.months.every(
        (m) =>
          worker(m.rate) >= 5000 &&
          m.rate.owner + m.rate.growth <= 5000 &&
          big(m.pool) * 2n >= big(m.distributable) &&
          big(m.pool) + big(m.reserve) + big(m.owner) === big(m.distributable) &&
          big(m.owner) >= 0n &&
          big(m.reserve) >= 0n &&
          big(m.distributed) + big(m.undistributed) === big(m.pool) &&
          m.participants.every((p) => big(p.labor) >= 0n),
      ),
      'months',
    )
    verify(
      i,
      big(a.opening) + cents(s.protected) + big(a.reserve) + big(a.added) ===
        big(a.protectedClosing) +
          big(a.closing) +
          big(a.growth) +
          big(a.emergency) +
          big(a.removed) +
          big(a.settled) +
          big(a.surplus),
      'reserve',
    )
    verify(
      i,
      big(a.owner) === sum(a.months.map((m) => big(m.owner))) &&
        big(a.combined) === big(a.monthly) + big(a.surplus) + big(a.owner) &&
        big(a.protectedClosing) >= cents(s.protected) - cents(s.release),
      'protection and ownership',
    )
    verify(
      i,
      big(a.eligible) === big(a.surplus) + big(a.pending) &&
        big(a.eligible) <= big(a.base) &&
        big(a.eligible) >= 0n &&
        big(a.closing) >= 0n &&
        a.surplus === (a.minutes ? a.eligible : '0'),
      'surplus limits',
    )
    verify(
      i,
      sum(a.statements.map((p) => big(p.surplus))) === big(a.surplus) &&
        sum(a.statements.map((p) => big(p.combined))) === big(a.combined),
      'distribution',
    )
    const minutes = sum(s.months.flatMap((m) => m.time.map((p) => big(p.minutes))))
    for (const p of a.statements) {
      const t = sum(s.months.map((m) => big(m.time.find((v) => v.id === p.id)!.minutes)))
      const floor = minutes ? (big(a.eligible) * t) / minutes : 0n
      verify(
        i,
        big(p.minutes) === t &&
          p.participation === percentage(t, minutes) &&
          big(p.surplus) >= floor &&
          big(p.surplus) <= floor + 1n,
        'annual share',
      )
    }
    verify(i, same(a, annual(s)), 'determinism')
    s.people.reverse()
    for (const m of s.months) m.time.reverse()
    verify(i, same(a, annual(s)), 'order')
    for (const p of s.people)
      if (p.role !== 'OWNER') p.role = p.role === 'MANAGER' ? 'PARTNER' : 'MANAGER'
    verify(
      i,
      annual(s).statements.every((p, j) => p.labor === a.statements[j].labor),
      'unweighted roles',
    )
  }
}, 120000)
