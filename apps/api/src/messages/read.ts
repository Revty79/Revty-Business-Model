import { z } from 'zod'
import type { ChatMessage, Prisma } from '../../generated/client.js'
import { digest } from '../security.js'
import type { Context } from '../time/core.js'
import { zoneOf } from '../schedule/store.js'
import { range } from '../../../../packages/shared/time.js'
import {
  type Room,
  type Post,
  type Inbox,
  type Report,
  type Page,
  isClosed,
} from '../../../../packages/shared/messages.js'
import {
  active,
  allow,
  management,
  name,
  person,
  privateRoom,
  scope,
  scopes,
  type Scope,
} from './access.js'

export const limit = z.coerce
  .number()
  .int()
  .min(100)
  .max(12000)
  .parse(process.env.CHAT_MESSAGE_LIMIT ?? 4000)
const cursor = z.int().positive().max(2147483647)
export const query = z.discriminatedUnion('view', [
  z.strictObject({
    view: z.literal('inbox'),
    revision: z.string().max(100).optional(),
    summary: z.boolean().optional(),
  }),
  z.strictObject({
    view: z.literal('page'),
    room: z.uuid(),
    before: cursor.optional(),
    through: cursor.optional(),
  }),
  z.strictObject({ view: z.literal('reports') }),
  z.strictObject({
    view: z.literal('search'),
    room: z.uuid().optional(),
    text: z.string().trim().max(180),
    type: z.string().max(30),
    sender: z.uuid().optional(),
    first: z.iso.date().optional(),
    last: z.iso.date().optional(),
    before: cursor.optional(),
  }),
])
type Query = z.infer<typeof query>
export async function signal(c: Context, session: string) {
  const [s] = await c.tx.$queryRaw<
    { key: string }[]
  >`SELECT concat((SELECT max(seq) FROM "ChatCommand"),'-',(SELECT count(*) FROM "AuditEvent")) AS key`
  return digest(session + '-' + s.key)
}
export async function inbox(c: Context, revision: string, summary = false) {
  const { tx, me } = c,
    userId = me.id
  const list = await scopes(c)
  const access = JSON.stringify(list.map((r) => ({ id: r.room.id, boundary: r.boundary })))
  const cards = await tx.$queryRaw<
    { id: string; latest: number | null; preview: string | null; at: Date | null; unread: number }[]
  >`
 SELECT a.id,last.seq AS latest,last.preview,last."createdAt" AS at,
 (SELECT count(*)::int FROM "ChatMessage" m WHERE m."roomId"=a.id
 AND m.seq>greatest(a.boundary,coalesce(s."readThrough",0)) AND m."authorId"<>${userId}::uuid
 AND m."removedAt" IS NULL) AS unread
 FROM jsonb_to_recordset(${access}::jsonb) a(id uuid,boundary integer)
 LEFT JOIN "ChatState" s ON s."roomId"=a.id AND s."userId"=${userId}::uuid
 LEFT JOIN LATERAL (SELECT m.seq,m."createdAt",
 CASE WHEN ${summary}::boolean THEN '' WHEN m."removedAt" IS NULL THEN left(coalesce(n.title,m.body),100) ELSE 'Message removed' END AS preview
 FROM "ChatMessage" m LEFT JOIN "ChatAnnouncement" n ON n."messageId"=m.id
 WHERE m."roomId"=a.id AND m.seq>a.boundary ORDER BY m.seq DESC LIMIT 1) last ON true`
  const unread = cards.filter((row) => row.unread > 0).length
  const base = { me: userId, revision, unread, now: +c.now }
  if (summary) return base
  const settings = await tx.chatState.findMany({ where: { userId } })
  const quiet = await tx.chatSetting.findUnique({ where: { userId } })
  const rooms: Room[] = list.map(
    ({ room: r, title, shift, admin, boundary, people, members, participants }) => {
      const pref = settings.find((v) => v.roomId === r.id),
        row = cards.find((v) => v.id === r.id)!
      const location = shift?.details as { location: string; mode: string } | undefined
      return {
        id: r.id,
        kind: r.kind,
        idea: r.kind === 'Idea' ? r.canonical?.split('/')[1] : undefined,
        title,
        description: r.description,
        creator: r.creatorId ? name(c, r.creatorId) : '',
        version: r.version,
        admin,
        boundary,
        members: people.map((p) => person(p, !!members.find((m) => m.userId === p.id)?.admin)),
        shift: shift
          ? {
              id: shift.id,
              start: +shift.start,
              end: +shift.end,
              location: location?.mode + ' ' + location?.location,
              cancelled: shift.state === 'Cancelled',
              partners: participants.map((id) => name(c, id)),
            }
          : null,
        latest: row.latest ?? 0,
        preview: row.preview ?? '',
        at: +(row.at ?? r.createdAt),
        unread: row.unread,
        readThrough: Math.max(boundary, pref?.readThrough ?? 0),
        pinned: !!pref?.pinned,
        archived: !!pref?.archived,
        alerts: pref?.alerts ?? 'All',
      }
    },
  )
  const result: Inbox = {
    ...base,
    manager: management(me),
    zone: await zoneOf(c),
    people: c.people.filter(active).map((p) => person(p)),
    limit,
    quiet: {
      quietStart: quiet?.quietStart ?? null,
      quietEnd: quiet?.quietEnd ?? null,
      announcements: quiet?.announcements ?? true,
    },
    rooms: rooms.sort(
      (a, b) => Number(b.pinned) - Number(a.pinned) || b.at - a.at || b.latest - a.latest,
    ),
  }
  return result
}

