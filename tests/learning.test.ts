import { describe, it, expect } from 'vitest'
import {
  blank,
  unrestricted,
  vacant,
  type Revision,
  type Fact,
  safeLink,
  procedureSteps,
  matches,
} from '../packages/shared/learning.js'
import { gate, type Work } from '../apps/api/src/training/eligibility.js'
import { type Library, standing, renewUntil, deadline } from '../apps/api/src/training/library.js'
import { grade } from '../apps/api/src/training/assessment.js'
import { localInstant, hour } from '../packages/shared/time.js'

const zone = 'America/Denver'
const user = 'worker',
  now = localInstant('2026-03-30T10:00', zone)
const start = localInstant('2026-03-31T22:00', zone)
const midnight = localInstant('2026-04-01T00:00', zone)
const revision = (id: string): Revision => ({
  id,
  itemId: id,
  kind: 'Qualification',
  authorId: 'author',
  number: 1,
  at: now,
  effective: now,
  stage: 'Published',
  change: 'Minor clarification',
  reason: '',
  data: { ...blank(), title: id },
})
function model() {
  const keys = ['Permit', 'Console', 'Packing'].map(revision)
  const l = {
    zone,
    c: {
      now: new Date(now),
      me: { id: user },
      people: [{ id: user, status: 'ACTIVE', role: 'PARTNER' }],
    },
    items: keys.map((current) => ({ id: current.itemId, current, history: [current] })),
    revisions: new Map(keys.map((v) => [v.id, v])),
    facts: [] as Fact[],
  } as unknown as Library
  const w: Work = {
    start,
    end: midnight + hour,
    seats: [],
    id: 'overnight',
    access: { ...unrestricted(), required: ['Permit'] },
  }
  const award = (id: string, until: number | null = null, effective = now, state = 'Qualified') =>
    l.facts.unshift({
      id: id + l.facts.length,
      kind: 'Credential',
      revisionId: id,
      itemId: id,
      userId: user,
      actorId: 'reviewer',
      state,
      effective,
      until,
      at: now,
      data: {},
      workId: null,
      parentId: null,
    })
  return { l, w, keys, award, check: () => gate(l, w, user, 1) }
}
describe('Dated authorization, search and assessments', () => {
  it('checks local calendar expiry across daylight saving time', () => {
    const { l, keys } = model()
    keys[0].data.renew = 1
    const spring = deadline(l, '2026-03-08')!
    expect(+renewUntil(l, keys[0], spring)! - +spring).toBe(23 * hour)
    expect(+deadline(l, '2026-11-01', true)! - +deadline(l, '2026-11-01')!).toBe(25 * hour)
    expect(+deadline(l, '2026-03-31', true)!).toBe(midnight)
  })
  it('distinguishes expiring now, expired at start and invalid during a cross-month assignment', () => {
    const { l, keys, award, check, w } = model()
    award('Permit', midnight)
    expect(standing(l, user, keys[0]).status).toBe('Expiring soon')
    expect(check().messages.join()).toContain('Expires during work')
    w.access.whole = false
    expect(check().allowed).toBe(true)
    w.start = midnight
    expect(check().messages.join()).toContain('expires before shift')
    expect(standing(l, user, keys[0], midnight).status).toBe('Expired')
  })
  it('permits validity ending at the exact end of work', () => {
    const { award, check, w } = model()
    award('Permit', w.end)
    expect(check().allowed).toBe(true)
  })
  it('supports adjoining renewal periods and rejects gaps even if both endpoints are valid', () => {
    const { award, check } = model()
    award('Permit', midnight)
    award('Permit', null, midnight + 60_000)
    expect(check().messages.join()).toContain('gap')
    award('Permit', null, midnight)
    expect(check().allowed).toBe(true)
  })
  it('checks the selected position, alternatives, all mandatory requirements and non-blocking preferences', () => {
    const { award, check, l, w } = model()
    w.access.any = ['Console', 'Packing']
    w.access.positions = [
      { ...vacant(1), required: ['Console'] },
      { ...vacant(2), preferred: ['Console'] },
    ]
    award('Packing')
    expect(check().allowed).toBe(false)
    award('Permit')
    expect(check().allowed).toBe(false)
    expect(gate(l, w, user, 2)).toMatchObject({ preferred: ['Console'], allowed: true })
    award('Console')
    expect(check().allowed).toBe(true)
  })
  it.each(['Suspended', 'Renewal required', 'Revoked'])(
    'takes precedence over an earlier award for %s',
    (state) => {
      const { award, check, l, keys } = model()
      award('Permit')
      award('Permit', null, now, state)
      expect(standing(l, user, keys[0]).status).toBe(state)
      expect(check().allowed).toBe(false)
    },
  )
  it('does not count an acknowledgment expiring during a specialist job', () => {
    const { award, check, l, keys } = model()
    keys[0].data.prerequisites = ['Packing']
    keys[2].kind = 'Procedure'
    award('Permit')
    award('Packing', midnight)
    l.facts[0].kind = 'Acknowledgment'
    expect(check().allowed).toBe(false)
  })
  it('keeps required answers decisive and grades sets without relying on input order', () => {
    const r = revision('Quiz')
    const q = {
      prompt: 'Which?',
      type: 'Multiple choice' as const,
      options: ['A', 'B', 'C'],
      correct: [0, 2],
      required: true,
      explanation: 'Check the proof',
    }
    r.data.pass = 0
    r.data.modules = [{ title: 'One', body: '', exercise: '', reading: [], questions: [q] }]
    expect(grade(r, 0, [[2, 0]]).state).toBe('Passed')
    expect(grade(r, 0, [[0]]).state).toBe('Practice needed')
    expect(() => grade(r, 0, [[2, 2]])).toThrow()
    expect(() => grade(r, 0, [[9]])).toThrow()
  })
  it('accepts only HTTPS and supported internal links and copies procedure checks in order', () => {
    expect(safeLink('/tasks/item/abc')).toBe(true)
    expect(safeLink('https://example.test/guide')).toBe(true)
    for (const path of [
      '//bad.test',
      'javascript:alert(1)',
      'data:text/html,abc',
      '/training/../../',
      'https://user@example.test',
    ])
      expect(safeLink(path)).toBe(false)
    const r = revision('Proof')
    r.data.blocks = [
      { type: 'Ordered steps', text: 'Compare\nInspect', href: '' },
      { type: 'Optional checks', text: 'Photograph', href: '' },
    ]
    expect(procedureSteps(r.data)).toEqual([
      { text: 'Compare', required: true },
      { text: 'Inspect', required: true },
      { text: 'Photograph', required: false },
    ])
    expect(matches(r, 'proof INSPECT')).toBeGreaterThan(0)
    expect(matches(r, 'missing')).toBe(0)
  })
})
