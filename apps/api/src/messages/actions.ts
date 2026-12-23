import { z } from 'zod'
import type { ChatMessage } from '../../generated/client.js'
import { digest, Problem } from '../security.js'
import { notify, type Context } from '../time/core.js'
import { categories, priorities, reactions, isClosed } from '../../../../packages/shared/messages.js'
import {
  allow,
  check,
  active,
  management,
  name,
  chatLog,
  scope,
  scopes,
  shiftRoom,
  canonical,
  delivery,
  touch,
  membership,
  removeMember,
  system,
  privateRoom,
  notices,
  type Scope,
} from './access.js'
import { limit } from './read.js'

const id = z.uuid(),
  version = z.int().positive(),
  title = z
    .string()
    .trim()
    .min(1)
    .max(90)
    .regex(/^[^\p{Cc}\p{Cf}]+$/u)
const body = z
  .string()
  .trim()
  .regex(/^[^\u0000]*$/u)
  .min(1)
  .max(limit)
  .refine((v) => /[^\s\u200B-\u200F\uFEFF]/u.test(v))
const note = z.string().trim().max(1000),
  explanation = note.min(1)
const announcement = z.strictObject({
  title,
  priority: z.enum(priorities),
  requiresAck: z.boolean(),
  expiresAt: z.int().positive().max(4102444800000).nullable(),
  link: z.enum(['', '/schedule', '/time', '/partners', '/schedule/available', '/schedule/requests']),
})
const room = { room: id },
  target = { ...room, message: id },
  post = { ...target, version }
const minute = z.int().min(0).max(1439).nullable()
const command = z.discriminatedUnion('action', [
  z.strictObject({ action: z.literal('direct'), user: id }),
  z.strictObject({ action: z.literal('shift'), shift: id }),
  z.strictObject({
    action: z.literal('group'),
    title,
    description: note,
    users: z.array(id).min(1).max(100),
  }),
  z.strictObject({ action: z.literal('rename'), ...room, title, description: note }),
  z.strictObject({ action: z.enum(['add', 'removeMember', 'promote', 'transfer']), ...room, user: id }),
  z.strictObject({ action: z.literal('leave'), ...room }),
  z.strictObject({
    action: z.literal('send'),
    ...room,
    body,
    reply: id.optional(),
    mentions: z.array(id).max(5),
    handover: z.boolean().optional(),
  }),
  z.strictObject({ action: z.literal('edit'), ...post, body }),
  z.strictObject({ action: z.literal('remove'), ...post, reason: note }),
  z.strictObject({ action: z.literal('pin'), ...target, enabled: z.boolean() }),
  z.strictObject({
    action: z.literal('react'),
    ...target,
    emoji: z.enum(reactions),
    enabled: z.boolean(),
  }),
  z.strictObject({
    action: z.literal('publish'),
    audience: z.enum(['Company', 'Management', 'Shift']),
    shift: id.optional(),
    body,
    announcement,
    pinned: z.boolean(),
  }),
  z.strictObject({ action: z.literal('revise'), ...post, body, announcement }),
  z.strictObject({ action: z.literal('ack'), ...post }),
  z.strictObject({ action: z.literal('read'), ...room, through: z.int().nonnegative().max(2147483647) }),
  z.strictObject({ action: z.literal('readAll') }),
  z.strictObject({
    action: z.literal('preferences'),
    ...room,
    pinned: z.boolean(),
    archived: z.boolean(),
    alerts: z.enum(['Muted', 'Mentions', 'All']),
  }),
  z.strictObject({
    action: z.literal('quiet'),
    quietStart: minute,
    quietEnd: minute,
    announcements: z.boolean(),
  }),
  z.strictObject({ action: z.literal('report'), ...post, category: z.enum(categories), explanation }),
  z.strictObject({
    action: z.literal('review'),
    report: id,
    version,
    decision: z.enum(['Clarification', 'Reply', 'Escalated', 'Resolved', 'Removed', 'Dismissed']),
    explanation,
  }),
])
type Command = z.infer<typeof command>
export const request = z.strictObject({ viewer: id, key: id, command })
type Request = z.infer<typeof request>