async function render(c: Context, access: Scope[], rows: ChatMessage[]): Promise<Post[]> {
  const { tx, me } = c
  if (!rows.length) return []
  const messageId = { in: rows.filter((m) => !m.removedAt).map((m) => m.id) }
  const linked = await tx.taskMessage.findMany({
    where: { messageId, task: { businessId: c.businessId, state: { not: 'Draft' } } },
    select: { messageId: true, task: { select: { id: true, title: true } } },
  })
  const originals = await tx.chatMessage.findMany({
    where: {
      id: { in: rows.flatMap((r) => (r.replyId ? [r.replyId] : [])) },
      removedAt: null,
      OR: access.map((r) => ({ roomId: r.room.id, seq: { gt: r.boundary } })),
    },
  })
  const reactions = await tx.chatReaction.findMany({ where: { messageId, active: true } })
  const mentions = await tx.chatMention.findMany({ where: { messageId } })
  const notices = await tx.chatAnnouncement.findMany({ where: { messageId } })
  const receipts = notices.length
    ? await tx.chatReceipt.findMany({
        where: { messageId, ...(!management(me) ? { userId: me.id } : {}) },
      })
    : []
  const history = notices.length
    ? await tx.chatRevision.findMany({
        where: { messageId: { in: notices.map((n) => n.messageId) } },
        orderBy: { version: 'desc' },
      })
    : []
  return rows.map((m) => {
    const r = access.find((a) => a.room.id === m.roomId)!
    const n = notices.find((v) => v.messageId === m.id)
    const acks = receipts.filter((a) => a.messageId === m.id && a.version === m.version)
    const original = originals.find((o) => o.id === m.replyId && o.roomId === m.roomId)
    const reacts = reactions.filter((v) => v.messageId === m.id)
    return {
      id: m.id,
      task: linked.find((l) => l.messageId === m.id)?.task,
      roomId: m.roomId,
      seq: m.seq,
      version: m.version,
      authorId: m.authorId,
      name: m.kind === 'System' ? 'Revty' : name(c, m.authorId),
      kind: m.kind,
      body: m.removedAt ? '' : m.body,
      at: +m.createdAt,
      pinned: m.pinned,
      removed: !!m.removedAt,
      edited: !!m.editedAt,
      reply:
        !m.replyId || m.removedAt
          ? null
          : original
            ? {
                seq: original.seq,
                name: name(c, original.authorId),
                preview: original.body.slice(0, 96),
              }
            : false,
      mentions: mentions.filter((v) => v.messageId === m.id).map((v) => name(c, v.userId)),
      reactions: [...new Set(reacts.map((v) => v.emoji))].map((emoji) => ({
        emoji,
        count: reacts.filter((v) => v.emoji === emoji).length,
        mine: reacts.some((v) => v.emoji === emoji && v.userId === me.id),
      })),
      announcement: n
        ? {
            title: n.title,
            priority: n.priority,
            requiresAck: n.requiresAck,
            expiresAt: n.expiresAt ? +n.expiresAt : null,
            link: n.link,
            acknowledged: acks.some((a) => a.userId === me.id),
            receipts: management(me)
              ? r.people.map((p) => ({
                  name: p.name,
                  at: acks.find((a) => a.userId === p.id)?.at.getTime() ?? null,
                }))
              : null,
            history: history
              .filter((v) => v.messageId === m.id)
              .map((v) => {
                const old = v.snapshot as { body: string; title: string }
                return { title: old.title, body: old.body, version: v.version }
              }),
          }
        : null,
    }
  })
}
export async function history(
  c: Context,
  q: Extract<Query, { view: 'page' | 'search' }>,
): Promise<Page> {
  let access = q.room ? [await scope(c, q.room)] : await scopes(c)
  const where: Prisma.ChatMessageWhereInput = { seq: { lt: q.before } }
  const search = q.view === 'search'
  if (search) {
    if (q.type) access = access.filter((r) => r.room.kind === q.type)
    if (q.first || q.last) {
      const w = range(q.first || '1900-01-01', q.last || '2100-01-01', await zoneOf(c))
      where.createdAt = { gte: new Date(w.from), lt: new Date(w.until) }
    }
    where.authorId = q.sender
    where.removedAt = null
  } else if (q.through) {
    const original = await c.tx.chatMessage.findFirst({ where: { roomId: q.room, seq: q.through } })
    allow(original && original.seq > access[0].boundary)
    where.seq = { lte: q.through }
  }
  where.OR = access.map((r) => {
    const base = { roomId: r.room.id, seq: { gt: r.boundary } }
    if (!search || !q.text || r.title.toLowerCase().includes(q.text.toLowerCase())) return base
    const filter = { contains: q.text.replace(/[\\%_]/g, '\\$&'), mode: 'insensitive' as const }
    return { ...base, OR: [{ body: filter }, { messageChatAnnouncement: { title: filter } }] }
  })
  if (!access.length) return { posts: [], older: false, newer: false, pins: [] }
  const rows = await c.tx.chatMessage.findMany({ where, orderBy: { seq: 'desc' }, take: 31 })
  const pinRows = search
    ? []
    : await c.tx.chatMessage.findMany({
        where: { roomId: q.room, seq: { gt: access[0].boundary }, removedAt: null, pinned: true },
        orderBy: { seq: 'desc' },
        take: 10,
      })
  const page = rows.slice(0, 30)
  const all = await render(c, access, [...page, ...pinRows])
  return {
    posts: all.slice(0, page.length),
    pins: all.slice(page.length),
    older: rows.length > 30,
    newer: !!q.before || (!search && !!q.through),
  }
}

