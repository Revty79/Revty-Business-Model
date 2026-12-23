import { timeZone } from '../time/core.js'
import type { Tx } from '../security.js'
import { hour } from '../../../../packages/shared/time.js'

// Disposable Summit Studio only. No external contacts or real conversation content.
export async function seedMessages(tx: Tx, reference: Date) {
  await timeZone(tx)
  const members = await tx.membership.findMany({ orderBy: { id: 'asc' } })
  const { businessId } = members[0]
  const u = (i: number) => members[i].userId
  const at = (hours: number) => new Date(+reference - hours * hour)
  let n = 0
  const id = () => '76000000-0000-4000-8000-' + String(++n).padStart(12, '0')
  async function room(
    kind: string,
    title: string,
    canonical: string | null,
    users: number[] = [],
    shiftId?: string,
  ) {
    const key = id()
    await tx.chatRoom.create({
      data: {
        id: key,
        businessId,
        title,
        canonical,
        kind,
        createdAt: at(35 * 24),
        creatorId: kind === 'Group' ? u(users[0]) : null,
        shiftId,
      },
    })
    for (const [index, i] of users.entries()) {
      await tx.chatMember.create({
        data: { roomId: key, userId: u(i), admin: kind === 'Group' && !index },
      })
      await tx.chatMemberEvent.create({
        data: {
          id: id(),
          roomId: key,
          userId: u(i),
          actorId: u(users[0]),
          at: at(35 * 24),
          action: 'Joined',
          boundary: 0,
        },
      })
    }
    return key
  }
  const general = await room('General', 'General', 'general')
  const managers = await room('Management', 'Management', 'management')
  const news = await room('Announcements', 'Company announcements', 'news')
  const group = await room('Group', 'Print workshop crew', null, [3, 4, 5, 7])
  const archive = await room('Group', 'Autumn gallery', null, [0, 1, 2, 3])
  const direct = await room('Direct', 'Direct', [u(3), u(4)].sort().join('/'), [3, 4])
  const owner = await room('Direct', 'Direct', [u(0), u(1)].sort().join('/'), [0, 1])
  async function post(
    roomId: string,
    i: number,
    hours: number,
    body: string,
    kind = 'Text',
    pinned = false,
    replyId?: string,
  ) {
    return tx.chatMessage.create({
      data: { id: id(), roomId, authorId: u(i), body, kind, createdAt: at(hours), pinned, replyId },
    })
  }
  const topics = [
    'The welcome desk has extra maps and visitor badges.',
    'Please leave design proofs in the blue folder for handover.',
    'There are fresh test prints on the drying rack.',
    'I checked the evening print queue. Please confirm colors before packing.',
    'Clean frames are ready on shelf two.',
    'We have enough recycled paper for another workshop.',
    'The second press is ready for the next group.',
    'The gallery labels are ready to proofread.',
  ]
  let through = 0
  for (let i = 34; i >= 1; i--) {
    const note = await post(general, i % 8, i * 24, 'Studio update ' + (35 - i) + ' · ' + topics[i % 8])
    if (i === 3) through = note.seq
    if (i % 4 === 0)
      await post(
        general,
        (i + 1) % 8,
        i * 24 - 1,
        'Thanks! I added that to the handover sheet.',
        'Text',
        false,
        note.id,
      )
  }
  await post(archive, 2, 120, 'The gallery is packed away. Thank you for a great run!')
  await post(
    managers,
    1,
    23,
    'We have extra space on the afternoon rota. Can someone publish a second opening?',
  )
  await post(managers, 0, 11, 'I’ll check coverage before publishing the next batch.')
  await post(direct, 3, 10, 'Could you check the sample cards before the next session?')
  await post(direct, 4, 2, 'Yes, I’ll check them at the welcome desk.')
  await post(owner, 1, 4, 'I have the floor plan for tomorrow. Would you like to review it together?')
  const note = await post(group, 3, 7, 'Who can help set up the press demonstration?', 'Text', true)
  await tx.chatMention.create({ data: { messageId: note.id, userId: u(4) } })
  await post(group, 5, 3, 'I can help with setup.', 'Text', false, note.id)
  for (const [title, i] of [
    ['Workshop setup', 1],
    ['Walk-in welcome desk', 2],
  ] as const) {
    const shift = await tx.shift.findFirstOrThrow({ where: { title } })
    const r = await room('Shift', title, 'shift-' + shift.id, [], shift.id)
    await post(r, i, 2, 'Let’s meet at the supply cupboard before opening.')
    await post(
      r,
      i,
      1,
      'Sign-in sheets are at the entrance. Two extra chairs are ready.',
      'Handover',
      true,
    )
  }
  const update = await post(
    news,
    0,
    6,
    'Please review the new check-in procedure before the next open studio.',
    'Announcement',
    true,
  )
  await tx.chatAnnouncement.create({
    data: {
      id: id(),
      messageId: update.id,
      title: 'Visitor check-in update',
      priority: 'Important',
      requiresAck: true,
      link: '/schedule',
    },
  })
  await tx.chatReceipt.create({ data: { messageId: update.id, userId: u(1), version: 1, at: at(3) } })
  const welcome = await post(
    general,
    1,
    1,
    'Welcome to Summit Studio! Use a shift conversation to share a handover.',
    'Text',
    true,
  )
  await tx.chatReaction.create({ data: { messageId: welcome.id, userId: u(2), emoji: '👍' } })
  await post(general, 4, 0.5, 'Can we use the spare table for paper samples?')
  for (const [user, roomId, alerts, archived, pinned] of [
    [0, general, 'All', false, true],
    [4, group, 'Muted', false, false],
    [0, archive, 'All', true, false],
    [3, archive, 'All', true, false],
  ] as const)
    await tx.chatState.create({
      data: {
        userId: u(user),
        roomId,
        alerts,
        archived,
        pinned,
        readThrough: roomId === general ? through : 0,
      },
    })
  for (const resolved of [true, false]) {
    const message = await post(
      resolved ? general : group,
      5,
      resolved ? 0.4 : 0.2,
      resolved ? 'The open house starts at ten.' : 'No need to reserve a press before using it.',
    )
    const reportId = id()
    await tx.chatReport.create({
      data: {
        id: reportId,
        messageId: message.id,
        reporterId: u(3),
        revision: 1,
        category: 'Misleading operational information',
        evidence: message.body,
        explanation: 'Please check this against the posted studio procedure.',
        status: resolved ? 'Resolved' : 'Open',
        createdAt: at(resolved ? 0.3 : 0.1),
      },
    })
    if (resolved)
      await tx.chatDecision.create({
        data: {
          id: id(),
          actorId: u(2),
          reportId,
          action: 'Resolved',
          explanation: 'The published time is correct.',
          at: at(0.21),
        },
      })
  }
  await tx.timeNotice.create({
    data: {
      id: id(),
      userId: u(0),
      message: 'New activity in Messages.',
      event: 'chat/' + owner,
      at: at(4),
    },
  })
}
