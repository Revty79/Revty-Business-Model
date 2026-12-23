import { it } from 'vitest'
import { calculate, type Scenario } from '../packages/shared/finance.js'
import { blank } from '../packages/shared/examples.js'

it('10,000 reproducible scenarios (xorshift32 seed 0x52e72026)', () => {
  let state = 0x52e72026
  function next(n: number) {
    state ^= state << 13
    state ^= state >>> 17
    state ^= state << 5
    return (state >>> 0) % n
  }
  const dollars = (v: bigint) => String(v / 100n) + '.' + String(v % 100n).padStart(2, '0')
  for (let i = 0; i < 10000; i++) {
    const check = (ok: boolean, label: string) => {
      if (!ok) throw Error('0x52e72026 case ' + i + ' failed ' + label)
    }
    const count = next(14) + 1
    const gross = i % 9 === 0 ? 0n : BigInt(next(1000000000)) * (i % 13 === 0 ? 100000000000000n : 1n)
    const costs = i % 7 === 0 ? gross : i % 6 === 0 ? 0n : BigInt(next(900000000))
    const owner = next(count)
    const times = Array.from({ length: count }, () =>
      i % 11 === 0 ? 0 : next(5) === 0 ? 0 : next(14000) + 1,
    )
    if (count > 1 && i % 2 === 0) times[1] = times[0]
    const s: Scenario = {
      ...blank('2026-12'),
      revenue: [{ id: 'r', amount: dollars(gross), description: '' }],
      expenses: [{ id: 'e', category: 'Equipment', amount: dollars(costs), description: '' }],
      participants: times.map((minutes, j) => ({
        id: 'id' + j,
        name: 'Team ' + j,
        role: j === owner ? 'OWNER' : next(3) ? 'PARTNER' : 'MANAGER',
        minutes,
      })),
    }
    const r = calculate(s),
      profit = gross > costs ? gross - costs : 0n
    const allocations = [r.owner, r.reserve, r.pool].map(BigInt)
    check(
      allocations.every((x) => x >= 0n && x <= profit),
      'allocation bounds',
    )
    check(allocations.reduce((a, b) => a + b) === profit, 'exact allocation')
    const time = BigInt(times.reduce((a, b) => a + b, 0))
    const pool = time ? BigInt(r.pool) : 0n
    check(BigInt(r.undistributed) === BigInt(r.pool) - pool, 'unassigned pool')
    let paid = 0n,
      labor = 0n
    const equal = new Map<number, bigint>()
    for (const p of r.participants) {
      const amount = BigInt(p.labor),
        owned = BigInt(p.ownership)
      check(
        amount >= 0n && owned >= 0n && BigInt(p.combined) === amount + owned,
        'nonnegative compensation',
      )
      check(p.minutes > 0 || amount === 0n, 'zero time')
      check(owned === (p.role === 'OWNER' ? BigInt(r.owner) : 0n), 'ownership')
      if (time) {
        const n = pool * BigInt(p.minutes)
        check(amount === n / time || amount === (n + time - 1n) / time, 'exact weighted quota')
      }
      const reference = equal.get(p.minutes) ?? amount
      check(amount >= reference - 1n && amount <= reference + 1n, 'equal participation')
      equal.set(p.minutes, amount)
      labor += amount
      paid += BigInt(p.combined)
    }
    check(labor === pool && labor === BigInt(r.distributed), 'worker pool')
    check(paid + BigInt(r.reserve) + BigInt(r.undistributed) === profit, 'overall reconciliation')
    check(JSON.stringify(r) === JSON.stringify(calculate(s)), 'repeatability')
    s.participants.reverse()
    check(JSON.stringify(r) === JSON.stringify(calculate(s)), 'order independence')
    for (const p of s.participants) p.role = p.id === 'id' + ((owner + 1) % count) ? 'OWNER' : 'PARTNER'
    check(
      calculate(s).participants.every((p, j) => p.labor === r.participants[j].labor),
      'role neutrality',
    )
  }
}, 60000)