export async function reports(c: Context): Promise<Report[]> {
  const { me, tx } = c
  const list = await scopes(c)
  const reports = await tx.chatReport.findMany({
    where: {
      message: { room: { businessId: c.businessId } },
      OR: [
        { reporterId: me.id },
        ...(management(me) ? [{ message: { authorId: { not: me.id } } }] : []),
      ],
    },
    include: { message: { include: { room: true } } },
    orderBy: { createdAt: 'desc' },
  })
  const steps = await tx.chatDecision.findMany({
    where: { reportId: { in: reports.map((r) => r.id) } },
    orderBy: { at: 'asc' },
  })
  return reports.flatMap((r) => {
    const own = r.reporterId === me.id
    if (own && !list.some((v) => v.room.id === r.message.roomId && r.message.seq > v.boundary)) return []
    return [
      {
        id: r.id,
        version: r.version,
        at: +r.createdAt,
        status: r.status,
        category: r.category,
        name: name(c, r.message.authorId),
        evidence: r.evidence,
        explanation: r.explanation,
        privateRoom: privateRoom(r.message.room.kind),
        reviewer: !own,
        waiting:
          !isClosed(r.status) &&
          !c.people.some((p) => management(p) && p.id !== r.message.authorId && p.id !== r.reporterId),
        steps: steps
          .filter((d) => d.reportId === r.id && (!own || d.action !== 'Escalated'))
          .map((d) => ({ at: +d.at, action: d.action, text: d.explanation })),
      },
    ]
  })
}
