import type { WorkSession } from '../../generated/client.js'
import { audit, type Tx } from '../security.js'
import { hour, duration, validSpan } from '../../../../packages/shared/time.js'
import type { Preferences } from '../../../../packages/shared/schedule.js'
import { notify, openReview, span, stop, type Context, type Worker } from '../time/core.js'
import { check, policyFor, record, staff, right } from './store.js'

export async function associate(c: Context, s: WorkSession, choice?: string | null) {
  const { tx } = c
  const p = await policyFor(tx, c.businessId)
  const possible = await tx.shiftAssignment.findMany({
    where: {
      memberId: s.memberId,
      state: 'Claimed',
      end: { gt: s.start },
      start: s.end ? { lt: s.end } : { lte: new Date(+s.start + Math.max(p.early, 120) * 60000) },
    },
  })
  const automatic = s.end ? possible : possible.filter((a) => +a.start <= +s.start + p.early * 60000)
  const a = choice
    ? possible.find((a) => a.id === choice)
    : choice === null
      ? null
      : automatic.length === 1
        ? automatic[0]
        : null
  check(
    !choice || a,
    'That shift is no longer available. Check the schedule or record unscheduled work.',
  )
  check(
    s.end || choice !== undefined || automatic.length <= 1,
    'Select a shift or record unscheduled work.',
  )
  const variance = !a
    ? 'Unscheduled'
    : +s.start < +a.start - p.early * 60000
      ? 'Early arrival'
      : +s.start > +a.start + p.late * 60000
        ? 'Late arrival'
        : ''
  await tx.shiftWork.create({ data: { sessionId: s.id, assignmentId: a?.id, variance } })
  if (a?.resolution)
    await tx.shiftAssignment.update({
      where: { id: a.id },
      data: { resolution: 'Needs review', version: { increment: 1 } },
    })
}
export async function stopFlag(c: Context, s: WorkSession) {
  const link = await c.tx.shiftWork.findUnique({
    where: { sessionId: s.id },
    include: { assignment: true },
  })
  if (!link) return s.flag
  const a = link.assignment
  const flags = [link.variance]
  if (a) {
    const p = await policyFor(c.tx, c.businessId)
    if (+c.now > +a.end + p.extended * 60000) flags.push('Extended shift')
    if (a.state !== 'Claimed') flags.push(a.state)
    if (link.extension) flags.push('Extension requested')
  }
  const variance = flags.filter(Boolean).join(' · ')
  await c.tx.shiftWork.update({ where: { sessionId: s.id }, data: { variance } })
  return s.flag || variance
}

