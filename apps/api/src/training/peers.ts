import { z } from 'zod'
import { type Fact } from '../../../../packages/shared/learning.js'
import { type Library, add, allow, active, notice } from './library.js'
import { check } from '../schedule/store.js'
const text = z.string().trim().max(600)
export const peerInput = z.strictObject({
  op: z.literal('peer'),
  intent: z.enum(['Share', 'Withdraw', 'Request', 'Accept', 'Decline', 'Cancel', 'Record']),
  text,
  user: z.uuid().optional(),
  parent: z.uuid().optional(),
  at: z.int().positive().optional(),
})
export function peerAccess(l: Library, f: Fact) {
  const user = l.c.me.id
  if (f.kind === 'Skills')
    return (
      f.userId === user ||
      (active(l.c, f.userId) &&
        f.state === 'Share' &&
        l.facts.find((r) => r.kind === 'Skills' && r.userId === f.userId) === f)
    )
  if (f.kind !== 'Peer') return
  const root = f.parentId ? l.facts.find((r) => r.id === f.parentId) : f
  return !!root && (root.actorId === user || root.userId === user)
}
export async function peers(l: Library, x: z.infer<typeof peerInput>) {
  const c = l.c,
    user = c.me.id
  if (x.intent === 'Share' || x.intent === 'Withdraw') {
    check(x.text || x.intent === 'Withdraw', 'Describe what you can help with.')
    return void (await add(l, 'Skills', x.intent, null, { text: x.text }))
  }
  if (x.intent === 'Request') {
    allow(x.user && x.user !== user && active(c, x.user))
    check(
      x.text && x.at && x.at > +c.now && x.at <= +c.now + 366 * 86400000,
      'Choose a topic and future time within a year.',
    )
    const r = await add(
      l,
      'Peer',
      'Request',
      null,
      { text: x.text },
      { userId: x.user, effective: new Date(x.at) },
    )
    return notice(c, [x.user], r.id, 'Joint session requested')
  }
  const root = l.facts.find((f) => f.id === x.parent && f.kind === 'Peer' && f.state === 'Request')
  allow(root && peerAccess(l, root))
  const teacher = root.userId === user,
    other = teacher ? root.actorId : root.userId
  const history = l.facts.filter((f) => f.parentId === root.id)
  const accepted = history.some((r) => r.state === 'Accept')
  check(!history.some((r) => ['Cancel', 'Decline'].includes(r.state)), 'This session is closed.')
  const extra = { parentId: root.id }
  if (x.intent === 'Record') {
    check(
      x.text && accepted && root.effective! <= +c.now,
      'Record actual teaching or learning after the agreed start.',
    )
    check(!history.some((r) => r.actorId === user && r.workId), 'Already recorded.')
    const clock = await c.tx.workSession.findFirst({
      where: { memberId: c.me.memberId, state: 'Open', end: null },
    })
    const category = await c.tx.workCategory.findFirst({ where: { name: 'Training', archived: false } })
    check(clock && category, 'Use your existing open clock and an active Training category.')
    const state = teacher ? 'Teaching' : 'Learning'
    const activity = await c.tx.workActivity.create({
      data: {
        sessionId: clock.id,
        categoryId: category.id,
        label: category.name,
        text: (state + ' · ' + x.text).slice(0, 220),
        done: true,
        createdAt: c.now,
      },
    })
    return void (await add(
      l,
      'Peer',
      state,
      null,
      { text: x.text, source: activity.id },
      { ...extra, workId: clock.id, once: 'peer/' + root.id + '/' + user },
    ))
  }
  if (x.intent !== 'Cancel') allow(teacher && !accepted && active(c, other))
  check(!history.some((f) => f.workId), 'A recorded session cannot be cancelled.')
  await add(l, 'Peer', x.intent, null, { text: x.text }, extra)
  await notice(c, [other], root.id, 'Joint session updated')
}
