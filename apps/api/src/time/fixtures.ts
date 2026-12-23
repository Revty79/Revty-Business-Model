import { hour, localInstant, dayOf, type Pause } from '../../../../packages/shared/time.js'
import { Temporal } from '@js-temporal/polyfill'
import type { Tx } from '../security.js'
import { timeZone, snapshot } from './core.js'
import type { WorkSession } from '../../generated/client.js'

// Stable identifiers and relative instants. Only the guarded disposable seed invokes this stage.
export async function seedTime(tx: Tx, reference: Date) {
  await timeZone(tx)
  const now = +reference,
    zone = 'America/Denver',
    day = 24 * hour
  let counter = 0
  const id = () => '74000000-0000-4000-8000-' + String(++counter).padStart(12, '0')
  const members = await tx.membership.findMany({ orderBy: { id: 'asc' } })
  const user = (i: number) => members[i].userId
  const businessId = members[0].businessId
  const cats = await tx.workCategory.findMany({ orderBy: { id: 'asc' } })
  const anchor = Temporal.PlainYearMonth.from(dayOf(now, zone).slice(0, 7))
  const month = (n: number) => localInstant(String(anchor.subtract({ months: n })) + '-01T00:00', zone)
  const titles = [
    'Reviewed supplier invoices',
    'Planned the studio launch',
    'Prepared prototype samples',
    'Packed illustration orders',
    'Helped customers choose colors',
    'Printed the winter catalog',
    'Repaired the studio lights',
    'Organized design files',
    'Checked archive inventory',
  ]
  const events: import('../../generated/client.js').Prisma.AuditEventCreateManyInput[] = []
  function session(
    i: number,
    start: number,
    hours: number,
    state = 'Accepted',
    method = 'Clock',
    pauses: Pause[] = [],
    flag = '',
    author = i,
  ) {
    const end = state === 'Open' ? null : new Date(start + hours * hour)
    const row: WorkSession = {
      id: id(),
      memberId: members[i].id,
      authorId: user(author),
      start: new Date(start),
      end,
      method,
      summary: end && state !== 'Summary required' ? titles[i] : '',
      version: 1,
      state,
      flag,
      pauses,
      createdAt: new Date(method === 'Manual' ? +end! : start),
      confirmedAt: null,
    }
    sessions.push(row)
    const category = cats[(i + 1) % 8]
    activities.push({
      id: id(),
      sessionId: row.id,
      createdAt: new Date(start + 60000),
      categoryId: category.id,
      label: category.name,
      text: titles[i],
      done: true,
    })
    if (method === 'Clock') {
      const event = (action: string, at: number) => ({
        id: id(),
        sessionId: row.id,
        actorId: user(i),
        action,
        at: new Date(at),
      })
      clocks.push(event('Clock in', start))
      for (const p of pauses) {
        clocks.push(event('Pause', p.start))
        if (p.end) clocks.push(event('Resume', p.end))
      }
      if (end) clocks.push({ ...event('Clock out', +end), snapshot: snapshot(row) })
    }
    return row
  }
  const sessions: WorkSession[] = []
  const activities: import('../../generated/client.js').Prisma.WorkActivityCreateManyInput[] = []
  const clocks: import('../../generated/client.js').Prisma.ClockEventCreateManyInput[] = []
  for (const n of [3, 2, 1]) {
    for (let i = 0; i < 9; i++) {
      const start = month(n) + (4 + i) * day + 8 * hour
      session(i, start, 4 + i / 2, 'Accepted', 'Clock', [
        { start: start + 2 * hour, end: start + 2.25 * hour },
      ])
      session(i, start + day * 10, 2 + i / 3)
    }
    if (n > 1) session(3, month(n - 1) - 2 * hour, 4)
  }
  // A guaranteed month crossing and two separate sessions on a local working day.
  session(4, month(1) - 2 * hour, 4, 'Accepted', 'Clock', [
    { start: month(1) - hour / 2, end: month(1) + hour / 2 },
  ])
  session(0, month(1) + 18 * day + 8 * hour, 3)
  session(0, month(1) + 18 * day + 13 * hour, 3)
  for (let i = 0; i < 8; i++) session(i, now - (i === 6 ? 38 : 14 + i) * hour, 2 + i / 2)
  const owner = session(0, now - 2 * hour, 0, 'Open')
  session(1, now - 3 * hour, 0, 'Open')
  session(3, now - 4 * hour, 0, 'Open', 'Clock', [{ start: now - 0.5 * hour, end: null }])
  const forgotten = session(6, now - 27 * hour, 0, 'Open', 'Clock', [], 'Reconcile')
  const long = session(5, now - 3 * day, 17, 'Needs review', 'Clock', [], 'Long session')
  const missing = session(7, now - 45 * hour, 3, 'Summary required')
  const manual = session(3, now - 4 * day, 6, 'Accepted', 'Manual')
  const pending = session(4, now - 3 * day, 5, 'Needs review', 'Manual')
  const own = session(0, now - 3 * day, 2, 'Needs review', 'Manual')
  const earlier = session(0, month(3) + day * 2, 3, 'Accepted', 'Manual')
  const approved = session(1, now - 5 * day, 6)
  const rejected = session(2, now - 4 * day, 6)
  const correction = session(3, now - 2 * day, 8)
  const contested = session(4, now - 5 * day, 5)
  const managed = session(5, now - 6 * day, 5)
  for (const s of [approved, rejected, correction, managed]) s.version = 2
  approved.end = new Date(+approved.end! - hour * 0.75)
  await tx.workSession.createMany({ data: sessions.map((s) => ({ ...s, pauses: s.pauses as Pause[] })) })
  await tx.clockEvent.createMany({ data: clocks })
  await tx.workActivity.createMany({ data: activities })
  const audit = (actor: number, action: string, targetId: string, at: number) => ({
    id: id(),
    actorId: user(actor),
    businessId,
    action,
    targetId,
    targetType: 'WorkSession',
    occurredAt: new Date(at),
    changes: {},
  })
  async function request(
    s: WorkSession,
    actor: number,
    kind: string,
    state = 'Pending',
    reviewer = 0,
    override = false,
  ) {
    const at = +s.end! + hour
    const original = snapshot(s === approved ? { ...s, end: new Date(+s.end! + 0.75 * hour) } : s)
    const adjustment = kind === 'Correction' ? -0.75 * hour : 0
    const proposed = { ...original, end: original.end! + adjustment, net: original.net + adjustment }
    const reason =
      kind === 'Correction'
        ? 'A personal errand was included in the final 45 minutes.'
        : kind === 'Long session'
          ? 'Extended print run for an exhibition.'
          : 'Worked at an event without a connection.'
    const q = await tx.timeRequest.create({
      data: {
        id: id(),
        sessionId: s.id,
        actorId: user(actor),
        kind,
        state,
        reason,
        original,
        proposed,
        adjustment,
        version: s.version,
        createdAt: new Date(at),
      },
    })
    events.push(audit(actor, 'TIME_REQUESTED', s.id, at))
    if (state !== 'Pending') {
      await tx.timeDecision.create({
        data: {
          id: id(),
          requestId: q.id,
          actorId: user(reviewer),
          action: state,
          at: new Date(at + hour),
          override,
          reason: override
            ? 'Sole operator before reviewers joined. Checked the event log.'
            : state === 'Rejected'
              ? 'Original packing log verifies the recorded time.'
              : 'Checked the work record.',
        },
      })
      events.push(audit(reviewer, override ? 'TIME_OWNER_OVERRIDE' : 'TIME_DECISION', s.id, at + hour))
    }
  }
  await request(earlier, 0, 'Manual entry', 'Accepted', 0, true)
  await request(manual, 3, 'Manual entry', 'Accepted', 2)
  await request(pending, 4, 'Manual entry')
  await request(own, 0, 'Manual entry')
  await request(long, 5, 'Long session')
  await request(approved, 1, 'Correction', 'Accepted', 0)
  await request(rejected, 2, 'Correction', 'Rejected', 1)
  await request(correction, 3, 'Correction')
  await request(managed, 1, 'Correction')
  await tx.timeDispute.create({
    data: {
      id: id(),
      sessionId: contested.id,
      reporterId: user(3),
      concern: 'Incorrect pause duration',
      version: 1,
      createdAt: new Date(now - day),
      messages: {
        create: {
          id: id(),
          actorId: user(3),
          action: 'Submitted',
          at: new Date(now - day),
          text: 'Please compare the break with the studio sign-out record.',
        },
      },
    },
  })
  await tx.timeReviewer.create({ data: { memberId: members[3].id } })
  events.push(audit(3, 'TIME_DISPUTE', contested.id, now - day), {
    ...audit(0, 'TIME_REVIEWER_ASSIGNED', members[3].id, now - 7 * day),
    targetType: 'Membership',
  })
  await tx.auditEvent.createMany({ data: events })
  for (const [i, sessionId, message, read] of [
    [0, owner.id, 'Your studio timer is running.', true],
    [0, pending.id, 'Manual entry ready for review.', false],
    [0, correction.id, 'Avery requested a correction.', false],
    [0, contested.id, 'Time concern submitted.', false],
    [0, forgotten.id, 'Check a forgotten clock-out.', false],
    [1, own.id, 'Owner time ready for review.', false],
    [3, own.id, 'You can independently review owner time.', false],
    [4, pending.id, 'Your entry was submitted.', true],
    [5, managed.id, 'Management requested a change to your time.', false],
    [7, missing.id, 'Complete your work summary.', false],
  ] as const)
    await tx.timeNotice.create({
      data: {
        id: id(),
        event: id(),
        userId: user(i),
        message,
        read,
        sessionId,
        at: new Date(now - 60000),
      },
    })
}
