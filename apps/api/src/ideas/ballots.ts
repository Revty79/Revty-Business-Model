import { z } from 'zod'
import type { AdvisoryBallot, Idea } from '../../generated/client.js'
import type { Tx } from '../security.js'
import type { Context } from '../time/core.js'
import { formats, tally } from '../../../../packages/shared/ideas.js'
import { check, allow, record } from './store.js'
const instant = z.int().positive().max(4102444800000)
export const ballotInput = z.strictObject({
  title: z.string().trim().min(1).max(160),
  format: z.enum(formats),
  explanation: z.string().trim().min(1).max(3000),
  supporting: z.string().trim().max(3000).default(''),
  choices: z.array(z.string().trim().min(1).max(160)).max(12).default([]),
  opens: instant.nullable(),
  closes: instant,
})

// Called only inside the application transaction lock, shared with membership changes.
// Recover the opening roster even when a scheduled window elapsed while the app was offline.
async function open(tx: Tx, i: Idea, number: number, b: AdvisoryBallot) {
  const members = await tx.membership.findMany({
    where: { businessId: i.businessId },
    include: {
      user: { select: { status: true } },
      eligibilityChanges: { where: { at: { gt: b.opens } }, orderBy: { id: 'asc' }, take: 1 },
    },
  })
  const voters = members.filter(
    (m) => (m.eligibilityChanges.length ? m.eligibilityChanges[0].before : m.user.status) === 'ACTIVE',
  )
  if (voters.length)
    await tx.elector.createMany({ data: voters.map((m) => ({ userId: m.userId, ballotId: b.id })) })
  await tx.advisoryBallot.update({ where: { id: b.id }, data: { state: 'Open' } })
  await record(
    tx,
    i,
    number,
    null,
    'Ballot opened',
    '',
    { ballot: b.id, organizer: b.actorId },
    'Voting open',
    +b.closes > Date.now() ? voters.map((m) => m.userId) : false,
    'Team',
    b.opens,
  )
}
export async function finish(
  tx: Tx,
  i: Idea,
  number: number,
  b: AdvisoryBallot,
  actor: string | null,
  text: string,
  cancel = false,
) {
  check(cancel || b.state === 'Open', 'The ballot must be open.')
  const where = { ballotId: b.id },
    ended = actor ? new Date() : b.closes
  if (actor) check(+ended < +b.closes)
  const result = cancel
    ? undefined
    : tally(
        b.choices,
        await tx.elector.count({ where }),
        (await tx.selection.findMany({ where, select: { choice: true } })).map((s) => s.choice),
      )
  await tx.advisoryBallot.update({
    where: { id: b.id },
    data: { state: cancel ? 'Cancelled' : 'Closed', ended, result },
  })
  await record(
    tx,
    i,
    number,
    actor,
    cancel ? 'Ballot cancelled' : 'Ballot closed',
    text,
    { ballot: b.id, organizer: b.actorId },
    cancel ? 'Under review' : 'Voting closed',
    'team',
    'Team',
    ended,
  )
}
export async function settle(tx: Tx, businessId: string, now = new Date()) {
  const include = { revision: { include: { idea: true } } } as const
  const revision = { idea: { businessId } }
  for (const b of await tx.advisoryBallot.findMany({
    where: { revision, state: 'Scheduled', opens: { lte: now } },
    include,
  }))
    await open(tx, b.revision.idea, b.revision.number, b)
  for (const b of await tx.advisoryBallot.findMany({
    where: { revision, state: 'Open', closes: { lte: now } },
    include,
  }))
    await finish(tx, b.revision.idea, b.revision.number, b, null, 'Scheduled deadline reached.')
}
export async function prepare(
  c: Context,
  i: Idea,
  number: number,
  revisionId: string,
  x: z.infer<typeof ballotInput>,
) {
  const now = Date.now(),
    opens = x.opens ?? now
  check(opens >= now && opens < x.closes, 'Select a future opening or open now, with a later deadline.')
  const choices =
    x.format === formats[0]
      ? ['Support', 'Oppose']
      : x.format === formats[1]
        ? ['Support', 'Oppose', 'Abstain']
        : x.choices
  check(
    choices.length >= 2 && new Set(choices.map((s) => s.toLowerCase())).size === choices.length,
    'Use 2–12 distinct alternatives.',
  )
  const b = await c.tx.advisoryBallot.create({
    data: {
      ...x,
      revisionId,
      actorId: c.me.id,
      opens: new Date(opens),
      closes: new Date(x.closes),
      choices,
      state: 'Scheduled',
    },
  })
  if (x.opens === null) await open(c.tx, i, number, b)
  else
    await record(
      c.tx,
      i,
      number,
      c.me.id,
      'Ballot scheduled',
      '',
      { ballot: b.id },
      'Ready for advisory vote',
    )
}
export async function vote(
  c: Context,
  x: { ballot: string; revision: string; choice: number; version: number },
) {
  const { tx, me } = c
  const b = await tx.advisoryBallot.findUnique({
    where: { id: x.ballot },
    include: {
      revision: {
        include: { idea: { include: { revisions: { orderBy: { number: 'desc' }, take: 1 } } } },
      },
    },
  })
  allow(b && b.revision.idea.businessId === c.businessId && me.status === 'ACTIVE')
  const key = { userId: me.id, ballotId: x.ballot }
  const voter = await tx.elector.findUnique({
    where: { ballotId_userId: key },
    include: { selection: true },
  })
  allow(voter)
  const at = new Date()
  check(
    b.state === 'Open' &&
      b.opens <= at &&
      b.closes > at &&
      x.choice < b.choices.length &&
      b.revisionId === x.revision &&
      b.revision.idea.revisions[0].id === x.revision,
    'This choice, ballot or proposal version is unavailable.',
  )
  check(
    (voter.selection?.version ?? 0) === x.version,
    'Your selection changed. Check your current choice.',
  )
  if (voter.selection)
    await tx.selection.update({
      where: { ballotId_userId: key },
      data: { choice: x.choice, version: { increment: 1 }, at },
    })
  else await tx.selection.create({ data: { ...key, choice: x.choice, at } })
}
