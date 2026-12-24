import { z } from 'zod'
import type { Restoration } from '../../../../packages/shared/learning.js'
import type { Context } from '../time/core.js'
import { check, record, staff } from '../schedule/store.js'
import { assign, graph, history, alert, option, active } from '../tasks/store.js'
import { gate, taskWork } from './eligibility.js'
import { library, type Library } from './library.js'
export const selection = z.strictObject({
  mode: z.enum(['None', 'All', 'Selected']),
  ids: z.array(z.uuid()).max(500),
  reason: z.string().trim().max(1000),
  versions: z.record(z.uuid(), z.int()),
})
export async function preview(l: Library, shiftId: string) {
  const c = l.c,
    rows: Restoration[] = []
  const tasks = await c.tx.task.findMany({
    where: { shiftId, businessId: c.businessId, state: { not: 'Draft' } },
  })
  for (const t of tasks) {
    const event = await c.tx.taskEvent.findFirst({
      where: { taskId: t.id, action: { in: ['Cancelled with shift', 'Cancelled'] } },
      orderBy: { at: 'desc' },
    })
    const data = event?.snapshot as { old?: string[]; state?: string } | undefined
    const past = await c.tx.taskAssignment.findMany({ where: { taskId: t.id }, orderBy: { at: 'desc' } })
    const original =
      data?.old ??
      past.filter((a) => !a.endedAt || (event && a.endedAt >= event.at)).map((a) => a.userId)
    const reason =
      t.state !== 'Cancelled' || t.archivedAt
        ? 'Protected'
        : event?.action === 'Cancelled with shift'
          ? 'Shift cancellation'
          : 'Independent cancellation'
    const issues: string[] = []
    if (t.state === 'Cancelled') issues.push('Reassignment required · no shift claims will be restored')
    for (const user of original) {
      if (!active(c, user)) issues.push('Inactive partner')
      else if (option(t).access) {
        const w = await taskWork(c, t)
        issues.push(...gate(l, w, user, past.find((a) => a.userId === user)?.slot ?? 1).messages)
      }
    }
    if (t.state === 'Cancelled' && option(t).exclusive)
      issues.push('Recheck exclusive availability before assigning')
    rows.push({ id: t.id, version: t.version, state: data?.state ?? t.state, reason, original, issues })
  }
  return rows
}
export async function restore(c: Context, shiftId: string, choice?: z.infer<typeof selection>) {
  const rows = await preview(await library(c), shiftId)
  const { mode, ids, reason, versions } = choice ?? { mode: 'None', ids: [], reason: '', versions: {} }
  check(
    mode === 'Selected'
      ? ids.length &&
          new Set(ids).size === ids.length &&
          ids.every((id) => rows.some((r) => r.id === id && r.reason !== 'Protected'))
      : !ids.length,
    'Check selected responsibilities.',
  )
  if (mode !== 'None')
    check(
      rows.every((r) => r.version === versions[r.id]) && rows.length === Object.keys(versions).length,
      'Preview changed. Review responsibilities again.',
    )
  const restored: string[] = []
  for (const r of rows) {
    if (
      !(mode === 'Selected' ? ids.includes(r.id) : mode === 'All' && r.reason === 'Shift cancellation')
    )
      continue
    if (r.reason === 'Independent cancellation')
      check(reason, 'Explain the exception before restoring independently cancelled work.')
    const t = await c.tx.task.findUniqueOrThrow({ where: { id: r.id } })
    await assign(c, t, [], 'Restoration')
    const last = await c.tx.taskEvent.findFirst({
      where: { taskId: t.id, action: { in: ['Cancelled with shift', 'Cancelled'] } },
      orderBy: { at: 'desc' },
    })
    const blocks = await c.tx.taskRecord.findMany({
      where: { taskId: t.id, kind: 'Block', state: 'Closed', resolvedAt: last!.at },
    })
    for (const b of blocks)
      await c.tx.taskRecord.create({
        data: {
          taskId: t.id,
          actorId: c.me.id,
          at: c.now,
          kind: 'Block',
          category: b.category,
          state: 'Open',
          relatedId: b.relatedId,
          text: 'Recheck obstacle after restoration · ' + b.text,
          details: { source: b.id },
        },
      })
    const state = ['In progress', 'Partially completed'].includes(r.state) ? r.state : 'Reopened'
    await c.tx.task.update({ where: { id: t.id }, data: { state, version: { increment: 1 } } })
    const links = await c.tx.taskDependency.findMany({ where: { taskId: t.id, state: 'Required' } })
    await history(c, t.id, 'Restored without commitment', 'Reassignment required', {
      ...r,
      dependencies: links.map((d) => d.priorId),
      reason,
    })
    await alert(c, t.id, [...r.original, ...staff(c)], 'Responsibility restored · check reassignment')
    restored.push(r.id)
  }
  await graph(c)
  await record(
    c,
    'RESPONSIBILITIES_REVIEWED',
    shiftId,
    {
      mode,
      reason,
      restored,
      excluded: rows.filter((r) => !restored.includes(r.id)).map((r) => r.id),
      preview: rows,
    },
    { restored: restored.length, excluded: rows.length - restored.length },
  )
}
