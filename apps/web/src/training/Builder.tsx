import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  blank,
  changes,
  content,
  credentials,
  documentKind,
  formats,
  manual,
  questionTypes,
  sections,
  topics,
  type Kind,
  type Item,
  type Content,
  type Lesson,
  type Question,
} from '../../../../packages/shared/learning'
import { useLearn, Choice, choices, Checks, Text, Toggle, EditList, Body } from './common'

const example = (): Content['blocks'] => sections.map((type) => ({ type, text: '', href: '' }))
const question = (): Question => ({
  type: 'Single choice',
  prompt: '',
  options: ['', ''],
  correct: [],
  required: false,
  explanation: '',
})
function Modules({ d, patch }: { d: Content; patch: (v: Partial<Content>) => void }) {
  const { current } = useLearn()
  return (
    <EditList<Lesson>
      label="Module"
      rows={d.modules}
      set={(modules) => patch({ modules })}
      create={() => ({ title: '', body: '', reading: [], exercise: '', questions: [] })}
      render={(m, edit) => (
        <>
          <Text short label="Module title" value={m.title} change={(title) => edit({ title })} />
          <Text label="Instruction" value={m.body} change={(body) => edit({ body })} />
          <Checks
            label="Required reading"
            options={current
              .filter((v) => documentKind(v.kind) && !v.data.restricted)
              .map((v) => [v.id, v.data.title + ' · v' + v.number])}
            value={m.reading}
            change={(reading) => edit({ reading })}
          />
          <Text
            label="Practical exercise · requires review if entered"
            value={m.exercise}
            change={(exercise) => edit({ exercise })}
          />
          <EditList<Question>
            label="Question"
            rows={m.questions}
            set={(questions) => edit({ questions })}
            create={question}
            render={(q, change) => (
              <>
                <Choice
                  label="Question type"
                  options={choices(questionTypes)}
                  value={q.type}
                  change={(type) =>
                    change({
                      ...question(),
                      type: type as Question['type'],
                      prompt: q.prompt,
                      options: type === 'True or false' ? ['True', 'False'] : ['', ''],
                    })
                  }
                />
                <Text
                  short
                  label="Question prompt"
                  value={q.prompt}
                  change={(prompt) => change({ prompt })}
                />
                {!manual(q) && (
                  <>
                    <p>
                      Mark the correct answer{q.type === 'Multiple choice' ? 's' : ''}. Leave unmarked to
                      retain an existing unchanged question’s private key.
                    </p>
                    {q.options.map((a, i) => (
                      <div key={i} className="learn-option">
                        <Toggle
                          label="Correct"
                          value={q.correct.includes(i)}
                          change={(on) =>
                            change({
                              correct: on
                                ? q.type === 'Multiple choice'
                                  ? [...q.correct, i]
                                  : [i]
                                : q.correct.filter((n) => n !== i),
                            })
                          }
                        />
                        {q.type === 'True or false' ? (
                          a
                        ) : (
                          <Text
                            short
                            label={'Option ' + (i + 1)}
                            value={a}
                            change={(val) =>
                              change({ options: q.options.map((v, j) => (i === j ? val : v)) })
                            }
                          />
                        )}
                      </div>
                    ))}
                    {q.type !== 'True or false' && (
                      <div className="clock-row">
                        <button
                          className="secondary"
                          type="button"
                          onClick={() => change({ options: [...q.options, ''] })}
                        >
                          Add answer
                        </button>
                        {q.options.length > 2 && (
                          <button
                            className="secondary"
                            type="button"
                            onClick={() =>
                              change({
                                options: q.options.slice(0, -1),
                                correct: q.correct.filter((i) => i < q.options.length - 1),
                              })
                            }
                          >
                            Remove last answer
                          </button>
                        )}
                      </div>
                    )}
                  </>
                )}
                <Toggle
                  label="Required for passing"
                  value={q.required}
                  change={(required) => change({ required })}
                />
                <Text
                  label="Explanation after submission"
                  value={q.explanation}
                  change={(explanation) => change({ explanation })}
                />
              </>
            )}
          />
        </>
      )}
    />
  )
}
export function Builder({ kind, item }: { kind: Kind; item?: Item }) {
  const { data, send, current, categories, busy } = useLearn(),
    go = useNavigate()
  const [version] = useState(item?.version ?? 0)
  const [d, set] = useState<Content>(
    () => item?.history[0].data ?? { ...blank(), blocks: kind === 'Procedure' ? example() : [] },
  )
  const [stage, status] = useState('Published'),
    [change, level] = useState<string>(changes[0]),
    [reason, explain] = useState(''),
    [error, warn] = useState('')
  const patch = (p: Partial<Content>) => set({ ...d, ...p })
  const text = (k: keyof Content, label: string, short = false) => (
    <Text label={label} short={short} value={String(d[k])} change={(value) => patch({ [k]: value })} />
  )
  const number = (k: keyof Content, label: string) => (
    <label>
      {label}
      <input
        type="number"
        min={0}
        value={Number(d[k])}
        onChange={(e) => patch({ [k]: +e.target.value })}
      />
    </label>
  )
  const toggle = (k: keyof Content, label: string) => (
    <Toggle label={label} value={!!d[k]} change={(value) => patch({ [k]: value })} />
  )
  const date = (k: keyof Content, label: string) => (
    <label>
      {label}
      <input type="date" value={String(d[k])} onChange={(e) => patch({ [k]: e.target.value })} />
    </label>
  )
  const skills = current.filter((v) => v.kind === 'Qualification')
  const other = current.filter((v) => v.itemId !== item?.id && !v.data.restricted)
  const doc = documentKind(kind)
  const work: [string, string][] = [
    ...data.tasks.rows
      .filter((t) => t.state !== 'Draft')
      .map((v) => [v.id, 'Task · ' + v.title] as [string, string]),
    ...data.tasks.templates.map((v) => [v.id, 'Task template · ' + v.spec.title] as [string, string]),
    ...data.schedule.shifts
      .filter((s) => s.state === 'Published')
      .map((s) => [s.id, 'Shift · ' + s.title] as [string, string]),
    ...data.schedule.templates.map(
      (s) => [s.id, 'Shift template · ' + s.data.title] as [string, string],
    ),
    ...data.categories.map((c) => [c.id, 'Work category · ' + c.name] as [string, string]),
  ]
  async function save() {
    const result = content.safeParse(d)
    if (!result.success) {
      warn('Check ' + result.error.issues[0].path.join(' · ') + ' · ' + result.error.issues[0].message)
      return
    }
    if (await send({ op: 'save', kind, id: item?.id, version, data: d, stage, reason, change }))
      go('/training/manage')
  }
  return (
    <section className="panel time-stack">
      <h2>
        {item ? 'Revise' : 'Create'} {kind.toLowerCase()}
      </h2>
      <form
        onSubmit={(e) => {
          e.preventDefault()
          void save()
        }}
      >
        {kind === 'Procedure' && !item && (
          <Choice
            label="Use procedure as template"
            options={[
              ['', 'Use standard sections'],
              ...current
                .filter((v) => v.kind === 'Procedure')
                .map((v) => [v.id, v.data.title] as [string, string]),
            ]}
            value=""
            change={(id) => {
              const v = current.find((r) => r.id === id)
              patch({ blocks: v?.data.blocks ?? example() })
            }}
          />
        )}
        {text('title', 'Title', true)}
        {text('description', 'Short description')}
        <div className="time-pair">
          <Choice
            label="Category"
            options={choices(
              categories.filter((k) => !k.retired || k.name === d.category).map((k) => k.name),
            )}
            value={d.category}
            change={(category) => patch({ category })}
          />
          {kind === 'Article' && (
            <Choice
              label="Content type"
              options={choices(topics)}
              value={d.topic}
              change={(topic) => patch({ topic: topic as Content['topic'] })}
            />
          )}
        </div>
        <label>
          Tags · separate with commas
          <input
            value={d.tags.join(',')}
            onChange={(e) => patch({ tags: e.target.value.split(',') })}
            onBlur={() => patch({ tags: d.tags.map((t) => t.trim()).filter(Boolean) })}
          />
        </label>
        {doc && (
          <>
            {toggle('restricted', 'Management only')}
            {text('responsibilities', 'Applicable responsibilities')}
            <EditList<Content['blocks'][number]>
              label="Section"
              rows={d.blocks}
              create={() => ({ type: 'Paragraph', text: '', href: '' })}
              set={(blocks) => patch({ blocks })}
              render={(b, edit) => (
                <>
                  <Choice
                    label="Format"
                    options={choices(formats)}
                    value={b.type}
                    change={(type) => edit({ type: type as typeof b.type })}
                  />
                  <Text
                    label={
                      b.type +
                      (b.type === 'Table'
                        ? ' · one row per line, separate cells with |'
                        : [
                              'Bullets',
                              'Checklist',
                              'Numbered instructions',
                              'Ordered steps',
                              'Optional checks',
                              'Required checks',
                            ].includes(b.type)
                          ? ' · one item per line'
                          : '')
                    }
                    value={b.text}
                    change={(text) => edit({ text })}
                  />
                  {b.type === 'Link' && (
                    <Text
                      label="HTTPS address or internal path"
                      value={b.href}
                      change={(href) => edit({ href })}
                    />
                  )}
                </>
              )}
            />
            {toggle('ack', 'Require acknowledgment')}
            {d.ack && date('deadline', 'Acknowledgment due')}
            {date('review', 'Review date')}
            {kind === 'Procedure' && (
              <Checks
                label="Required qualifications for this procedure"
                options={skills.map((v) => [v.itemId, v.data.title])}
                value={d.prerequisites}
                change={(prerequisites) => patch({ prerequisites })}
              />
            )}
            <Checks
              label="Related tasks, shifts and categories"
              value={d.work}
              options={work}
              change={(work) => patch({ work })}
            />
          </>
        )}
        {!doc && (
          <>
            <Checks
              label="Required courses, qualifications and reading"
              options={other.map((v) => [v.itemId, v.kind + ' · ' + v.data.title])}
              value={d.prerequisites}
              change={(prerequisites) => patch({ prerequisites })}
            />
            <div className="time-pair">
              <Choice
                label="Reviewer qualification"
                value={d.reviewerSkill ?? ''}
                options={[
                  ['', 'Default review rules'],
                  ...skills.map((v) => [v.itemId, v.data.title] as [string, string]),
                ]}
                change={(v) => patch({ reviewerSkill: v || null })}
              />
              <Choice
                label="Responsible reviewer"
                options={[
                  ['', 'Any authorized reviewer'],
                  ...data.members
                    .filter((m) => m.status === 'ACTIVE')
                    .map((m) => [m.id, m.name] as [string, string]),
                ]}
                value={d.reviewer ?? ''}
                change={(v) => patch({ reviewer: v || null })}
              />
            </div>
          </>
        )}
        {kind === 'Course' && (
          <>
            {text('objectives', 'Learning objectives')}
            {text('audience', 'Intended audience')}
            {number('minutes', 'Estimated minutes')}
            {toggle('sequential', 'Complete modules in order')}
            <details className="learn-fold">
              <summary>Assessment settings</summary>
              {number('pass', 'Passing percentage')}
              {number('attempts', 'Attempt limit · 0 for unlimited')}
              {number('wait', 'Minutes between attempts')}
              {toggle('shuffle', 'Randomize question order')}
              {toggle('shuffleAnswers', 'Randomize answer order')}
            </details>
            <Modules d={d} patch={patch} />
            <p>
              Each module must be explicitly completed. Create or edit a qualification and select this
              course as a requirement to connect the two.
            </p>
          </>
        )}
        {kind === 'Qualification' && (
          <>
            <Choice
              label="Qualification type"
              options={choices(credentials)}
              value={d.credential}
              change={(credential) =>
                patch({ credential: credential as Content['credential'], automatic: false })
              }
            />
            {text('issuer', 'Issuing organization', true)}
            {text('responsibilities', 'Operational need and eligibility rules')}
            {toggle('external', 'Requires external verification')}
            {toggle('automatic', 'Record automatically after specified learning requirements are met')}
            {toggle('retrain', 'Repeat required courses for renewal')}
            <Text
              label="Practical evaluation checklist · one step per line"
              value={d.practical.join('\n')}
              change={(v) => patch({ practical: v.split('\n') })}
            />
            <p>
              Without automatic recording, another authorized reviewer must verify competence. External
              certification always requires independent verification.
            </p>
          </>
        )}
        <details className="learn-fold">
          <summary>Renewal and reminders</summary>
          {number('renew', 'Days until renewal · 0 for no scheduled renewal')}
          <label>
            Reminder days before expiry
            <input
              defaultValue={d.reminders.join(',')}
              onChange={(e) =>
                patch({
                  reminders: e.target.value
                    .split(',')
                    .filter((x) => x.trim())
                    .map(Number),
                })
              }
            />
          </label>
        </details>
        <Checks
          label="Related materials"
          options={other.map((v) => [v.itemId, v.data.title])}
          value={d.related}
          change={(related) => patch({ related })}
        />
        <div className="time-pair">
          {date('effective', 'Effective date')}
          <Choice
            label="Publication"
            options={choices(['Draft', 'Pending review', 'Published'])}
            value={stage}
            change={status}
          />
        </div>
        <Choice label="Change type" options={choices(changes)} value={change} change={level} />
        <Text label="Revision explanation" value={reason} change={explain} />
        <details className="learn-fold">
          <summary>Preview</summary>
          <h3>{d.title}</h3>
          <p>{d.description}</p>
          <Body d={d} />
          {d.modules.map((m, i) => (
            <section key={i}>
              <b>{m.title}</b>
              <p>{m.body}</p>
              {m.questions.map((q, j) => (
                <p key={j}>{q.prompt}</p>
              ))}
            </section>
          ))}
        </details>
        {error && <p role="alert">{error}</p>}
        <button className="primary" disabled={busy || !d.title.trim()}>
          {stage === 'Published' ? 'Publish' : 'Save revision'}
        </button>
      </form>
    </section>
  )
}