async function mark(c: Context, r: Scope, through?: number) {
  const { tx, me } = c,
    userId = me.id,
    roomId = r.room.id
  const last = (await tx.chatMessage.aggregate({ where: { roomId }, _max: { seq: true } }))._max.seq ?? 0
  const readThrough = Math.min(last, through ?? last)
  const key = { roomId_userId: { roomId, userId } }
  const current = await tx.chatState.findUnique({ where: key })
  if (readThrough > (current?.readThrough ?? 0))
    await tx.chatState.upsert({
      where: key,
      create: { roomId, userId, readThrough },
      update: { readThrough },
    })
  if (readThrough === last)
    await tx.timeNotice.updateMany({ where: { userId, event: notices(roomId) }, data: { read: true } })
}
async function visible(c: Context, r: Scope, id: string) {
  const m = await c.tx.chatMessage.findFirst({
    where: { id, roomId: r.room.id, seq: { gt: r.boundary }, removedAt: null },
  })
  allow(m)
  return m
}
async function revision(c: Context, m: ChatMessage, reason = '') {
  const news = await c.tx.chatAnnouncement.findUnique({ where: { messageId: m.id } })
  await c.tx.chatRevision.create({
    data: {
      messageId: m.id,
      version: m.version,
      actorId: c.me.id,
      snapshot: {
        body: m.body,
        reason,
        title: news?.title ?? '',
        priority: news?.priority ?? '',
        requiresAck: !!news?.requiresAck,
        link: news?.link ?? '',
        expiresAt: news?.expiresAt?.getTime() ?? null,
      },
    },
  })
}
async function remove(c: Context, m: ChatMessage, reason: string) {
  await revision(c, m, reason)
  await c.tx.chatMessage.update({
    where: { id: m.id },
    data: { removedAt: c.now, pinned: false, version: { increment: 1 } },
  })
  await chatLog(c, 'REMOVED', m.id)
  await touch(c, m.roomId)
}
async function moderation(c: Context, x: Extract<Command, { action: 'review' }>) {
  const { tx, me, people } = c
  const r = await tx.chatReport.findFirst({
    where: { id: x.report, message: { room: { businessId: c.businessId } } },
    include: { message: { include: { room: true } } },
  })
  allow(r)
  const author = r.message.authorId
  const reply = x.decision === 'Reply'
  if (reply) {
    allow(me.id === r.reporterId && r.status === 'Clarification')
    const access = await scope(c, r.message.roomId)
    allow(r.message.seq > access.boundary)
  } else allow(management(me) && me.id !== author && me.id !== r.reporterId)
  check(r.version === x.version && !isClosed(r.status))
  if (x.decision === 'Removed') {
    allow(!privateRoom(r.message.room.kind))
    if (!r.message.removedAt) await remove(c, r.message, x.explanation)
  }
  const key = await tx.chatDecision.create({
    data: { actorId: me.id, reportId: r.id, action: x.decision, explanation: x.explanation },
  })
  await tx.chatReport.update({
    where: { id: r.id },
    data: { status: reply ? 'Open' : x.decision, version: { increment: 1 } },
  })
  await chatLog(c, 'MODERATION_' + x.decision.toUpperCase(), r.id)
  const reviewers = people
    .filter((p) => management(p) && p.id !== author && p.id !== r.reporterId)
    .map((p) => p.id)
  await notify(
    tx,
    reply || x.decision === 'Escalated' ? reviewers : [r.reporterId],
    'moderation/' + key.id,
    'Message report updated. Check your reports in Messages.',
  )
  if (x.decision === 'Removed')
    await notify(tx, [author], 'moderation/' + key.id, 'A shared message was removed after review.')
}
async function publish(c: Context, x: Extract<Command, { action: 'publish' | 'revise' }>) {
  const { tx, me } = c
  allow(management(me))
  const { expiresAt, ...details } = x.announcement
  check(!expiresAt || expiresAt > +c.now, 'Choose a future expiration.')
  const fields = { ...details, expiresAt: expiresAt ? new Date(expiresAt) : null }
  let r: Scope
  if (x.action === 'publish') {
    if (x.audience === 'Shift') {
      check(x.shift, 'Choose the relevant shift.')
      r = await shiftRoom(c, x.shift, true)
      check(r.shift?.state === 'Published')
    } else {
      const manager = x.audience === 'Management'
      const record = await canonical(
        c,
        'Announcements',
        manager ? 'news-management' : 'news',
        manager ? 'Management announcements' : 'Company announcements',
      )
      r = await scope(c, record.id)
    }
    const row = await tx.chatMessage.create({
      data: { roomId: r.room.id, kind: 'Announcement', authorId: me.id, body: x.body, pinned: x.pinned },
    })
    await tx.chatAnnouncement.create({ data: { messageId: row.id, ...fields } })
    await chatLog(c, 'ANNOUNCEMENT_PUBLISHED', row.id)
  } else {
    r = await scope(c, x.room)
    const m = await visible(c, r, x.message)
    allow(m.kind === 'Announcement')
    check(m.version === x.version)
    await revision(c, m)
    await tx.chatAnnouncement.update({ where: { messageId: m.id }, data: fields })
    await tx.chatMessage.update({
      where: { id: m.id },
      data: { body: x.body, editedAt: c.now, version: { increment: 1 } },
    })
    await chatLog(c, 'ANNOUNCEMENT_REVISED', m.id)
  }
  await touch(c, r.room.id)
  await delivery(
    c,
    r,
    details.priority !== priorities[0] || details.requiresAck ? r.people.map((p) => p.id) : [],
    false,
    details.requiresAck
      ? 'Announcement updated. Review and acknowledge in Messages.'
      : details.priority !== priorities[0]
        ? 'Important announcement in Messages.'
        : 'Announcement updated in Messages.',
  )
  return r.room.id
}
async function execute(c: Context, x: Command): Promise<string> {
  const { tx, me, businessId } = c,
    userId = me.id
  const eligible = (id: string) => id !== me.id && c.people.some((p) => p.id === id && active(p))
  switch (x.action) {
    case 'quiet': {
      const { quietStart, quietEnd, announcements } = x
      check(
        (quietStart === null) === (quietEnd === null) &&
          (!Number.isInteger(quietStart) || quietStart !== quietEnd),
        'Set two different quiet hours or clear both.',
      )
      const data = { quietStart, quietEnd, announcements }
      await tx.chatSetting.upsert({ where: { userId }, create: { userId, ...data }, update: data })
      return ''
    }
    case 'direct': {
      allow(eligible(x.user))
      const pair = [me.id, x.user].sort()
      const r = await canonical(c, 'Direct', pair.join('/'), 'Direct')
      if (!(await tx.chatMember.count({ where: { roomId: r.id } })))
        for (const id of pair) await membership(c, r.id, id, 'Joined')
      return r.id
    }
    case 'group': {
      const others = [...new Set(x.users)]
      allow(others.every(eligible))
      const group = await tx.chatRoom.create({
        data: {
          businessId,
          kind: 'Group',
          title: x.title,
          description: x.description,
          creatorId: me.id,
        },
      })
      await membership(c, group.id, me.id, 'Created', true)
      for (const id of others) await membership(c, group.id, id, 'Joined')
      await system(
        c,
        group.id,
        me.name + ' created the group with ' + others.map((id) => name(c, id)).join(', ') + '.',
      )
      await delivery(c, await scope(c, group.id), others, true)
      return group.id
    }
    case 'shift':
      return (await shiftRoom(c, x.shift)).room.id
    case 'readAll':
      for (const r of await scopes(c)) await mark(c, r)
      return ''
    case 'publish':
    case 'revise':
      return publish(c, x)
    case 'review':
      await moderation(c, x)
      return ''
  }
  const r = await scope(c, x.room),
    roomId = x.room,
    kind = r.room.kind
  const includes = (id: string) => r.people.some((p) => p.id === id)
  switch (x.action) {
    case 'read':
      await mark(c, r, x.through)
      return roomId
    case 'preferences': {
      const { alerts, pinned, archived } = x,
        data = { alerts, pinned, archived }
      await tx.chatState.upsert({
        where: { roomId_userId: { roomId, userId } },
        create: { roomId, userId, ...data },
        update: data,
      })
      return roomId
    }
    case 'leave':
      allow(kind === 'Group')
      await removeMember(c, roomId, userId, 'Left')
      return ''
    case 'rename': {
      allow(kind === 'Group' && r.admin)
      await tx.chatRoom.update({
        where: { id: roomId },
        data: { title: x.title, description: x.description },
      })
      await system(c, roomId, me.name + ' updated the group details.')
      await chatLog(c, 'GROUP_UPDATED', roomId)
      return roomId
    }
    case 'add':
    case 'removeMember':
    case 'promote':
    case 'transfer': {
      allow(kind === 'Group' && r.admin && eligible(x.user))
      if (x.action === 'add') {
        check(!includes(x.user))
        await membership(c, roomId, x.user, 'Added')
        await system(c, roomId, name(c, x.user) + ' joined the group.')
        await delivery(c, await scope(c, roomId), [x.user], true)
      } else {
        allow(includes(x.user))
        if (x.action === 'removeMember') await removeMember(c, roomId, x.user, 'Removed')
        else {
          await membership(c, roomId, x.user, 'Promoted', true)
          if (x.action === 'transfer') await membership(c, roomId, userId, 'Transferred')
          await system(
            c,
            roomId,
            me.name +
              (x.action === 'transfer'
                ? ' transferred administration to '
                : ' made an administrator of ') +
              name(c, x.user) +
              '.',
          )
        }
      }
      return roomId
    }
    case 'send': {
      allow(
        kind !== 'Announcements' && (!x.handover || kind === 'Shift') && r.shift?.state !== 'Cancelled',
      )
      const reply = x.reply ? await visible(c, r, x.reply) : null
      const targets = [...new Set(x.mentions)]
      allow(targets.every((id) => id !== me.id && includes(id)))
      const m = await tx.chatMessage.create({
        data: {
          roomId,
          authorId: me.id,
          body: x.body,
          kind: x.handover ? 'Handover' : 'Text',
          replyId: reply?.id,
        },
      })
      if (targets.length)
        await tx.chatMention.createMany({ data: targets.map((userId) => ({ messageId: m.id, userId })) })
      await touch(c, roomId)
      await delivery(c, r, reply ? [...targets, reply.authorId] : targets)
      return roomId
    }
  }
  const m = await visible(c, r, x.message)
  const messageId = m.id
  if ('version' in x) check(x.version === m.version)
  switch (x.action) {
    case 'edit':
      allow(
        m.authorId === me.id && ['Text', 'Handover'].includes(m.kind) && r.shift?.state !== 'Cancelled',
      )
      check(+c.now - +m.createdAt <= 30 * 60000, 'The 30-minute edit window has closed.')
      await revision(c, m)
      await tx.chatMessage.update({
        where: { id: m.id },
        data: { body: x.body, editedAt: c.now, version: { increment: 1 } },
      })
      await chatLog(c, 'EDITED', messageId)
      break
    case 'remove': {
      const own = m.authorId === me.id && m.kind !== 'Announcement'
      allow(m.kind !== 'System' && (own || (!privateRoom(kind) && management(me))))
      check(own || x.reason, 'Explain this moderation decision.')
      await remove(c, m, x.reason)
      if (!own)
        await notify(
          tx,
          [m.authorId],
          'moderation/removed/' + m.id,
          'A shared message was removed by management.',
        )
      return roomId
    }
    case 'react': {
      allow(m.kind !== 'System')
      const key = { messageId, userId, emoji: x.emoji }
      await tx.chatReaction.upsert({
        where: { messageId_userId_emoji: key },
        create: { ...key, active: x.enabled },
        update: { active: x.enabled },
      })
      break
    }
    case 'pin':
      allow(r.admin && m.kind !== 'System')
      await tx.chatMessage.update({ where: { id: messageId }, data: { pinned: x.enabled } })
      await chatLog(c, x.enabled ? 'PINNED' : 'UNPINNED', messageId)
      break
    case 'ack': {
      const n = await tx.chatAnnouncement.findUnique({ where: { messageId } })
      allow(n?.requiresAck)
      check(!n.expiresAt || n.expiresAt > c.now, 'The announcement has expired.')
      const data = { messageId, version: m.version, userId }
      await tx.chatReceipt.createMany({ data: [data], skipDuplicates: true })
      break
    }
    case 'report': {
      allow(m.authorId !== me.id && m.kind !== 'System')
      const n = await tx.chatAnnouncement.findUnique({ where: { messageId } })
      const report = await tx.chatReport.create({
        data: {
          messageId,
          reporterId: me.id,
          explanation: x.explanation,
          category: x.category,
          evidence: (n ? n.title + '\n' : '') + m.body,
          revision: m.version,
        },
      })
      await chatLog(c, 'REPORTED', report.id)
      const ids = c.people
        .filter((p) => management(p) && p.id !== m.authorId && p.id !== me.id)
        .map((p) => p.id)
      await notify(
        tx,
        ids,
        'moderation/' + report.id,
        'A message report is awaiting independent review.',
      )
      return roomId
    }
  }
  await touch(c, roomId)
  return roomId
}
export async function action(c: Context, x: Request) {
  const { tx, me } = c
  allow(x.viewer === me.id)
  const requestId = x.key,
    userId = me.id,
    fingerprint = digest(JSON.stringify(x.command))
  const prior = await tx.chatCommand.findUnique({ where: { userId_requestId: { userId, requestId } } })
  if (prior) {
    check(prior.fingerprint === fingerprint, 'Request identifier already used.')
    if (prior.result) await scope(c, prior.result)
    return { room: prior.result, duplicate: true }
  }
  if ((await tx.chatCommand.count({ where: { userId, at: { gte: new Date(+c.now - 60000) } } })) >= 100)
    throw new Problem(429, 'Too many updates. Wait a minute and retry.')
  const result = await execute(c, x.command)
  await tx.chatCommand.create({ data: { userId, requestId, fingerprint, result } })
  return { room: result, duplicate: false }
}
