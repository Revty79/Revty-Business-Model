import { settle } from '../ideas/ballots.js'
import { readIdeas } from '../ideas/store.js'
import { readLearning } from '../training/review.js'
import { readTasks } from '../tasks/store.js'
import { scopes, notices as chatEvent } from '../messages/access.js'
import { readSchedule, millis } from '../schedule/store.js'
import type { FastifyInstance } from 'fastify'
import type { Guard } from '../partners.js'
import { digest, write } from '../security.js'
import { execute } from './actions.js'
import {
  context,
  sweep,
  timeZone,
  canEdit,
  canOverride,
  candidates,
  mayReview,
  span,
  subject,
  type Context,
} from './core.js'
import {
  openRequest,
  type TimeData,
  type Entry,
  type Snapshot,
} from '../../../../packages/shared/time.js'

export async function readTime(c: Context): Promise<TimeData> {
  const { me, people, tx, hours, now } = c
  const names = new Map(people.map((m) => [m.id, m.name]))
  const name = (id: string) => names.get(id) ?? 'Past member'
  // Read each relation sequentially on this transaction's one PostgreSQL connection.
  const base = await tx.workSession.findMany({
    where: { member: { businessId: c.businessId } },
    orderBy: { start: 'desc' },
    include: { schedule: true },
  })
  const sessionId = { in: base.map((r) => r.id) }
  const activities = await tx.workActivity.findMany({
    where: { sessionId, removed: false },
    orderBy: { createdAt: 'asc' },
  })
  const events = await tx.clockEvent.findMany({ where: { sessionId }, orderBy: { at: 'asc' } })
  const disputes = await tx.timeDispute.findMany({
    where: { sessionId },
    include: { messages: { orderBy: { at: 'asc' } } },
  })
  const requests = await tx.timeRequest.findMany({
    where: { sessionId },
    orderBy: { createdAt: 'desc' },
    include: { decisions: { orderBy: { at: 'asc' }, include: { change: true } } },
  })
  const group = <T extends { sessionId: string }>(rows: T[]) => {
    const groups = new Map<string, T[]>()
    for (const row of rows) {
      if (!groups.has(row.sessionId)) groups.set(row.sessionId, [])
      groups.get(row.sessionId)!.push(row)
    }
    return (id: string) => groups.get(id) ?? []
  }
  const bySession = group(activities),
    clock = group(events),
    cases = group(disputes),
    changes = group(requests)
  const records = base.map((r) => ({
    ...r,
    activities: bySession(r.id),
    events: clock(r.id),
    disputes: cases(r.id),
    requests: changes(r.id),
  }))
  const entries: Entry[] = []
  for (const r of records) {
    const target = subject(c, r)
    const own = target.id === me.id,
      canReview = mayReview(me, target)
    const privateAccess = own || canReview
    const concerns = r.disputes.filter((d) => privateAccess || d.reporterId === me.id)
    const overridden = r.requests.some((q) => q.decisions.some((d) => d.override))
    const shared = r.state === 'Accepted' || r.state === 'Open'
    if (!privateAccess && !shared && !overridden && !concerns.length && r.state !== 'Voided') continue
    const history = privateAccess || r.state === 'Accepted' || r.state === 'Voided'
    const eventRows = r.events
    entries.push({
      ...span(r),
      link: r.schedule
        ? {
            assignmentId: r.schedule.assignmentId,
            variance: r.schedule.variance,
            continuedAt: millis(r.schedule.continuedAt),
            marker: millis(r.schedule.marker),
            extension: privateAccess ? r.schedule.extension : '',
            reportedEnd: privateAccess ? millis(r.schedule.reportedEnd) : null,
          }
        : undefined,
      id: r.id,
      userId: target.id,
      author: name(r.authorId),
      version: r.version,
      state: r.state,
      method: r.method,
      flag: privateAccess || r.state === 'Open' ? r.flag : '',
      canEdit: canEdit(me, target),
      canReview,
      summary: history ? r.summary : '',
      confirmed: !!r.confirmedAt,
      reminders: privateAccess ? eventRows.flatMap((e) => (e.threshold ? [e.threshold] : [])) : [],
      events: privateAccess
        ? eventRows
            .filter((e) => !e.threshold)
            .map((e) => ({ action: e.action, at: +e.at, note: own ? e.privateNote : '' }))
        : [],
      activities: r.activities
        .filter((a) => privateAccess || (history && a.done))
        .map((a) => ({
          id: a.id,
          label: a.label,
          categoryId: a.categoryId,
          text: a.text,
          done: a.done,
          notes: own ? a.notes : '',
        })),
      requests: r.requests
        .filter((q) => privateAccess || q.state === 'Accepted')
        .map((q) => {
          const eligible = candidates(people, target, q.actorId)
          const proposed = q.proposed as Snapshot
          const overlap =
            openRequest(q) &&
            q.kind !== 'Voiding' &&
            records.some(
              (o) =>
                o.id !== r.id &&
                o.memberId === r.memberId &&
                (o.state === 'Accepted' || o.state === 'Open') &&
                +o.start < proposed.end! &&
                (!o.end || +o.end > proposed.start),
            )
          const publicSnapshot = (value: Snapshot) => (privateAccess ? value : { ...value, summary: '' })
          return {
            id: q.id,
            kind: q.kind,
            actor: name(q.actorId),
            actorId: q.actorId,
            at: +q.createdAt,
            state: q.state,
            reason: privateAccess ? q.reason : '',
            original: publicSnapshot(q.original as Snapshot),
            proposed: publicSnapshot(proposed),
            adjustment: Number(q.adjustment),
            canDecide: eligible.some((m) => m.id === me.id),
            canOverride: openRequest(q) && canOverride(me, target, q.actorId, eligible),
            waiting: !eligible.length,
            overlap,
            decisions: q.decisions
              .filter((d) => privateAccess || d.action === 'Accepted')
              .map((d) => {
                const change = d.change,
                  former = people.find((p) => p.memberId === change?.targetId)
                return {
                  actor: name(d.actorId),
                  action: d.action,
                  at: +d.at,
                  reason: privateAccess || d.override ? d.reason : '',
                  override: d.override,
                  change: change
                    ? (change.action === 'TIME_MANAGER_UNAVAILABLE'
                        ? 'Manager unavailable'
                        : 'Reviewer removed') +
                      ' · ' +
                      (former?.name ?? 'Member') +
                      ' · ' +
                      change.occurredAt.toISOString()
                    : '',
                }
              }),
          }
        }),
      disputes: concerns.map((d) => ({
        id: d.id,
        reporter: name(d.reporterId),
        state: d.state,
        version: d.version,
        concern: d.concern,
        canResolve: canReview && me.id !== d.reporterId,
        messages: d.messages.map((a) => ({
          actor: name(a.actorId),
          at: +a.at,
          text: a.text,
          action: a.action,
        })),
      })),
    })
  }
  const members = people
    .filter(
      (m) => m.status === 'ACTIVE' || me.role !== 'PARTNER' || entries.some((r) => r.userId === m.id),
    )
    .map((m) => ({
      id: m.id,
      name: m.name,
      role: m.role,
      status: m.status,
      reviewer: m.reviewer && (me.role === 'OWNER' || m.id === me.id),
    }))
  const tasks = await readTasks(c)
  const allNotices = await tx.timeNotice.findMany({ where: { userId: me.id }, orderBy: { at: 'desc' } })
  const allowed = allNotices.some((n) => n.event.startsWith('chat/'))
    ? new Set((await scopes(c)).map((r) => chatEvent(r.room.id)))
    : new Set<string>()
  const notices = allNotices
    .filter(
      (n) => !n.event.startsWith('task/') || tasks.rows.some((t) => t.id === n.event.split('/')[1]),
    )
    .filter((n) => !n.event.startsWith('chat/') || allowed.has(n.event))
    .map((n) => ({
      idea: n.event.startsWith('idea/') ? n.event.split('/')[1] : undefined,
      training: n.event.startsWith('training/'),
      task: n.event.startsWith('task/') ? n.event.split('/')[1] : undefined,
      chat: allowed.has(n.event)
        ? n.event.slice(5)
        : n.event.startsWith('moderation/')
          ? 'reports'
          : undefined,
      id: n.id,
      sessionId: n.sessionId,
      schedule: n.event.startsWith('schedule/'),
      message: n.message,
      at: +n.at,
      read: n.read,
    }))
  const categories = await tx.workCategory.findMany({ orderBy: [{ builtIn: 'desc' }, { id: 'asc' }] })
  const schedule = await readSchedule(c)
  return {
    ideas: await readIdeas(c, tasks),
    training: await readLearning(c, schedule, tasks),
    tasks,
    schedule,
    now: +now,
    me: me.id,
    zone: (await tx.businessSettings.findUniqueOrThrow({ where: { businessId: c.businessId } }))
      .timezone,
    hours,
    members,
    entries,
    notices,
    categories,
  }
}

