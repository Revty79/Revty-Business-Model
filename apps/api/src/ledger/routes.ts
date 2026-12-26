import { randomUUID } from 'node:crypto'
import type { FastifyInstance } from 'fastify'
import { z } from 'zod'
import { type Guard, denied } from '../partners.js'
import { type Tx, write, audit, Problem } from '../security.js'
import { timeZone } from '../time/core.js'
import { dayOf } from '../../../../packages/shared/time.js'
import {
  command,
  indexBook,
  type Entry,
  type Book,
  type Kind,
  type Detail,
  type Proposal,
} from '../../../../packages/shared/ledger.js'
import { canReview, prepare } from './post.js'
import { attachment, limit, validateFile } from './files.js'

export async function readBook(tx: Tx, businessId: string, timezone: string): Promise<Book> {
  const people = (
    await tx.membership.findMany({
      where: { businessId },
      select: { role: true, user: { select: { name: true, id: true, status: true } } },
    })
  ).map(({ user, role }) => ({ id: user.id, name: user.name, role, active: user.status === 'ACTIVE' }))
  const ideas = await tx.idea.findMany({
    where: { businessId, kind: 'Proposal', submittedAt: { not: null } },
    include: {
      events: {
        where: { kind: { in: ['Decision', 'Outcome'] }, scope: 'Team' },
        orderBy: { sequence: 'desc' },
      },
      revisions: { where: { published: true } },
    },
  })
  const proposals: Proposal[] = []
  for (const i of ideas) {
    const decision = i.events.find((e) => e.kind === 'Decision')
    if (!decision || decision.state !== 'Approved') continue
    const revision = i.revisions.find((r) => r.number === decision.number)
    if (!revision) continue
    const { title, initial, revenue } = revision.data as {
      title: string
      initial: string
      revenue: string
    }
    proposals.push({
      id: i.id,
      title,
      initial,
      revenue,
      number: revision.number,
      outcome: i.events.find((e) => e.kind === 'Outcome')?.text ?? '',
    })
  }
  const events = await tx.financeEvent.findMany({
    where: { businessId },
    orderBy: { sequence: 'asc' },
    include: { file: { select: { id: true, format: true } } },
  })
  const rows = events.map(({ businessId, request, ...e }) => ({
    ...e,
    detail: e.detail as Detail,
    kind: e.kind as Kind,
    cents: String(e.cents),
    at: e.at.toISOString(),
  }))
  const { status } = indexBook(rows)
  const concernChanges: Record<string, number> = {}
  for (const e of rows)
    if (e.kind === 'Question' || e.kind === 'Resolve')
      concernChanges[e.day] = (concernChanges[e.day] ?? 0) + (e.kind === 'Question' ? 1 : -1)
  const pendingChanges: Record<string, number> = {}
  for (const e of rows)
    if (['Claim', 'Submit', 'Reject', 'Post claim'].includes(e.kind))
      pendingChanges[e.day] =
        (pendingChanges[e.day] ?? 0) + (['Claim', 'Submit'].includes(e.kind) ? 1 : -1)
  return {
    rows,
    people,
    proposals,
    limit,
    concernChanges,
    pendingChanges,
    today: dayOf(Date.now(), timezone),
    openConcerns: rows.filter((e) => e.kind === 'Question' && status(e).state === 'Open').length,
  }
}
export function visible(book: Book, id: string, role: string): Book {
  const admin = role !== 'PARTNER'
  const { byId, status, children } = indexBook(book.rows)
  const rows: Entry[] = []
  for (const e of book.rows) {
    const source = e.sourceId ? byId.get(e.sourceId) : undefined
    const parent = source ?? e
    if (parent.kind === 'Draft' && status(parent).state === 'Draft' && parent.actorId !== id) continue
    if (e.kind === 'Trip' && e.actorId !== id && !admin) continue
    if (['Question', 'Respond', 'Resolve'].includes(e.kind)) {
      const q = e.kind === 'Question' ? e : parent
      if (q.actorId !== id && !(admin && canReview(book, id, q))) continue
    }
    if (
      ['Draft', 'Claim'].includes(parent.kind) &&
      parent.actorId !== id &&
      !admin &&
      !['Posted', 'Reversed'].includes(status(parent).state)
    )
      continue
    const allowed = admin || id === e.actorId || id === parent.actorId
    const shared =
      e.kind === 'Redaction' &&
      !children(e).some((c) => c.kind === 'Withdraw') &&
      !children(parent).some((c) => c.kind === 'Redaction' && c.sequence > e.sequence)
    const file = allowed || shared ? e.file : null
    const detail = { ...e.detail }
    if (!allowed) {
      for (const key of [
        'customer',
        'invoice',
        'vendor',
        'reference',
        'evidence',
        'origin',
        'destinationPlace',
        'notes',
        'travel',
        'task',
        'shift',
        'project',
        'repayment',
        'attribution',
      ] as const)
        delete detail[key]
    }
    if (role !== 'OWNER') delete detail.reference
    rows.push({ ...e, file, detail, restricted: !allowed && !shared && !!(e.file || e.detail.evidence) })
  }
  const members = new Set(rows.flatMap((e) => [e.actorId, e.detail.responsible]))
  return { ...book, rows, people: book.people.filter((p) => p.active || members.has(p.id)) }
}
export async function persist(
  tx: Tx,
  businessId: string,
  entries: Entry[],
  zone: string,
  file?: Awaited<ReturnType<typeof validateFile>>,
) {
  for (const [i, item] of entries.entries()) {
    const {
      id,
      actorId,
      day,
      description,
      kind,
      category,
      sourceId,
      proposalId,
      debit,
      credit,
      detail,
    } = item
    const event = await tx.financeEvent.create({
      data: {
        id,
        request: id,
        businessId,
        actorId,
        day,
        kind,
        description,
        category,
        sourceId,
        proposalId,
        cents: BigInt(item.cents),
        debit,
        credit,
        detail: { ...detail, zone },
        at: new Date(item.at),
        ...(!i && file ? { file: { create: { id: randomUUID(), ...file } } } : {}),
      },
    })
    item.sequence = event.sequence
    if (sourceId && ['Reverse', 'Supplier refund', 'Customer refund'].includes(kind))
      await (
        await import('../inventory/store.js')
      ).fundingChanged(tx, businessId, actorId, id, sourceId, kind)
    // The restricted event itself is the audit for confidential questions and drafts.
    if (!['Question', 'Respond', 'Resolve', 'Draft', 'Trip'].includes(kind))
      await audit(
        tx,
        businessId,
        actorId,
        'FINANCE_' + kind.toUpperCase().replaceAll(' ', '_'),
        'FinanceEvent',
        id,
        { sourceId, posted: !!debit, sequence: event.sequence },
      )
  }
}
export function ledgerRoutes(app: FastifyInstance, guard: Guard) {
  app.get('/api/ledger', async (req) =>
    write(async (tx) => {
      const { businessId, viewer } = await guard(tx, req)
      await timeZone(tx)
      return visible(await readBook(tx, businessId, viewer.business.timezone), viewer.id, viewer.role)
    }),
  )
  app.post(
    '/api/ledger',
    {
      bodyLimit: Math.ceil(limit / 3) * 4 + 32768,
      config: { rateLimit: { max: 120, timeWindow: '1 minute' } },
    },
    async (req) => {
      const current = await write((tx) => guard(tx, req))
      const { entry, upload } = z
        .strictObject({ entry: command, upload: attachment.optional() })
        .parse(req.body)
      const file = upload ? await validateFile(upload, entry.kind === 'Redaction') : undefined
      return write(async (tx) => {
        const { businessId, viewer } = await guard(tx, req)
        if (current.viewer.id !== viewer.id || req.headers['x-revty-viewer'] !== viewer.id)
          throw denied()
        await timeZone(tx)
        const book = await readBook(tx, businessId, viewer.business.timezone)
        if (
          entry.sourceId &&
          !visible(book, viewer.id, viewer.role).rows.some((e) => e.id === entry.sourceId)
        )
          throw denied()
        if (file && ['Question', 'Respond', 'Resolve', 'Withdraw'].includes(entry.kind))
          throw new Problem(400, 'Use the evidence record instead.')
        const entries = prepare(book, viewer.id, entry, !!file)
        await persist(tx, businessId, entries, viewer.business.timezone, file)
        return { id: entries[0].id }
      })
    },
  )
  app.get('/api/ledger/files/:id', async (req, reply) => {
    const file = await write(async (tx) => {
      const { businessId, viewer } = await guard(tx, req)
      const { id } = z.object({ id: z.uuid() }).parse(req.params)
      const book = visible(
        await readBook(tx, businessId, viewer.business.timezone),
        viewer.id,
        viewer.role,
      )
      if (!book.rows.some((e) => e.file?.id === id)) throw denied()
      return tx.financeFile.findUniqueOrThrow({ where: { id } })
    })
    return reply
      .header('X-Content-Type-Options', 'nosniff')
      .header('Content-Security-Policy', "default-src 'none'; sandbox")
      .header('Content-Disposition', 'attachment; filename="evidence.' + file.format + '"')
      .type('application/octet-stream')
      .send(Buffer.from(file.content))
  })
}
