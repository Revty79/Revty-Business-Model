import type { ChatRoom, ChatMember, Shift, ShiftAssignment } from '../../generated/client.js'
import { audit, Problem } from '../security.js'
import type { Context, Worker } from '../time/core.js'
import { zoned } from '../../../../packages/shared/time.js'
import { quietNow } from '../../../../packages/shared/messages.js'
import { zoneOf } from '../schedule/store.js'

export function allow(valid: unknown): asserts valid {
  if (!valid) throw new Problem(403, 'This conversation or action is unavailable.')
}
export function check(valid: unknown, reason = 'This changed. Refresh and try again.'): asserts valid {
  if (!valid) throw new Problem(409, reason)
}
export const active = (p: Worker) => p.status === 'ACTIVE'
export const management = (p: Worker) => active(p) && p.role !== 'PARTNER'
export const name = (c: Context, id: string) => c.people.find((m) => m.id === id)?.name ?? 'Past partner'
export const person = (p: Worker, admin = false) => ({ id: p.id, name: p.name, admin })
export const chatLog = (c: Context, action: string, target: string) =>
  audit(c.tx, c.businessId, c.me.id, 'CHAT_' + action, 'Communication', target)
export type Scope = {
  room: ChatRoom
  people: Worker[]
  members: ChatMember[]
  boundary: number
  admin: boolean
  title: string
  shift: Shift | null
  participants: string[]
}
export const notices = (roomId: string) => 'chat/' + roomId
export const privateRoom = (kind: string) => kind === 'Direct' || kind === 'Group'