export function timeRoutes(app: FastifyInstance, guard: Guard) {
  app.get('/api/time', async (req) =>
    write(async (tx) => {
      const user = await guard(tx, req)
      const since = req.headers['x-revty-revision']
      if (!since) await sweep(tx)
      else {
        await timeZone(tx)
        await settle(tx, user.businessId)
      }
      // Every action, role edit and reminder changes this signal. The client still
      // receives server time on a cache hit, including across device clock changes.
      const [version] = await tx.$queryRaw<{ revision: string }[]>`
 SELECT concat((SELECT count(*) FROM "TimeCommand"),'-',(SELECT count(*) FROM "AuditEvent"),'-',(SELECT count(*) FROM "TimeNotice"),(SELECT concat(max(at),count(*) FILTER(WHERE read)) FROM "TimeNotice" WHERE "userId"=${user.viewer.id}::uuid)) revision`
      const revision = digest(user.sessionId + '-' + version.revision + Math.floor(Date.now() / 60000))
      if (since === revision) return { now: Date.now(), revision, me: user.viewer.id }
      return { ...(await readTime(await context(tx, user))), revision }
    }),
  )
  app.post('/api/time', { bodyLimit: 128 * 1024 }, async (req) =>
    write(async (tx) => {
      const c = await context(tx, await guard(tx, req))
      await execute(c, req.body)
      await (await import('../inventory/store.js')).reconcile(c)
      return { ok: true }
    }),
  )
  // No browser is required. A read or live action also catches up after downtime.
  const timer = setInterval(() => {
    void write(sweep).catch(() => console.error('Time reminder sweep failed. Will retry.'))
  }, 60000)
  timer.unref()
  app.addHook('onClose', async () => clearInterval(timer))
}
