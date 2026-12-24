import { type Tx } from '../security.js'
import { fields } from '../schedule/store.js'
import { hour } from '../../../../packages/shared/time.js'
import { emptySpec } from '../../../../packages/shared/tasks.js'
import { type Definition } from '../../../../packages/shared/schedule.js'
import {
  blank,
  categories,
  unrestricted,
  vacant,
  type Kind,
  type Content,
  type Details,
} from '../../../../packages/shared/learning.js'
// Summit Studio is a fictional, disposable test workspace. No production instruction.
const topics: [number, string, string][] = [
  [
    0,
    'Welcome to Summit Studio',
    'Read the workshop board for current contacts. Ask the host which counters are open and where visitors should wait.',
  ],
  [
    0,
    'Finding the right instructions',
    'Search by a material or process. Check the effective version before following a linked historical copy.',
  ],
  [
    1,
    'Handover notes',
    'List the order code, finished checks and remaining work. Ask the incoming partner to confirm before transferring responsibility.',
  ],
  [
    1,
    'Matching print samples',
    'Compare the proof and order code side by side. Put uncertain matches in the review tray and note the reason.',
  ],
  [
    2,
    'Correcting a time entry',
    'Open your time history, choose the entry and describe the correction. Include actual start, breaks and end for independent review.',
  ],
  [
    2,
    'Recording a teaching session',
    'Agree on a topic together. Each participant records their own work activity and checks the clock summary before submitting.',
  ],
  [
    3,
    'Greeting a first visitor',
    'Ask what they came to make. Show the display book and explain how a proof is approved before a print run.',
  ],
  [
    3,
    'A pickup without a receipt',
    'Keep the order behind the desk. Ask the host to check the collection record privately.',
  ],
  [
    4,
    'Reporting a workshop concern',
    'Pause the affected work. Identify the location to the host and follow approved site instructions. Fictional scenario only.',
  ],
  [
    5,
    'Using the mock proof console',
    'Use the sandbox order code and select Preview. Only a matching proof can move to the practice tray. Simulation only.',
  ],
  [
    5,
    'Label printer practice',
    'Use the sample queue, choose a demonstration template and compare the mock label with the proof. No real equipment is controlled.',
  ],
  [
    6,
    'Planning a demonstration',
    'Agree on the steps and a time with a partner. Use fictional materials, record observations and request more practice where needed.',
  ],
  [
    7,
    'Working time and ownership',
    'Accepted hours have equal value. Teaching and learning use the same rules as other work. Ownership is a separate allocation.',
  ],
  [
    7,
    'Handling private records',
    'Keep personal references out of room messages. Send credential information only through the verification form.',
  ],
  [
    8,
    'Resolving mismatched codes',
    'Compare each digit against the approved proof. Mark the discrepancy and request independent verification before release.',
  ],
  [
    8,
    'Duplicate queue entries',
    'Compare the request identifiers. Leave both records intact and ask the coordinator to resolve the duplicate.',
  ],
  [
    9,
    'How do I change a shift?',
    'Use My Schedule to offer the shift. You retain responsibility until an exchange completes or the claim is released.',
  ],
  [
    9,
    'Where should I ask for help?',
    'See Peer learning for listed topics or ask the workshop host. For order-specific help, include the order code.',
  ],
  [
    1,
    'Counting blank stock',
    'Separate samples from usable sheets. Count each size independently and record damaged stock separately.',
  ],
  [
    1,
    'Preparing the gallery packet',
    'Use the current exhibition list. Match the proof, sleeve and label before handing the packet to the host.',
  ],
]
const procedures = [
  ['Open the welcome desk', 'Read the day sheet', 'Set out the display book', 'Check the host contact'],
  [
    'Verify gallery packets',
    'Match the print and order code',
    'Place the matched proof in its sleeve',
    'Verify the packet label',
  ],
  [
    'Review a sample order',
    'Open the practice ticket',
    'Compare size and finish to the proof',
    'Confirm customer approval is recorded',
  ],
  [
    'Count paper stock',
    'Sort by size',
    'Count unused sheets separately',
    'Have another partner recheck exceptions',
  ],
  [
    'Practice a console proof',
    'Find the mock order',
    'Select Preview and match the code',
    'Check that no live job was selected',
  ],
  [
    'Respond to a mismatch',
    'Hold the packet',
    'Record the two codes privately',
    'Confirm the host has accepted the issue',
  ],
  [
    'Prepare a pickup',
    'Locate the pickup record',
    'Check collection authority privately',
    'Confirm the correct packet',
  ],
  [
    'Check a print sample',
    'Lay out the approved proof',
    'Compare orientation and margins',
    'Record any variation',
  ],
  [
    'Hand over the counter',
    'List open tickets',
    'Discuss unresolved checks',
    'Confirm the incoming partner accepted',
  ],
  [
    'Close the gallery',
    'Collect sample folders',
    'Return proofs to labelled trays',
    'Confirm outstanding work is recorded',
  ],
]
export async function seedTraining(tx: Tx, reference: Date) {
  const members = await tx.membership.findMany({ orderBy: { id: 'asc' } }),
    u = (i: number) => members[i].userId,
    businessId = members[0].businessId
  const category = await tx.workCategory.findFirstOrThrow({ orderBy: { id: 'asc' } })
  let n = 0
  const id = () => '78000000-0000-4000-8000-' + String(++n).padStart(12, '0')
  const at = (days: number) => new Date(+reference + days * 24 * hour)
  async function item(
    kind: Kind,
    title: string,
    extra: Partial<Content>,
    previous?: string,
    stage = 'Published',
  ) {
    const itemId = previous ?? id(),
      revisionId = id()
    if (previous) await tx.learningItem.update({ where: { id: itemId }, data: { version: 2 } })
    else
      await tx.learningItem.create({
        data: { id: itemId, kind, businessId, pinned: title === 'Welcome to Summit Studio' },
      })
    const data = { ...blank(), title, ...extra }
    const when = at(previous ? -1 : -90)
    await tx.learningRevision.create({
      data: {
        id: revisionId,
        itemId,
        number: previous ? 2 : 1,
        authorId: u(1),
        at: when,
        effective: when,
        data,
        stage,
        change: previous ? 'Acknowledgment required' : 'Minor clarification',
        reason: previous
          ? 'Check the packet label after inserting the proof.'
          : 'Summit Studio demonstration',
      },
    })
    return { itemId, id: revisionId }
  }
  async function fact(
    kind: string,
    state: string,
    user: number,
    revisionId?: string,
    data: Details = {},
    actor = user,
    days = -3,
    until?: number,
    parentId?: string,
    workId?: string,
  ) {
    const key = id()
    await tx.learningRecord.create({
      data: {
        id: key,
        kind,
        state,
        actorId: u(actor),
        businessId,
        userId: u(user),
        revisionId,
        data,
        at: at(days),
        effective: at(days),
        until: until === undefined ? undefined : at(until),
        parentId,
        workId,
      },
    })
    return key
  }
  for (const [i, title, text] of topics)
    await item('Article', title, {
      category: categories[i],
      tags: ['Studio', categories[i]],
      description: text.split('.')[0] + '.',
      topic: i === 9 ? 'FAQ' : 'Reference',
      blocks: [{ type: 'Paragraph', text, href: '' }],
    })
  await item(
    'Article',
    'Workshop review notes',
    { restricted: true, description: 'Fictional private working draft.' },
    undefined,
    'Draft',
  )
  const docs = []
  for (const [i, [title, first, second, check]] of procedures.entries()) {
    const d: Partial<Content> = {
      description: 'Fictional gallery exercise only. Use authorized site instructions for real work.',
      category: categories[1],
      tags: ['Workshop', 'Gallery'],
      topic: 'Instructions',
      blocks: [
        { type: 'Preparation', text: first, href: '' },
        { type: 'Ordered steps', text: second, href: '' },
        { type: 'Required checks', text: check, href: '' },
      ],
    }
    if (i === 1) {
      const original = await item('Procedure', title, { ...d, ack: true, blocks: d.blocks!.slice(0, 2) })
      await fact('Acknowledgment', 'Reviewed', 3, original.id)
      docs.push(await item('Procedure', title, { ...d, ack: true }, original.itemId))
    } else docs.push(await item('Procedure', title, d))
  }
  await fact(
    'Suggestion',
    'Submitted',
    4,
    docs[1].id,
    {
      text: 'Specify the label location.',
      explanation: 'Two sleeves look alike.',
      replacement: 'Compare the lower label with the print code.',
    },
    4,
    -0.5,
  )
  const skill = await item('Qualification', 'Proof review sign-off', {
    credential: 'Verified competency',
    practical: ['Match proof codes', 'Demonstrate a hold'],
    description: 'Required to verify specialist proofs.',
  })
  const ext = await item('Qualification', 'Gallery courier certificate', {
    credential: 'External certification',
    issuer: 'Fictional Gallery Register',
    description: 'Independent verification required for contracted gallery collections.',
  })
  const courses = []
  for (const [i, title] of [
    'General partner orientation',
    'Customer service fundamentals',
    'Order processing',
    'Inventory procedures',
    'Equipment familiarization',
    'Quality verification',
  ].entries()) {
    const [lesson, a, b, c] = procedures[[0, 6, 2, 3, 4, 7][i]]
    const practical = i === 5
    const v = await item('Course', title, {
      category: 'Training',
      description: lesson + ' in a fictional practice session.',
      objectives: 'Demonstrate how to ' + lesson.toLowerCase() + '.',
      minutes: 15,
      prerequisites:
        i === 2 ? [courses[1].itemId] : i === 5 ? [courses[2].itemId, courses[4].itemId] : [],
      reviewerSkill: practical ? skill.itemId : null,
      modules: [
        {
          title: lesson,
          body: a + '. ' + b + '. ' + c + '.',
          reading: [],
          exercise: practical ? 'Demonstrate using sample proofs.' : '',
          questions: [
            {
              type: practical ? 'Practical demonstration' : 'Single choice',
              prompt: practical ? 'Describe the demonstration.' : 'What follows preparation?',
              options: practical ? [] : [b, 'Skip the checks', 'Discard the ticket'],
              correct: practical ? [] : [0],
              required: true,
              explanation: 'Follow the practice sequence.',
            },
          ],
        },
        ...(i === 0
          ? [
              {
                title: 'Find assistance',
                body: 'Ask the host or another partner for help.',
                questions: [],
                reading: [],
                exercise: '',
              },
            ]
          : []),
      ],
    })
    courses.push(v)
  }
  const auth = await item('Qualification', 'Mock console authorization', {
    credential: 'Equipment authorization',
    automatic: true,
    prerequisites: [courses[4].itemId],
    description: 'The practice console requires familiarity with the preview function.',
  })
  await fact(
    'Credential',
    'Qualified',
    1,
    skill.id,
    { source: 'Fictional external verification' },
    0,
    -60,
  )
  await fact(
    'Credential',
    'Qualified',
    5,
    ext.id,
    { issuer: 'Fictional Gallery Register', reference: 'SAMPLE-005' },
    1,
    -40,
    4,
  )
  await fact(
    'Credential',
    'Qualified',
    6,
    ext.id,
    { issuer: 'Fictional Gallery Register', reference: 'SAMPLE-006' },
    1,
    -40,
    -2,
  )
  await fact(
    'Request',
    'External',
    4,
    ext.id,
    {
      issuer: 'Fictional Gallery Register',
      reference: 'SAMPLE-004',
      text: 'Review my fictional collection certificate.',
    },
    4,
    -1,
    60,
  )
  const enrollment = await fact('Enrollment', 'Enrolled', 4, courses[0].id, {}, 4, -2)
  const attempt = await fact(
    'Attempt',
    'Passed',
    4,
    courses[0].id,
    { index: 0, number: 1, answers: [[0]], score: 100, results: [true] },
    4,
    -1,
    undefined,
    enrollment,
  )
  await fact(
    'Module',
    'Completed',
    4,
    courses[0].id,
    { index: 0, source: attempt },
    4,
    -1,
    undefined,
    enrollment,
  )
  await fact('Skills', 'Share', 1, undefined, {
    text: 'Practice proofs, sample checks and pickup records. Available weekday mornings.',
  })
  await fact('Request', 'Practical', 7, skill.id, {
    text: 'I can demonstrate the proof check with the sample cards.',
  })
  async function shift(
    title: string,
    start: Date,
    access: Definition['access'],
    claims: number[] = [],
    cancel = false,
    procedure?: string,
  ) {
    const key = id(),
      end = new Date(+start + 2 * hour)
    const d: Definition = {
      title,
      description: 'Fictional training workspace',
      responsibilities: title,
      mode: 'On-site',
      location: 'Gallery',
      minimum: 1,
      capacity: Math.max(1, claims.length, ...(access?.positions.map((p) => p.slot) ?? [])),
      opens: null,
      deadline: null,
      start: +start,
      end: +end,
      categories: [category.id],
      equipment: '',
      instructions: 'Use demonstration materials only.',
      notes: '',
      flexible: false,
      access,
      procedure,
    }
    await tx.shift.create({
      data: {
        ...fields(d, [category.name]),
        id: key,
        creatorId: members[1].id,
        createdAt: at(-10),
        publishedAt: at(-10),
        state: cancel ? 'Cancelled' : 'Published',
      },
    })
    for (const [i, m] of claims.entries())
      await tx.shiftAssignment.create({
        data: {
          id: id(),
          shiftId: key,
          memberId: members[m].id,
          slot: i + 1,
          start,
          end,
          claimedAt: at(-9),
          state: cancel ? 'Cancelled' : 'Claimed',
          closedAt: cancel ? at(-1) : null,
        },
      })
    return key
  }
  await shift(
    'Mock console practice',
    at(25),
    {
      ...unrestricted(),
      required: [auth.itemId],
      reason: 'Preview controls require console authorization.',
    },
    [],
    false,
    docs[4].id,
  )
  await shift('Gallery collection', at(26), {
    ...unrestricted(),
    required: [ext.itemId],
    reason: 'Contract requires a current gallery courier certificate.',
  })
  await shift(
    'Courier coverage review',
    at(27),
    {
      ...unrestricted(),
      required: [ext.itemId],
      reason: 'Contract requires a current gallery courier certificate.',
    },
    [5],
  )
  const supervised = {
    ...unrestricted(),
    reason: 'Independent specialist must supervise sample reviews.',
    positions: [
      {
        ...vacant(2),
        label: 'Sample review',
        mode: 'Supervised training' as const,
        objective: 'Compare a mock proof',
        checks: ['Check orientation', 'Record the variation'],
        supervisor: u(1),
        supervisorSkill: skill.itemId,
      },
    ],
  }
  await shift('Supervised gallery workshop', at(29), supervised, [1], false, docs[7].id)
  const practice = await shift('Joint proof review', at(-5.5), supervised, [1, 7])
  await fact(
    'Supervision',
    'Passed',
    7,
    skill.id,
    {
      checks: supervised.positions[0].checks,
      feedback: 'Both steps demonstrated with the practice proof.',
      slot: 2,
    },
    1,
    -5.45,
    undefined,
    undefined,
    practice,
  )
  const shiftId = await shift('Gallery restart', at(28), undefined, [3], true)
  let prior = ''
  for (const [i, title] of [
    'Verify gallery list',
    'Pack gallery sleeves',
    'Check packet labels',
    'Replace old signage',
  ].entries()) {
    const taskId = id(),
      completed = i === 0,
      old = [u(3)],
      items = [
        { text: 'Check the sample', required: true },
        { text: 'Seal the folder', required: true },
      ]
    const d = {
      ...emptySpec(category.id),
      kind: 'Individual' as const,
      title,
      people: old,
      shiftId,
      items,
      procedure: docs[1].id,
      ...(i === 2
        ? {
            access: {
              ...unrestricted(),
              required: [skill.itemId],
              reason: 'Final specialist proof check.',
            },
          }
        : {}),
      priors: prior ? [prior] : [],
    }
    await tx.task.create({
      data: {
        id: taskId,
        businessId,
        creatorId: u(1),
        state: completed ? 'Completed' : 'Cancelled',
        shiftId,
        details: d,
        title,
        kind: d.kind,
        categoryId: category.id,
        priority: d.priority,
        required: d.required,
        capacity: 1,
        createdAt: at(-6),
        completedAt: completed ? at(-3) : null,
      },
    })
    await tx.taskAssignment.create({
      data: { id: id(), taskId, userId: u(3), source: 'Assigned', at: at(-6), endedAt: at(-1) },
    })
    for (const [position, step] of items.entries()) {
      const checked = completed || (i === 1 && !position)
      await tx.taskItem.create({
        data: {
          id: id(),
          taskId,
          position,
          ...step,
          workerId: checked ? u(3) : null,
          at: checked ? at(-4) : null,
        },
      })
    }
    if (i <= 1)
      await tx.taskRecord.create({
        data: {
          id: id(),
          taskId,
          actorId: u(3),
          kind: 'Contribution',
          category: completed ? 'Completed' : 'Partial progress',
          state: 'Recorded',
          text: 'Proof list checked.',
          at: at(-4),
        },
      })
    if (prior)
      await tx.taskDependency.create({
        data: { id: id(), taskId, priorId: prior, actorId: u(1), at: at(-6) },
      })
    await tx.taskEvent.create({
      data: {
        id: id(),
        taskId,
        actorId: u(1),
        at: at(-1),
        action: completed ? 'Completed' : i === 3 ? 'Cancelled' : 'Cancelled with shift',
        snapshot: { old, state: completed ? 'Completed' : i === 1 ? 'Partially completed' : 'Open' },
      },
    })
    prior = taskId
  }
}
