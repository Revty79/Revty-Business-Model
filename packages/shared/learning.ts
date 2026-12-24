import { z } from 'zod'
export const categories = [
  'Getting Started',
  'General Operations',
  'Administration',
  'Customer Service',
  'Safety',
  'Equipment',
  'Training',
  'Business Policies',
  'Troubleshooting',
  'Frequently Asked Questions',
  'Other',
]
export const kinds = ['Article', 'Procedure', 'Course', 'Qualification'] as const
export type Kind = (typeof kinds)[number]
export const topics = [
  'Reference',
  'Instructions',
  'Business policy',
  'Training materials',
  'Equipment instructions',
  'Safety information',
  'Troubleshooting',
  'Customer service',
  'Administration',
  'FAQ',
] as const
export const credentials = [
  'Internal training',
  'Verified competency',
  'External certification',
  'Equipment authorization',
  'Safety',
  'Procedure acknowledgment',
  'Onboarding',
  'Custom',
] as const
export const changes = [
  'Minor clarification',
  'Updated procedure',
  'Acknowledgment required',
  'Retraining required',
] as const
export const sections = [
  'Purpose',
  'Required knowledge',
  'Equipment',
  'Materials',
  'Preparation',
  'Ordered steps',
  'Required checks',
  'Optional checks',
  'Completion criteria',
  'Common mistakes',
  'Troubleshooting',
  'Escalation',
] as const
export const formats = [
  'Paragraph',
  'Heading',
  'Numbered instructions',
  'Bullets',
  'Checklist',
  'Table',
  'Important',
  'Warning',
  'Link',
  ...sections,
] as const
export const modes = [
  'Independent',
  'Supervised training',
  'Observation',
  'Practical assessment',
] as const
export const questionTypes = [
  'Single choice',
  'Multiple choice',
  'True or false',
  'Written response',
  'Practical demonstration',
] as const
const id = z.uuid(),
  ids = z.array(id).max(80),
  note = z.string().trim().max(3000),
  short = z.string().trim().max(160),
  title = short.min(1)
const day = z.union([z.literal(''), z.iso.date()])
export const safeLink = (v: string) =>
  /^\/(?:tasks|schedule|training|time|messages|partners)(?:\/[a-z\d-]+)*$/i.test(v) ||
  (/^https:\/\//i.test(v) &&
    !/[\\\s]/.test(v) &&
    URL.canParse(v) &&
    !new URL(v).username &&
    !new URL(v).password)
const band = { required: ids, any: ids, preferred: ids }
const position = z.strictObject({
  ...band,
  slot: z.int().min(1).max(500),
  label: short,
  mode: z.enum(modes),
  supervisor: id.nullable(),
  supervisorSkill: id.nullable(),
  objective: note,
  checks: z.array(title).max(30),
})
export const access = z.strictObject({
  ...band,
  reason: note,
  whole: z.boolean(),
  positions: z.array(position).max(100),
})
export type Access = z.infer<typeof access>
export type Position = z.infer<typeof position>
export const unrestricted = (): Access => ({
  required: [],
  any: [],
  preferred: [],
  positions: [],
  reason: '',
  whole: true,
})
export const vacant = (slot: number): Position => ({
  slot,
  label: '',
  mode: 'Independent',
  required: [],
  any: [],
  preferred: [],
  supervisor: null,
  supervisorSkill: null,
  objective: '',
  checks: [],
})
export const question = z.strictObject({
  type: z.enum(questionTypes),
  prompt: title,
  options: z.array(title).max(20),
  correct: z.array(z.int().min(0).max(19)).max(20),
  required: z.boolean(),
  explanation: note,
})
const moduleSchema = z.strictObject({
  title,
  body: note,
  reading: ids,
  exercise: note,
  questions: z.array(question).max(40),
})
export const content = z.strictObject({
  title,
  description: note,
  category: title,
  tags: z.array(title).max(30),
  topic: z.enum(topics),
  restricted: z.boolean(),
  effective: day,
  review: day,
  deadline: day,
  ack: z.boolean(),
  responsibilities: note,
  blocks: z
    .array(z.strictObject({ type: z.enum(formats), text: note, href: z.string().trim().max(500) }))
    .max(80),
  related: ids,
  work: ids,
  prerequisites: ids,
  objectives: note,
  audience: note,
  minutes: z.int().min(0).max(100000),
  sequential: z.boolean(),
  modules: z.array(moduleSchema).max(60),
  pass: z.int().min(0).max(100),
  shuffle: z.boolean(),
  shuffleAnswers: z.boolean(),
  attempts: z.int().min(0).max(1000),
  wait: z.int().min(0).max(525600),
  credential: z.enum(credentials),
  issuer: short,
  renew: z.int().min(0).max(36500),
  reminders: z.array(z.int().min(1).max(3650)).max(12),
  automatic: z.boolean(),
  practical: z.array(title).max(50),
  reviewerSkill: id.nullable(),
  reviewer: id.nullable(),
  external: z.boolean(),
  retrain: z.boolean(),
})
export type Content = z.infer<typeof content>
export type Question = z.infer<typeof question>
export type Lesson = Content['modules'][number]
export const blank = (): Content => ({
  title: '',
  description: '',
  category: categories[0],
  tags: [],
  topic: 'Reference',
  restricted: false,
  effective: '',
  review: '',
  deadline: '',
  ack: false,
  responsibilities: '',
  blocks: [],
  related: [],
  work: [],
  prerequisites: [],
  objectives: '',
  audience: '',
  minutes: 0,
  sequential: true,
  modules: [],
  pass: 80,
  shuffle: false,
  shuffleAnswers: false,
  attempts: 0,
  wait: 0,
  credential: 'Internal training',
  issuer: '',
  renew: 0,
  reminders: [60, 30, 14, 7],
  automatic: false,
  practical: [],
  reviewerSkill: null,
  reviewer: null,
  external: false,
  retrain: false,
})
export const external = (d: Content) => d.external || d.credential === 'External certification'
export const manual = (q: Question) =>
  q.type === 'Written response' || q.type === 'Practical demonstration'
