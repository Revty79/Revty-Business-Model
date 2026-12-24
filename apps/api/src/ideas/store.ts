import { type Tx, audit, Problem } from '../security.js'
import type { Context } from '../time/core.js'
import {
  defaults,
  type Option,
  type Workspace,
  type Entry,
  type Ballot,
  type Details,
} from '../../../../packages/shared/ideas.js'
import type { TaskData } from '../../../../packages/shared/tasks.js'
import type { Idea, IdeaEvent } from '../../generated/client.js'

export function allow(valid: unknown): asserts valid {
  if (!valid) throw new Problem(403, 'This record or action is unavailable.')
}
export function check(
  valid: unknown,
  reason = 'This record changed. Reload and compare before saving.',
): asserts valid {
  if (!valid) throw new Problem(409, reason)
}
export async function options({ tx, businessId }: Context) {
  const all = new Map(defaults().map((o) => [o.id, o]))
  for (const { id, kind, name, version, archived, data } of await tx.ideaOption.findMany({
    where: { businessId },
    orderBy: { name: 'asc' },
  })) {
    all.set(id, { id, kind, name, version, archived, prompt: (data as { prompt: string }).prompt })
  }
  return [...all.values()]
}
export async function configure(c: Context, o: Omit<Option, 'id'> & { id?: string }) {
  allow(c.me.role !== 'PARTNER')
  const all = await options(c),
    current = all.find((a) => a.id === o.id)
  check(!o.id ? o.version === 0 : current && current.kind === o.kind && current.version === o.version)
  check(
    !all.some(
      (a) => a.id !== o.id && a.kind === o.kind && a.name.toLowerCase() === o.name.toLowerCase(),
    ),
    'Choose a distinct name.',
  )
  const { id, kind, name, archived, prompt, version } = o
  const data = { kind, name, archived, data: { prompt }, version: version + 1 }
  const saved = version
    ? await c.tx.ideaOption.update({ where: { id }, data })
    : await c.tx.ideaOption.create({ data: { ...data, id, businessId: c.businessId } })
  await audit(c.tx, c.businessId, c.me.id, 'IDEA_OPTION', kind, saved.id, {
    name,
    archived,
    previous: current?.name ?? null,
  })
}
export const entryData = (e: IdeaEvent) => e.data as Entry['data']
type Recipients = 'team' | 'management' | string[] | false
// Never include the content of a submission, note or selection in alerts or general audit history.
export async function record(
  tx: Tx,
  i: Idea,
  number: number,
  actorId: string | null,
  kind: string,
  text = '',
  data: Entry['data'] = {},
  state = i.state,
  recipients: Recipients = [i.authorId],
  scope = 'Team',
  at = new Date(),
  mandatory: string[] = [],
) {
  const privateEvent = scope === 'Management'
  if (!privateEvent)
    await tx.idea.update({
      where: { id: i.id, version: i.version },
      data: { state, version: { increment: 1 } },
    })
  const e = await tx.ideaEvent.create({
    data: {
      ideaId: i.id,
      number,
      actorId: actorId ?? (data.organizer as string),
      kind,
      text,
      data,
      state,
      scope,
      at,
    },
  })
  if (!privateEvent)
    await audit(
      tx,
      i.businessId,
      actorId,
      'IDEA_' + kind.toUpperCase().replaceAll(' ', '_'),
      'Idea',
      i.id,
      { number, state },
    )
  if (!recipients) return
  const members = await tx.membership.findMany({
    where: { businessId: i.businessId, user: { status: 'ACTIVE' } },
    include: { ideaPreference: true },
  })
  const users = members.filter(
    (m) =>
      mandatory.includes(m.userId) ||
      (m.ideaPreference?.enabled !== false &&
        (recipients === 'team' ||
          (recipients === 'management' ? m.role !== 'PARTNER' : recipients.includes(m.userId)))),
  )
  if (users.length)
    await tx.timeNotice.createMany({
      data: users.map((m) => ({
        userId: m.userId,
        event: 'idea/' + i.id + '/' + e.id,
        message: i.kind + ' · ' + kind + (privateEvent ? '' : ' · ' + state),
      })),
    })
}
export async function readIdeas(c: Context, tasks: TaskData): Promise<Workspace> {
  const { tx, businessId, me } = c,
    admin = me.role !== 'PARTNER'
  const records = await tx.idea.findMany({
    where: { businessId, OR: [{ authorId: me.id }, { submittedAt: { not: null } }] },
    orderBy: { createdAt: 'desc' },
    include: {
      revisions: {
        where: { OR: [{ published: true }, { authorId: me.id }] },
        orderBy: { number: 'desc' },
        include: {
          ballots: {
            include: {
              _count: { select: { electorate: true } },
              electorate: {
                where: { userId: me.id },
                select: { selection: { select: { choice: true, version: true } } },
              },
            },
          },
        },
      },
      events: {
        where: {
          OR: [
            { scope: 'Team' },
            { scope: 'Draft', actorId: me.id },
            ...(admin ? [{ scope: 'Management' }] : []),
          ],
        },
        orderBy: { sequence: 'desc' },
      },
      tasks: true,
    },
  })
  const refs = new Set<string>(),
    visible = new Set(tasks.rows.map((t) => t.id))
  const rows = records.map((i) => {
    refs.add(i.authorId)
    const events = i.events.map((e) => {
      refs.add(e.actorId)
      const data = entryData(e)
      if (typeof data.user === 'string') refs.add(data.user)
      return {
        id: e.id,
        actorId: e.actorId,
        at: +e.at,
        scope: e.scope,
        kind: e.kind,
        number: e.number,
        text: e.text,
        state: e.state,
        data,
      }
    })
    const history = i.revisions.map((r) => ({
      id: r.id,
      number: r.number,
      at: +r.at,
      reason: r.reason,
      authorId: r.authorId,
      data: r.data as Details,
    }))
    const ballots = i.revisions
      .flatMap((r) =>
        r.ballots.map((b) => {
          const own = b.electorate[0]
          return {
            id: b.id,
            number: r.number,
            title: b.title,
            actorId: b.actorId,
            explanation: b.explanation,
            supporting: b.supporting,
            choices: b.choices,
            format: b.format,
            opens: +b.opens,
            closes: +b.closes,
            ended: b.ended ? +b.ended : null,
            state: b.state,
            eligible: b._count.electorate,
            included: !!own,
            mine: b.state === 'Open' ? (own?.selection ?? undefined) : undefined,
            result: b.state === 'Closed' ? (b.result as Ballot['result']) : null,
          }
        }),
      )
      .sort((a, b) => b.opens - a.opens)
    return {
      id: i.id,
      authorId: i.authorId,
      kind: i.kind,
      state: i.state,
      version: i.version,
      createdAt: +i.createdAt,
      submittedAt: i.submittedAt ? +i.submittedAt : null,
      roomId: i.roomId,
      events,
      history,
      ballots,
      tasks: i.tasks.filter((t) => visible.has(t.taskId)).map((t) => t.taskId),
      generated: i.tasks.some((t) => !!t.generation),
    }
  })
  const names = Object.fromEntries(
    c.people.filter((p) => refs.has(p.id) || p.status === 'ACTIVE').map((p) => [p.id, p.name]),
  )
  return {
    rows,
    names,
    options: await options(c),
    enabled: (await tx.ideaPreference.findUnique({ where: { userId: me.id } }))?.enabled ?? true,
  }
}
