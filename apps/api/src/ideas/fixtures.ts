import type { Tx } from '../security.js'
import {
  content,
  defaults,
  formats,
  tally,
  type Details,
  type Content,
} from '../../../../packages/shared/ideas.js'
import { emptySpec } from '../../../../packages/shared/tasks.js'
import { hour } from '../../../../packages/shared/time.js'
import { fields } from '../tasks/creation.js'

// Disposable Summit Studio history. All figures and observations are fictional.
export async function seedIdeas(tx: Tx, reference: Date) {
  const people = await tx.membership.findMany({ orderBy: { id: 'asc' } }),
    u = (n: number) => people[n].userId,
    businessId = people[0].businessId
  const category = (await tx.workCategory.findFirstOrThrow({ orderBy: { id: 'asc' } })).id
  let n = 0
  const id = () => '79000000-0000-4000-8000-' + String(++n).padStart(12, '0')
  const at = (age: number) => new Date(+reference - age * 24 * hour)
  const day = (age: number) => at(age).toISOString().slice(0, 10)
  async function story(
    title: string,
    summary: string,
    age: number,
    state: string,
    author: number,
    cat: number,
    template?: number,
    extra: Partial<Content> = {},
  ) {
    const ideaId = id(),
      roomId = id(),
      kind = template === undefined ? 'Suggestion' : 'Proposal',
      c = defaults()[cat],
      t = template === undefined ? null : defaults()[16 + template]
    const d: Details = {
      ...content.parse({ title, summary, ...extra }),
      category: c.id,
      categoryName: c.name,
      template: t?.id ?? '',
      templateName: t?.name ?? '',
      prompt: t?.prompt ?? '',
    }
    await tx.chatRoom.create({
      data: {
        businessId,
        id: roomId,
        canonical: 'idea/' + ideaId,
        kind: 'Idea',
        createdAt: at(age),
        title: 'Discussion · ' + title,
      },
    })
    await tx.idea.create({
      data: {
        id: ideaId,
        businessId,
        roomId,
        kind,
        authorId: u(author),
        state,
        createdAt: at(age),
        submittedAt: at(age),
      },
    })
    let number = 0,
      revisionId = ''
    async function revise(person: number, days: number, reason: string, patch: Partial<Content> = {}) {
      revisionId = id()
      await tx.ideaRevision.create({
        data: {
          id: revisionId,
          ideaId,
          authorId: u(person),
          at: at(days),
          number: ++number,
          published: true,
          reason,
          data: { ...d, ...patch },
        },
      })
    }
    async function log(
      kind: string,
      person: number,
      days: number,
      status: string,
      text = '',
      data: Record<string, string | string[]> = {},
    ) {
      const key = id()
      await tx.ideaEvent.create({
        data: {
          id: key,
          ideaId,
          actorId: u(person),
          number,
          at: at(days),
          kind,
          state: status,
          text,
          data,
        },
      })
      return key
    }
    async function say(person: number, days: number, body: string) {
      await tx.chatMessage.create({
        data: { id: id(), roomId, authorId: u(person), body, createdAt: at(days) },
      })
    }
    const ballots: string[] = [],
      recommendations: string[] = []
    async function poll(days: number, picks: number[], alternatives?: string[], ongoing = false) {
      const ballotId = id(),
        choices = alternatives ?? ['Support', 'Oppose', 'Abstain'],
        opens = at(days),
        closes = at(ongoing ? -5 : days - 4)
      await tx.advisoryBallot.create({
        data: {
          id: ballotId,
          revisionId,
          actorId: u(1),
          title: 'Advice on ' + title,
          format: formats[alternatives ? 2 : 1],
          explanation:
            'Which approach would serve the studio? This is a fictional, nonbinding consultation.',
          supporting: 'See the version and discussion above.',
          choices,
          opens,
          closes,
          state: 'Open',
        },
      })
      await log('Ballot opened', 1, days, 'Voting open', '', { ballot: ballotId })
      for (let j = 0; j < 8; j++) {
        const key = { ballotId, userId: u(j) }
        await tx.elector.create({ data: key })
        if (j < picks.length)
          await tx.selection.create({
            data: { ...key, choice: picks[j], at: new Date(+opens + (j + 1) * hour) },
          })
      }
      if (!ongoing) {
        ballots.push(ballotId)
        await tx.advisoryBallot.update({
          where: { id: ballotId },
          data: { state: 'Closed', ended: closes, result: tally(choices, 8, picks) },
        })
        await log('Ballot closed', 1, days - 4, 'Voting closed', 'Scheduled close', { ballot: ballotId })
      }
    }
    async function decision(
      days: number,
      decision: string,
      status: string,
      text: string,
      conditions = '',
    ) {
      await log('Decision', 0, days, status, text, {
        decision,
        conditions,
        ballots,
        recommendations,
        review: conditions ? day(days - 28) : '',
      })
    }
    const plan = async (days: number, steps: string, resources: string) => {
      const key = await log(
        'Plan',
        1,
        days,
        'Implementation in progress',
        'Offer work through the task board.',
        {
          title,
          steps,
          resources,
          user: u(4),
          category,
          start: day(days - 1),
          target: day(days - 14),
          review: day(days - 28),
        },
      )
      await log('Accept coordination', 4, days - 1, 'Implementation in progress', '', {
        plan: key,
        user: u(4),
      })
    }
    await revise(author, age, 'Submitted')
    await log('Submitted', author, age, 'Submitted')
    return { ideaId, number: () => number, revise, log, say, poll, decision, recommendations, plan }
  }
  const main = await story(
    'Replace the drying cabinet',
    'A low-energy cabinet could cut electricity and rework costs. Compare a four-week trial with the old process.',
    121,
    'Closed',
    3,
    6,
    3,
    {
      initial: '5000',
      expense: '80',
      revenue: '0',
      savings: '700',
      hours: '12',
      problem: 'The current cabinet heats the full room.',
      criteria: 'Review monthly cash savings and defects after four weeks.',
      risks: 'Humidity can slow thick stock.',
    },
  )
  await main.say(4, 120, 'Support · A smaller cabinet would free a preparation table.')
  await main.say(5, 119, 'Concern · The filter replacement and service fee are missing.')
  await main.log('Invited', 3, 118, 'Submitted', '', { user: u(6) })
  await main.log('Joined', 6, 117, 'Submitted', '', { user: u(6) })
  await main.say(6, 116, 'Additional information · Service and filters together cost $150 per month.')
  await main.revise(6, 115, 'Included service and filters', {
    expense: '150',
    assumptions: 'Same monthly volume. Includes maintenance.',
  })
  await main.log('Revised', 6, 115, 'Submitted', 'Updated the service estimate.')
  main.recommendations.push(
    await main.log(
      'Recommendation',
      1,
      114,
      'Under review',
      'Keep the old cabinet during a short trial.',
      { recommendation: 'Accept' },
    ),
  )
  await main.poll(113, [0, 0, 1, 0, 0, 2, 0])
  await main.decision(
    108,
    'Approve',
    'Approved',
    'The trial is reversible and the projected savings justify evaluating it.',
    'Retain a fallback for thick paper.',
  )
  const steps = [
    'Prepare the ventilation space',
    'Check sample drying times',
    'Review the first month of use',
  ]
  await main.plan(107, steps.join('\n'), 'Cabinet, ventilation space, sample stock')
  await main.log('Draft tasks created', 1, 105, 'Implementation in progress')
  let priorId = ''
  for (const [j, title] of steps.entries()) {
    const taskId = id(),
      createdAt = at(105),
      completedAt = at([103, 100, 68][j]),
      actorId = u(4 + j)
    const spec = { ...emptySpec(category), title, required: false, priors: priorId ? [priorId] : [] }
    await tx.task.create({
      data: {
        ...fields(spec),
        id: taskId,
        businessId,
        creatorId: u(1),
        state: 'Completed',
        createdAt,
        completedAt,
      },
    })
    await tx.ideaTask.create({
      data: { ideaId: main.ideaId, number: main.number(), taskId, generation: 'step/' + j },
    })
    if (priorId)
      await tx.taskDependency.create({
        data: { id: id(), taskId, priorId, actorId: u(1), at: createdAt },
      })
    await tx.taskAssignment.create({
      data: { id: id(), taskId, userId: actorId, source: 'Claimed', at: at([104, 102, 99][j]) },
    })
    for (const [action, actor, at] of [
      ['Created', u(1), createdAt],
      ['Published', u(1), createdAt],
      ['Completed', actorId, completedAt],
    ] as const)
      await tx.taskEvent.create({
        data: { id: id(), taskId, actorId: actor, action, at, snapshot: spec },
      })
    await tx.taskRecord.create({
      data: {
        id: id(),
        taskId,
        actorId,
        at: completedAt,
        kind: 'Contribution',
        category: 'Completed',
        state: 'Recorded',
        text: title,
      },
    })
    priorId = taskId
  }
  await main.log('Implemented', 1, 67, 'Implemented', 'All three tasks finished.')
  await main.log(
    'Outcome',
    1,
    66,
    'Outcome review',
    'Fictional report · $520 monthly reduction after service, $30 below projection.',
    {
      result: 'Met expectations',
      expectations: '$550 monthly reduction with no increase in defects.',
      costs: '$5,000 initial, $150 monthly service.',
      benefits: '$670 gross monthly savings. Defect count unchanged.',
      problems: 'Thick stock required extra drying.',
      lessons: 'Keep separate drying settings.',
      followup: 'No further test planned.',
    },
  )
  await main.log('Closed', 1, 65, 'Closed', 'Review complete.')
  const product = await story(
    'Pocket print collection',
    'Trial small seasonal prints using offcuts.',
    89,
    'Declined',
    5,
    13,
    1,
  )
  await product.poll(84, [0, 0, 0, 0, 1, 2])
  await product.decision(
    78,
    'Decline',
    'Declined',
    'Most supported the trial. The supplier cannot guarantee enough consistent stock for a collection.',
  )
  const schedule = await story(
    'Stagger afternoon handovers',
    'Add a short overlap for voluntary handovers.',
    64,
    'Deferred',
    4,
    7,
    6,
  )
  await schedule.poll(60, [0, 1, 0, 1])
  await schedule.decision(54, 'Defer', 'Deferred', 'Review coverage after the holiday period.')
  const delivery = await story(
    'Evening collection service',
    'Evaluate late collections once a week.',
    45,
    'Outcome review',
    7,
    14,
    2,
  )
  await delivery.decision(
    41,
    'Approve a limited evaluation',
    'Approved',
    'Pilot one evening per week.',
    'Stop if the building closes early.',
  )
  await delivery.plan(40, 'Check access\nTest the collection desk', 'Temporary pickup desk')
  await delivery.log(
    'Outcome',
    1,
    30,
    'Outcome review',
    'Customers could not access the building after hours.',
    {
      result: 'Discontinued',
      expectations: 'Six pickups per evening.',
      problems: 'Early building closure',
      stopped: 'Insufficient access',
      lessons: 'Confirm building access first.',
      followup: 'Consider weekend access instead.',
    },
  )
  const label = await story(
    'Reusable sample sleeves',
    'Replace single-use sleeves with labeled sets.',
    40,
    'Voting closed',
    6,
    5,
    5,
  )
  await label.poll(36, [])
  const guide = await story(
    'Short proofing demonstration',
    'Offer peer practice at the sample table.',
    25,
    'Implementation in progress',
    5,
    8,
    7,
  )
  await guide.decision(20, 'Approve', 'Approved', 'The sample table is free between runs.')
  await guide.plan(19, 'Prepare sample cards\nArrange a practice table', 'Sample cards')
  await guide.log('Progress', 4, 10, 'Implementation in progress', 'Waiting for replacement cards.', {
    completed: 'Table prepared',
    remaining: 'Host demonstration',
    blocked: 'Stock unavailable',
  })
  const layout = await story(
    'Move the returns shelf',
    'Test better separation of signed proofs from returns.',
    38,
    'Outcome review',
    3,
    2,
    8,
  )
  await layout.decision(31, 'Approve', 'Approved', 'Try a temporary change.')
  await layout.plan(30, 'Move shelf', 'Temporary labels')
  await layout.log('Implemented', 1, 28, 'Implemented', 'Shelf moved.')
  await layout.log('Outcome', 2, 14, 'Outcome review', 'Fewer mix-ups but more walking.', {
    expectations: 'Shorter turnaround',
    result: 'Further evaluation needed',
    followup: 'Repeat during a busy week.',
  })
  const vote = await story(
    'Offer sample consultations',
    'Choose a format for short sessions before a large order.',
    9,
    'Voting open',
    7,
    14,
    2,
  )
  await vote.say(3, 7, 'Question · Would a remote session show paper texture?')
  await vote.say(6, 6, 'Alternative · Send a sample pack before the call.')
  await vote.poll(3, [1, 0, 2], ['In person', 'Remote', 'Both'], true)
  const supply = await story(
    'Combine packaging orders',
    'Consider bulk ordering to reduce delivery expenses.',
    7,
    'Voting open',
    4,
    5,
    5,
    { expense: '30', savings: '95', revenue: '0' },
  )
  await supply.poll(2, [0, 1, 0, 2], undefined, true)
  const clarify = await story(
    'Add a stock label',
    'Show which sample shelf needs refilling.',
    4,
    'Additional information requested',
    3,
    0,
  )
  await clarify.log(
    'Review',
    1,
    3,
    'Additional information requested',
    'Where would a label be easiest to see?',
  )
  const quiet = await story(
    'Quiet preparation area',
    'Keep the back table free for checking final proofs.',
    2,
    'Open for discussion',
    6,
    1,
  )
  await quiet.log('Review', 2, 1.8, 'Open for discussion', 'Consider both table locations.')
  await quiet.say(4, 1, 'Concern · The loading door can be noisy.')
  await quiet.say(3, 0.4, 'Alternative · Try the west table in the afternoon.')
  const approved = await story(
    'Reuse display frames',
    'Move returned frames into a shared sample rack before ordering new frames.',
    16,
    'Approved',
    3,
    5,
    5,
    { expense: '0', savings: '75', revenue: '0' },
  )
  await approved.decision(
    8,
    'Approve in stages',
    'Approved',
    'Try one rack and review wear before expanding.',
    'Inspect frames before reuse.',
  )
}
