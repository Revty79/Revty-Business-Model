import { type Tx } from '../security.js'
import { fields } from './store.js'
import { hour, zoned, localInstant } from '../../../../packages/shared/time.js'
import {
  initialPreferences,
  generate,
  type Definition,
  type Rule,
} from '../../../../packages/shared/schedule.js'

// Invoked only after the existing test-only Summit Studio clock fixtures.
export async function seedSchedule(tx: Tx, reference: Date) {
  const members = await tx.membership.findMany({ orderBy: { id: 'asc' } })
  const categories = await tx.workCategory.findMany({ orderBy: { id: 'asc' } })
  const cat = categories[0],
    zone = 'America/Denver',
    now = +reference,
    day = 24 * hour
  const member = (i: number) => members[i].id
  let counter = 0
  const id = () => '75000000-0000-4000-8000-' + String(++counter).padStart(12, '0')
  const when = (days: number, time = '09:00') =>
    localInstant(zoned(now, zone).toPlainDate().add({ days }).toString() + 'T' + time, zone)
  const def = (title: string, start: number, capacity = 2, remote = false): Definition => ({
    title,
    start,
    end: start + 4 * hour,
    capacity,
    minimum: Math.min(capacity, 2),
    description: 'Summit Studio · Community print workshop',
    categories: [cat.id],
    responsibilities: remote
      ? 'Check proofs and reply to customer questions.'
      : 'Prepare materials and help visitors make their first print.',
    mode: remote ? 'Remote' : 'On-site',
    location: remote ? 'Online studio' : 'North workshop',
    instructions: 'Update the handover sheet before leaving.',
    equipment: remote ? '' : 'Studio apron',
    notes: '',
    opens: null,
    deadline: null,
    flexible: false,
  })
  const history = async (actor: number, action: string, targetId: string, at: number, text = '') => {
    const key = id()
    await tx.scheduleEvent.create({
      data: { id: key, actorId: member(actor), action, targetId, at: new Date(at), snapshot: { text } },
    })
    await tx.auditEvent.create({
      data: {
        id: key,
        businessId: members[0].businessId,
        actorId: members[actor].userId,
        action,
        targetType: 'Schedule',
        targetId,
        occurredAt: new Date(at),
        changes: {},
      },
    })
  }
  async function shift(d: Definition, state = 'Published', seriesId?: string, ordinal?: number) {
    const key = id(),
      publishedAt = new Date(Math.min(now - 3 * day, d.start - 7 * day))
    await tx.shift.create({
      data: {
        ...fields(d, [cat.name]),
        id: key,
        state,
        seriesId,
        ordinal,
        creatorId: member(1),
        createdAt: publishedAt,
        publishedAt: state === 'Draft' ? null : publishedAt,
      },
    })
    return { ...d, id: key }
  }
  async function claim(
    s: Definition & { id: string },
    i: number,
    slot = 1,
    state = 'Claimed',
    resolution = '',
  ) {
    const key = id(),
      closedAt = state === 'Claimed' ? null : new Date(Math.min(now - hour, s.start - day))
    const noticeMs = state === 'Released' ? BigInt(s.start - +closedAt!) : null
    await tx.shiftAssignment.create({
      data: {
        id: key,
        shiftId: s.id,
        slot,
        memberId: member(i),
        state,
        claimedAt: new Date(Math.min(s.start - 2 * day, now - 2 * day)),
        start: new Date(s.start),
        end: new Date(s.end),
        resolution,
        decision: resolution ? 'Confirmed with the studio lead.' : '',
        closedAt,
        noticeMs,
        remaining: noticeMs ? s.capacity : null,
      },
    })
    if (resolution)
      await history(
        1,
        'ATTENDANCE_RESOLVED',
        key,
        s.end + hour,
        resolution + ' · Confirmed with the studio lead.',
      )
    return key
  }
  const rule: Rule = { frequency: 'Weekly', interval: 1, days: [], count: null, until: null }
  const anchor = def('Saturday print club', when(3), 3)
  const offset = (6 - zoned(anchor.start, zone).dayOfWeek + 7) % 7
  anchor.start = when(3 + offset - 42)
  anchor.end = anchor.start + 4 * hour
  const seriesId = id()
  await tx.shiftSeries.create({ data: { id: seriesId, rule, anchor, zone, cursor: 12 } })
  const weekly = generate(anchor, { ...rule, count: 12 }, zone)
  for (const o of weekly.shifts) {
    const s = await shift(o.data, 'Published', seriesId, o.ordinal)
    if (s.start > now + 2 * day) {
      await claim(s, 1)
      if (o.ordinal % 2) await claim(s, 3, 2)
    } else if (s.end < now - 8 * day) await claim(s, 7, 1, 'Released')
  }
  await tx.shiftTemplate.create({
    data: { id: id(), data: anchor, creatorId: member(1), createdAt: new Date(now - 30 * day) },
  })
  for (let i = 0; i < 8; i++) {
    const data = {
      ...initialPreferences,
      days: [1 + (i % 5), 6],
      windows: i % 2 ? '14:00–18:00' : '09:00–13:00',
      mode: i % 2 ? 'Remote' : 'On-site',
      categories: [cat.id],
      unavailable: [
        zoned(when(5 + i), zone)
          .toPlainDate()
          .toString(),
      ],
    }
    await tx.partnerAvailability.create({ data: { memberId: member(i), data } })
  }
  // Give actual sessions their own matching commitments, without inventing work.
  const records = await tx.workSession.findMany({ orderBy: { start: 'asc' } })
  for (let i = 0; i < 8; i++) {
    const linked = records.filter(
      (r) =>
        r.memberId === member(i) && (!r.end || (+r.start >= now - 40 * hour && r.state === 'Accepted')),
    )
    for (const r of linked) {
      const delta = i === 1 ? 0.5 : i === 3 ? -0.5 : 0
      const start = +r.start + delta * hour
      const d = def(r.end ? 'Client proofing' : 'Open studio', start, 1, !!(i % 2))
      d.end = r.end
        ? +r.end - (i === 4 ? hour : 0)
        : i === 6
          ? start + 8 * hour
          : now + (i === 0 ? 0.2 : 2) * hour
      const s = await shift(d)
      const assignmentId = await claim(s, i)
      await tx.shiftWork.create({
        data: {
          sessionId: r.id,
          assignmentId,
          variance:
            i === 1 ? 'Early arrival' : i === 3 ? 'Late arrival' : i === 4 ? 'Extended shift' : '',
          marker: i === 6 && !r.end ? new Date(s.end) : null,
        },
      })
    }
  }
  const current = await shift({
    ...def('Walk-in welcome desk', now - 5 * 60000, 3),
    end: now + 3 * hour,
  })
  await claim(current, 2)
  await claim(current, 4, 2)
  await claim(await shift(def('Archive check', when(-8), 1)), 2, 1, 'Claimed', 'Missed')
  await claim(await shift(def('Gallery reset', when(-7), 1)), 4)
  await claim(await shift(def('Cancelled workshop', when(2)), 'Cancelled'), 7, 1, 'Cancelled')
  await claim(await shift(def('Photo editing', when(4, '14:00'), 1, true)), 5, 1, 'Released')
  await shift(def('Window display', when(3), 1), 'Draft')
  await shift({ ...def('Overnight print run', when(4, '22:00')), end: when(5, '03:00') })
  for (let i = 0; i < 5; i++) {
    await shift({ ...def('Proofreading window', when(2 + 7 * i, '13:00'), 3, true), flexible: true })
    const s = await shift(def('Gallery greeting', when(3 + 7 * i, '15:00'), 1))
    await claim(s, 7)
  }
  const morning = await shift(def('Workshop setup', when(1), 2))
  const owner = await claim(morning, 0)
  await claim(morning, 1, 2)
  const other = await shift(def('Online customer care', when(1, '10:00'), 2, true))
  await claim(other, 2)
  const offered = await claim(other, 3, 2)
  const later = await claim(await shift(def('Stock count', when(1, '16:00'), 1)), 4)
  const done = await shift(def('Portfolio prep', when(2, '17:00'), 1))
  const prior = await claim(done, 5, 1, 'Exchanged')
  await claim(done, 6)
  for (const [offeredId, receiverId, state] of [
    [owner, null, 'Offered'],
    [offered, member(0), 'Review'],
    [later, member(7), 'Offered'],
    [prior, member(6), 'Completed'],
  ] as const) {
    const key = id()
    await tx.shiftExchange.create({
      data: {
        id: key,
        offeredId,
        receiverId,
        state,
        issue: state === 'Review' ? 'Overlapping commitment' : '',
        createdAt: new Date(now - day),
        decidedAt: state === 'Completed' ? new Date(now - hour) : null,
      },
    })
    await history(1, 'EXCHANGE_' + state.toUpperCase(), key, now - hour)
  }
  await tx.shiftProposal.create({
    data: {
      id: id(),
      memberId: member(5),
      data: def('Community open house', when(8), 3),
      benefit: 'Introduce new neighbors to the studio.',
      createdAt: new Date(now - hour),
    },
  })
  await history(1, 'SERIES_GENERATED', seriesId, now - 49 * day)
}
