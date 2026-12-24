import { manual, type Revision, type Fact, type Details } from '../../../../packages/shared/learning.js'
import { check } from '../schedule/store.js'
import {
  type Library,
  notice,
  records,
  add,
  renewUntil,
  allow,
  needs,
  canReview,
  hasRead,
  revision,
  active,
} from './library.js'

export const enrollment = (l: Library, v: Revision, user: string) =>
  records(l, user, v.itemId).find((f) => f.kind === 'Enrollment' && f.revisionId === v.id)
const passed = (l: Library, id: string) =>
  l.facts.filter((f) => f.kind === 'Module' && f.parentId === id)
export function grade(
  v: Revision,
  index: number,
  answers: (string | number[])[],
  manualResults?: boolean[],
) {
  const m = v.data.modules[index],
    feedback: string[] = [],
    results: boolean[] = []
  let pending = false
  let required = true
  check(answers.length === m.questions.length, 'Answer each question.')
  for (const [i, q] of m.questions.entries()) {
    const a = answers[i]
    if (manual(q)) {
      check(typeof a === 'string' && (!q.required || a.trim()), 'Provide the required written response.')
      if (!manualResults) pending = true
      results.push(!!manualResults?.[i])
    } else {
      check(
        Array.isArray(a) &&
          new Set(a).size === a.length &&
          a.every((j) => j >= 0 && j < q.options.length) &&
          (q.type === 'Multiple choice' || a.length <= 1) &&
          (!q.required || a.length),
        'Check the selected answers.',
      )
      results.push(a.length === q.correct.length && q.correct.every((k) => a.includes(k)))
    }
    if (!results[i] && q.required) required = false
    if (!results[i] && (!manual(q) || manualResults)) feedback.push('Review ' + q.prompt)
    if (q.explanation) feedback.push(q.explanation)
  }
  const count = results.filter(Boolean).length
  const score = results.length ? (100 * count) / results.length : 100
  const state =
    pending || (m.exercise && !manualResults)
      ? 'Pending'
      : required && score >= v.data.pass
        ? 'Passed'
        : 'Practice needed'
  return { state, score, results, feedback: feedback.join('\n') }
}
export async function finishModule(l: Library, v: Revision, en: Fact, index: number, source: string) {
  const { userId } = en
  await add(
    l,
    'Module',
    'Completed',
    v,
    { index, source, versions: v.data.modules[index].reading },
    { parentId: en.id, userId, once: 'module/' + en.id + '/' + index },
  )
  if (passed(l, en.id).length === v.data.modules.length) {
    await add(
      l,
      'Completion',
      'Completed',
      v,
      { versions: v.data.modules.flatMap((m) => m.reading) },
      {
        parentId: en.id,
        userId,
        once: 'course/' + en.id,
        until: renewUntil(l, v, l.c.now),
        effective: l.c.now,
      },
    )
    await notice(l.c, [userId], v.itemId, 'Course completion recorded')
  }
}
export async function submit(
  l: Library,
  v: Revision,
  index: number,
  answers: (string | number[])[],
  text: string,
) {
  const user = l.c.me.id,
    en = enrollment(l, v, user)
  const m = v.data.modules[index]
  check(
    m && en && !l.facts.some((f) => f.kind === 'Completion' && f.parentId === en.id),
    'Check enrollment and module.',
  )
  check(!needs(l, user, v).length, 'Review course prerequisites.')
  const done = passed(l, en.id)
  check(
    !done.some((f) => f.data.index === index) && (!v.data.sequential || done.length === index),
    'Check the course sequence.',
  )
  for (const id of m.reading)
    check(hasRead(l, user, revision(l, id, false)), 'Acknowledge the assigned reading first.')
  const tries = l.facts.filter(
    (f) => f.kind === 'Attempt' && f.parentId === en.id && f.data.index === index,
  )
  check(!v.data.attempts || tries.length < v.data.attempts, 'Attempt limit reached. Contact management.')
  if (tries.length) {
    const last = tries[0],
      review = l.facts.find((f) => f.parentId === last.id && f.kind === 'Decision')
    check(last.state !== 'Pending' || review, 'Review is pending.')
    check(+l.c.now >= (review ?? last).at + v.data.wait * 60000, 'Wait before trying again.')
  }
  check(!m.exercise || text, 'Describe the practical exercise and request review.')
  const { state, ...result } = grade(v, index, answers)
  const attempt = await add(
    l,
    'Attempt',
    state,
    v,
    { answers, index, number: tries.length + 1, text, ...(state === 'Pending' ? {} : result) },
    { parentId: en.id },
  )
  await notice(l.c, [user], v.itemId, 'Assessment record updated')
  if (state === 'Passed') await finishModule(l, v, en, index, attempt.id)
  if (state === 'Pending')
    await notice(
      l.c,
      l.c.people.filter((p) => p.id !== user && canReview(l, p.id, v)).map((p) => p.id),
      attempt.id,
      'Practical or written review requested',
    )
}
export async function reviewAttempt(
  l: Library,
  f: Fact,
  v: Revision,
  results: boolean[],
  feedback: string,
  accepted: boolean,
  privateNote: string,
) {
  const { userId } = f
  allow(
    f.kind === 'Attempt' &&
      f.state === 'Pending' &&
      userId !== l.c.me.id &&
      canReview(l, l.c.me.id, v) &&
      active(l.c, userId),
  )
  const index = f.data.index!,
    m = v.data.modules[index]
  check(
    m && feedback && results.length === m.questions.length,
    'Provide feedback and review each response.',
  )
  const en = l.facts.find((r) => r.id === f.parentId)!
  check(
    enrollment(l, v, userId)?.id === en.id && !needs(l, userId, v).length,
    'Check current enrollment and prerequisites.',
  )
  const g = grade(v, index, f.data.answers!, results)
  const state = accepted ? g.state : 'Practice needed'
  const data: Details = {
    feedback: [feedback, g.feedback].filter(Boolean).join('\n'),
    score: g.score,
    results: g.results,
    privateNote,
    index,
  }
  const decision = await add(l, 'Decision', state, v, data, { parentId: f.id, userId })
  if (state === 'Passed') await finishModule(l, v, en, index, decision.id)
  await notice(l.c, [userId], v.itemId, 'Review decision available')
}