export async function scheduleReminders(tx: Tx, businessId: string, people: Worker[], now: Date) {
  const policy = await policyFor(tx, businessId)
  // Close stale offers even if nobody looks at the exchange list.
  const expired = await tx.shiftExchange.findMany({
    where: {
      state: { in: ['Offered', 'Review'] },
      OR: [{ offered: { start: { lte: now } } }, { swap: { start: { lte: now } } }],
    },
    include: { offered: true },
  })
  for (const e of expired) {
    const owner = people.find((m) => m.memberId === e.offered.memberId)!
    await tx.shiftExchange.update({ where: { id: e.id }, data: { state: 'Expired', decidedAt: now } })
    await notify(
      tx,
      people.filter((m) => [e.receiverId, owner.memberId].includes(m.memberId)).map((p) => p.id),
      'schedule/expired/' + e.id,
      'Exchange expired. The original assignments remain in place.',
    )
    await audit(tx, businessId, null, 'EXCHANGE_EXPIRED', 'Schedule', e.id)
  }
  const preferences = await tx.partnerAvailability.findMany({ select: { memberId: true, data: true } })
  const assignments = await tx.shiftAssignment.findMany({
    where: {
      state: 'Claimed',
      start: { lte: new Date(+now + hour) },
      OR: [{ end: { gt: now } }, { work: { some: { session: { end: null } } } }],
    },
    include: { shift: true },
  })
  for (const a of assignments) {
    const user = people.find((m) => m.memberId === a.memberId)!.id
    const work = await tx.shiftWork.findMany({ where: { assignmentId: a.id, session: { end: null } } })
    const ping = (key: string, message: string, sessionId?: string) =>
      notify(tx, [user], 'schedule/' + a.id + '/' + key, a.shift.title + ' · ' + message, sessionId)
    if (a.start > now) {
      if (
        (preferences.find((m) => m.memberId === a.memberId)?.data as Preferences | undefined)
          ?.upcoming !== false
      )
        await ping('soon', 'Starts within the hour')
    } else if (a.end > now) {
      if (!work.length) await ping('start', 'Your shift has started')
      if (+a.end - +now <= policy.reminder * 60000)
        await ping('ending', 'Your shift is ending soon', work[0]?.sessionId)
    }
    for (const link of work) {
      if (now < a.end || link.continuedAt || link.marker) continue
      await tx.shiftWork.update({ where: { sessionId: link.sessionId }, data: { marker: a.end } })
      await tx.workSession.update({ where: { id: link.sessionId }, data: { flag: 'Reconcile' } })
      await tx.clockEvent.create({
        data: {
          sessionId: link.sessionId,
          actorId: user,
          at: now,
          action: 'Scheduled end · provisional',
          snapshot: { scheduledEnd: +a.end },
        },
      })
      await ping(
        'end/' + link.sessionId,
        'Shift ended. Confirm actual hours. The clock is still running.',
        link.sessionId,
      )
    }
  }
}

export async function respondToEnd(
  c: Context,
  s: WorkSession,
  answer: string,
  text: string,
  end?: number,
  summary?: string,
) {
  const { me, tx, now } = c
  const l = await tx.shiftWork.findUnique({ where: { sessionId: s.id }, include: { assignment: true } })
  right(s.memberId === me.memberId && !s.end && l?.assignment)
  const a = l.assignment
  check(
    +now >= +a.end - (await policyFor(tx, c.businessId)).reminder * 60000,
    'The shift is still underway.',
  )
  if (answer === 'Earlier') {
    check(end && end <= +now && text && summary, 'Enter an actual departure, summary and explanation.')
    const original = span(s)
    const adjusted = {
      ...original,
      end,
      pauses: original.pauses
        .filter((p) => p.start < end)
        .map((p) => ({ ...p, end: Math.min(end, p.end ?? end) })),
    }
    check(validSpan(adjusted, +now), 'Check your departure time and pauses.')
    await stop(c, s)
    const updated = await tx.workSession.update({
      where: { id: s.id },
      data: { state: 'Needs review', flag: 'Earlier departure' },
    })
    await tx.shiftWork.update({ where: { sessionId: s.id }, data: { reportedEnd: new Date(end) } })
    await openReview(c, updated, 'Earlier departure', text, {
      ...adjusted,
      summary,
      net: duration(adjusted, +now).net,
    })
    await record(c, 'DEPARTURE_REPORTED', s.id, { end })
    return
  }
  const extension = answer === 'Extension'
  check(!l.continuedAt || (extension && !l.extension), 'Already confirmed.')
  check(!extension || text, 'Explain the extension request.')
  await tx.shiftWork.update({
    where: { sessionId: s.id },
    data: { continuedAt: now, extension: extension ? text : '' },
  })
  await tx.workSession.update({ where: { id: s.id }, data: { version: { increment: 1 } } })
  await tx.clockEvent.create({
    data: {
      actorId: me.id,
      sessionId: s.id,
      at: now,
      action: extension ? 'Extension requested' : 'Continued working',
    },
  })
  const event = await record(c, extension ? 'SHIFT_EXTENSION_REQUESTED' : 'SHIFT_CONTINUED', s.id, {
    text,
  })
  if (extension)
    await notify(
      tx,
      staff(c),
      event,
      'Shift extension requested by ' + me.name + ' · Review actual time after clock-out.',
      s.id,
    )
}