function evaluate(
  c: Context,
  room: ChatRoom,
  members: ChatMember[],
  shift: Shift | null,
  assignments: ShiftAssignment[],
): Scope | null {
  const { me } = c
  const activePeople = c.people.filter(active)
  let people = activePeople,
    admin = management(me),
    title = room.title,
    boundary = 0
  const participants: string[] = []
  if (privateRoom(room.kind)) {
    const own = members.find((m) => m.userId === me.id)
    if (!own) return null
    people = activePeople.filter((p) => members.some((m) => m.userId === p.id))
    if (room.kind === 'Direct') {
      if (people.length !== 2) return null
      title = people.find((p) => p.id !== me.id)!.name
    }
    boundary = own.admittedAfter
    admin = room.kind === 'Direct' || own.admin
  } else if (room.shiftId) {
    if (!shift || !shift.publishedAt) return null
    for (const p of activePeople) {
      if (
        assignments.some(
          (a) =>
            a.memberId === p.memberId &&
            (a.state === 'Claimed' ||
              (shift.state === 'Cancelled' &&
                a.state === 'Cancelled' &&
                a.closedAt &&
                +a.closedAt >= +shift.publishedAt!)),
        )
      )
        participants.push(p.id)
    }
    people = activePeople.filter((p) => management(p) || participants.includes(p.id))
    title = (room.kind === 'Announcements' ? 'Announcements · ' : '') + shift.title
  } else if (room.kind === 'Management' || room.canonical === 'news-management')
    people = activePeople.filter(management)
  if (!people.some((p) => p.id === me.id)) return null
  return { room, people, members, boundary, admin, title, shift, participants }
}
// One eligibility decision is shared by inbox, history, search, mutations and notices.
export async function scopes(c: Context, id?: string) {
  const { tx, me, businessId } = c
  const rooms = await tx.chatRoom.findMany({
    where: {
      businessId,
      id,
      OR: [
        { kind: { notIn: ['Direct', 'Group'] } },
        { roomChatMember: { some: { userId: me.id, leftAt: null } } },
      ],
    },
  })
  const roomId = { in: rooms.map((r) => r.id) }
  const members = await tx.chatMember.findMany({ where: { roomId, leftAt: null } })
  const ids = rooms.flatMap((r) => (r.shiftId ? [r.shiftId] : []))
  const shifts = ids.length
    ? await tx.shift.findMany({ where: { id: { in: ids } }, include: { assignments: true } })
    : []
  const result: Scope[] = []
  for (const room of rooms) {
    const shift = shifts.find((s) => s.id === room.shiftId) ?? null
    const v = evaluate(
      c,
      room,
      members.filter((m) => m.roomId === room.id),
      shift,
      shift?.assignments ?? [],
    )
    if (v) result.push(v)
  }
  return result
}
export async function scope(c: Context, id: string) {
  const [r] = await scopes(c, id)
  allow(r)
  return r
}
export async function canonical(c: Context, kind: string, key: string, title: string, shiftId?: string) {
  const { businessId, tx } = c
  const found = await tx.chatRoom.findUnique({
    where: { businessId_canonical: { businessId, canonical: key } },
  })
  if (found) return found
  const r = await tx.chatRoom.create({ data: { businessId, kind, canonical: key, title, shiftId } })
  await chatLog(c, 'ROOM_CREATED', r.id)
  return r
}
export async function defaults(c: Context) {
  await canonical(c, 'General', 'general', 'General')
  await canonical(c, 'Announcements', 'news', 'Company announcements')
  if (management(c.me)) await canonical(c, 'Management', 'management', 'Management')
}
export async function shiftRoom(c: Context, id: string, news = false) {
  const shift = await c.tx.shift.findFirst({
    where: { id, creator: { businessId: c.businessId }, publishedAt: { not: null } },
    include: { assignments: true },
  })
  allow(shift)
  const room = await canonical(
    c,
    news ? 'Announcements' : 'Shift',
    (news ? 'news-' : 'shift-') + id,
    shift.title,
    id,
  )
  return scope(c, room.id)
}
export async function touch(c: Context, id: string) {
  await c.tx.chatRoom.update({ where: { id }, data: { version: { increment: 1 } } })
}
export async function delivery(
  c: Context,
  r: Scope,
  important: string[] = [],
  addition = false,
  notice?: string,
) {
  const { tx, me } = c,
    roomId = r.room.id
  const prefs = await tx.chatState.findMany({ where: { roomId } })
  const quiet = await tx.chatSetting.findMany({ where: { userId: { in: r.people.map((p) => p.id) } } })
  const time = zoned(+c.now, await zoneOf(c))
  const news = r.room.kind === 'Announcements'
  for (const p of r.people) {
    if (p.id === me.id || (addition && !important.includes(p.id))) continue
    const q = quiet.find((v) => v.userId === p.id),
      pref = prefs.find((v) => v.userId === p.id)
    if (q && (quietNow(q, time.hour * 60 + time.minute) || (news && !q.announcements))) continue
    if (pref?.alerts === 'Muted' || (pref?.alerts === 'Mentions' && !important.includes(p.id))) continue
    const event = notices(roomId)
    const message =
      notice ??
      (addition
        ? 'You were added to a group.'
        : important.includes(p.id)
          ? 'A message needs your attention.'
          : r.room.kind === 'Direct'
            ? 'New direct message.'
            : r.room.kind === 'Shift'
              ? 'New shift discussion activity.'
              : 'New activity in Messages.')
    const userId = p.id
    await tx.timeNotice.upsert({
      where: { userId_event: { userId, event } },
      create: { userId, event, message, at: c.now },
      update: { at: c.now, read: false, message },
    })
  }
}
export async function membership(
  c: Context,
  roomId: string,
  userId: string,
  action: string,
  admin = false,
) {
  const { tx } = c
  const key = { roomId_userId: { roomId, userId } }
  const old = await tx.chatMember.findUnique({ where: key })
  const boundary =
    (await tx.chatMessage.aggregate({ where: { roomId }, _max: { seq: true } }))._max.seq ?? 0
  const removing = ['Left', 'Removed', 'Access ended'].includes(action)
  const admittedAfter = old && !old.leftAt ? old.admittedAfter : boundary
  const data = { leftAt: removing ? c.now : null, admin, admittedAfter }
  await tx.chatMember.upsert({ where: key, create: { userId, roomId, ...data }, update: data })
  await tx.chatMemberEvent.create({ data: { roomId, userId, actorId: c.me.id, action, boundary } })
  if (removing)
    await tx.timeNotice.updateMany({ where: { userId, event: notices(roomId) }, data: { read: true } })
  await chatLog(c, 'MEMBERSHIP_CHANGED', roomId)
}
export async function system(c: Context, roomId: string, body: string) {
  await c.tx.chatMessage.create({ data: { roomId, body, kind: 'System', authorId: c.me.id } })
  await touch(c, roomId)
}
export async function removeMember(c: Context, roomId: string, userId: string, action: string) {
  await membership(c, roomId, userId, action)
  await system(c, roomId, name(c, userId) + ' left the group.')
  const remaining = await c.tx.chatMember.findMany({
    where: { roomId, leftAt: null },
    orderBy: [{ admittedAfter: 'asc' }, { userId: 'asc' }],
  })
  if (remaining.length && !remaining.some((m) => m.admin)) {
    const next = remaining[0].userId
    await membership(c, roomId, next, 'Succeeded', true)
    await system(c, roomId, name(c, next) + ' is now a group administrator.')
  }
}
export async function messagingAccessEnded(c: Context, userId: string) {
  const groups = await c.tx.chatMember.findMany({
    where: { userId, leftAt: null, room: { businessId: c.businessId, kind: 'Group' } },
  })
  for (const m of groups) await removeMember(c, m.roomId, userId, 'Access ended')
}