export type Revision = {
  id: string
  itemId: string
  kind: Kind
  authorId: string
  at: number
  number: number
  stage: string
  change: string
  reason: string
  effective: number
  data: Content
}
export type Item = {
  id: string
  kind: Kind
  version: number
  archived: boolean
  pinned: boolean
  current: Revision | null
  history: Revision[]
}
export type Details = {
  text?: string
  explanation?: string
  replacement?: string
  reference?: string
  issuer?: string
  privateNote?: string
  feedback?: string
  date?: string
  index?: number
  number?: number
  score?: number
  answers?: (string | number[])[]
  checks?: string[]
  slot?: number
  title?: string
  source?: string
  versions?: string[]
  needs?: string[]
  results?: boolean[]
}
export type Fact = {
  id: string
  kind: string
  state: string
  actorId: string
  userId: string
  revisionId: string | null
  itemId: string | null
  parentId: string | null
  workId: string | null
  at: number
  effective: number | null
  until: number | null
  data: Details
}
export type Standing = {
  id: string
  userId: string
  status: string
  valid: boolean
  until: number | null
  needs: string[]
}
export type Gate = {
  mine?: boolean
  trainee?: string
  slot: number
  label: string
  mode: string
  missing: string[]
  messages: string[]
  preferred: string[]
  allowed: boolean
  open: boolean
  count?: number
  eligible?: string[]
  affected?: boolean
  alternatives?: string[][]
}
export type Restoration = {
  id: string
  version: number
  state: string
  reason: string
  original: string[]
  issues: string[]
}
export type TrainingData = {
  items: Item[]
  categories: { id: string; name: string; retired: boolean }[]
  facts: Fact[]
  standing: Standing[]
  gates: Record<string, Gate[]>
  restoration: Record<string, Restoration[]>
  needs: Record<string, string[]>
  reviewable: string[]
  names: Record<string, string>
  assignable: string[]
}
export const documentKind = (k: string) => k === 'Article' || k === 'Procedure'
export const pending = (facts: Fact[], f: Fact) =>
  !facts.some(
    (r) =>
      r.parentId === f.id &&
      ['Decision', 'Evaluation', 'Outcome'].includes(r.kind) &&
      r.state !== 'Clarification',
  )
export const matches = (r: Revision, term: string) => {
  const d = r.data
  const fields = [
    d.title,
    d.tags.join(' '),
    d.description,
    d.category,
    d.topic,
    d.responsibilities,
    ...d.blocks.map((b) => b.text),
    d.objectives,
    ...d.modules.map((m) => m.title + ' ' + m.body),
  ].map((v) => v.toLowerCase())
  return term
    .toLowerCase()
    .trim()
    .split(/\s+/)
    .reduce((score, word) => {
      const i = fields.findIndex((s) => s.includes(word))
      return i < 0 || !score ? 0 : score + (i === 0 ? 10 : i === 1 ? 5 : 1)
    }, 1)
}
export function procedureSteps(d: Content) {
  return d.blocks
    .filter((b) => ['Required checks', 'Optional checks', 'Ordered steps', 'Checklist'].includes(b.type))
    .flatMap((b) =>
      b.text
        .split('\n')
        .map((text) => ({ text: text.trim(), required: b.type !== 'Optional checks' }))
        .filter((x) => x.text),
    )
}
export function availablePosition(
  gates: Record<string, Gate[]>,
  task: { id: string; shiftId: string | null; people: string[] },
  user: string,
) {
  const independent = (g: Gate) => g.allowed && !['Observation', 'Practical assessment'].includes(g.mode)
  if (task.shiftId && gates[task.shiftId] && !gates[task.shiftId].some((g) => g.mine && independent(g)))
    return false
  const seats = gates[task.id]
  return !seats || seats.some((g) => (task.people.includes(user) ? g.mine : g.open) && independent(g))
}
