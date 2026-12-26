import { PDFDocument } from 'pdf-lib'
import { Temporal } from '@js-temporal/polyfill'
import type { Tx } from '../security.js'
import { persist, readBook } from './routes.js'
import { prepare } from './post.js'
import { indexBook, type Entry, type Kind, type Command } from '../../../../packages/shared/ledger.js'
import { roster } from '../fixtures.js'

// Only called by the guarded disposable seed. Exercise real posting rules.
export async function seedLedger(tx: Tx, reference: Date) {
  const { businessId, timezone } = await tx.businessSettings.findFirstOrThrow()
  const book = await readBook(tx, businessId, timezone)
  const anchor = Temporal.Instant.fromEpochMilliseconds(+reference)
    .toZonedDateTimeISO(timezone)
    .toPlainDate()
  const month = (offset: number) =>
    anchor
      .with({ day: 1 })
      .subtract({ months: 11 - offset })
      .toString()
  let day = month(-1),
    count = 0
  const account = 'Operating',
    purpose = 'Studio operations',
    contract = 'Studio contract',
    category = 'Materials'
  async function record(
    kind: Kind,
    description: string,
    fields: Command['fields'] = {},
    source?: Entry,
    who = 0,
    receipt = false,
  ) {
    const request = '87000000-0000-4000-8000-' + String(++count).padStart(12, '0')
    book.today = day
    const entries = prepare(book, roster[who].id, {
      request,
      kind,
      description,
      day,
      fields,
      ...(source ? { sourceId: source.id, version: indexBook(book.rows).status(source).version } : {}),
    })
    for (const e of entries)
      e.at = new Date(Math.min(+reference, Date.parse(day + 'T15:00:00Z') + count * 1000)).toISOString()
    let file
    if (receipt) {
      const doc = await PDFDocument.create()
      doc.setCreationDate(reference)
      doc.setModificationDate(reference)
      const page = doc.addPage([360, 200])
      page.drawText('Summit Studio | Fictional receipt', { x: 24, y: 155, size: 16 })
      page.drawText(day + '    ' + description + '    USD ' + fields.amount, { x: 24, y: 108, size: 12 })
      page.drawText('Demo only. No actual transaction.', { x: 24, y: 55, size: 11 })
      file = { format: 'pdf' as const, content: new Uint8Array(await doc.save()) }
    }
    await persist(tx, businessId, entries, timezone, file)
    book.rows.push(...entries)
    return entries.at(-1)!
  }
  await record('Opening', 'Prior operating balance', { purpose, account, amount: '10000' })
  let rent: Entry | undefined
  for (let m = 0; m < 12; m++) {
    day = month(m)
    const receipt = await record(
      'Receipt',
      m === 0 ? 'Reference month sales' : 'Studio orders ' + day.slice(0, 7),
      {
        source: contract,
        method: 'Transfer',
        category: m % 2 ? 'Service revenue' : 'Product sales',
        account,
        amount: m === 0 ? '50000' : m === 1 ? '12000' : m === 2 ? '8000' : '18000',
      },
    )
    if (m === 1)
      rent = await record('Recurring expense', 'Studio rent', {
        account,
        category: 'Rent',
        amount: '2000',
        purpose,
        due: day,
        cadence: 'Monthly',
        reminder: 'On due date',
      })
    if (rent) await record('Pay', 'Rent paid', { amount: '2000', evidence: 'Rent receipt ' + m }, rent)
    const cost = await record(
      'Expense',
      m === 0 ? 'Reference month operating costs' : 'Paper and supplies',
      {
        category,
        account,
        amount: m === 0 ? '20000' : '10000',
        purpose,
        evidence: 'Supply receipt ' + m,
      },
    )
    if (m === 3) {
      await record('Startup capital', 'Startup expansion', { purpose, amount: '15000', account })
      await record('Investment', 'Permanent owner support', { purpose, amount: '1000', account })
      const loan = await record('Owner loan', 'Bridge loan', {
        amount: '3000',
        purpose,
        account,
        terms: 'Interest-free',
        repayment: 'Principal due next year',
      })
      await record('Repay', 'First principal instalment', { account, amount: '500' }, loan)
    }
    if (m === 4) {
      await record('Transfer', 'Reserve contribution', {
        purpose,
        account,
        destination: 'Growth',
        amount: '30000',
      })
      await record('Protect', 'Continuity designation', {
        amount: '10000',
        purpose: 'Preserve for future review',
        account: 'Growth',
      })
      await record('Target', 'Illustrative protection target', { amount: '10000' })
    }
    if (m === 5) {
      await record('Emergency', 'Replace broken glass', {
        account: 'Growth',
        amount: '1100',
        purpose: 'Secure the workshop',
        evidence: 'Repair ticket',
      })
      await record('Customer refund', 'Returned order', { amount: '200' }, receipt)
      await record('Supplier refund', 'Returned paper', { amount: '100' }, cost)
    }
    if (m === 6) {
      const claim = await record(
        'Claim',
        'Partner materials',
        { funding: 'Personal', amount: '250', purpose, category, evidence: 'Receipt B' },
        undefined,
        3,
      )
      const posted = await record('Approve', 'Reviewed receipt B', {}, claim, 1)
      await record('Reimburse', 'Paid in full', { account, amount: '250' }, posted, 1)
      const q = await record(
        'Question',
        'Does this include delivery?',
        { topic: 'Incorrect amount' },
        cost,
        4,
      )
      await record('Resolve', 'Delivery was included on the receipt.', {}, q, 1)
    }
    if (m === 7) {
      const duplicate = await record('Expense', 'Duplicate paper order', {
        account,
        category,
        amount: '300',
        purpose,
        evidence: 'Duplicate copy',
      })
      await record('Reverse', 'Entered twice', {}, duplicate)
      await record(
        'Increase cash',
        'Reconcile cash drawer count',
        { amount: '1', account, purpose: 'Documented count correction' },
        cost,
      )
    }
    if (m === 9) {
      const proposal = book.proposals.find((p) => p.title === 'Replace the drying cabinet')!.id
      await record('Growth', 'Cabinet implementation', {
        amount: '5000',
        account: 'Growth',
        proposal,
        purpose: 'Approved trial',
        evidence: 'Cabinet bill',
      })
    }
    if (m === 10) {
      const plan = await record('Plan', 'Ventilation improvements', {
        amount: '6000',
        account: 'Growth',
        purposeType: 'Growth',
        responsible: roster[1].id,
        due: month(12),
        purpose,
      })
      await record('Authorize', 'Reviewed project budget', {}, plan)
      await record('Settle', 'Materials deposit', { amount: '2000', evidence: 'Deposit slip' }, plan)
    }
  }
  day = anchor.toString()
  const due = month(12)
  const plan = await record('Plan', 'Unfunded supplier order', {
    amount: '200000',
    account,
    purposeType: 'Operating',
    category,
    responsible: roster[1].id,
    due: month(10),
    purpose,
  })
  await record('Authorize', 'Supplier invoice due', {}, plan, 1)
  const claim = await record(
    'Claim',
    'Partner inks',
    { amount: '125', category, purpose, funding: 'Personal', evidence: 'Receipt C' },
    undefined,
    3,
    true,
  )
  const posted = await record('Approve', 'Confirmed business use', {}, claim, 1)
  await record('Reimburse', 'First reimbursement', { amount: '50', account }, posted, 1)
  await record(
    'Claim',
    'Unverified supplies',
    { amount: '75', category, purpose, funding: 'Personal' },
    undefined,
    4,
  )
  await record(
    'Question',
    'Check the balance against the original receipt.',
    { topic: 'Reimbursement discrepancy' },
    posted,
    3,
  )
  const invoice = await record('Invoiced', 'Open service invoice', {
    amount: '1500',
    category: 'Service revenue',
    account,
    due,
    source: contract,
  })
  await record('Receive', 'Deposit received', { amount: '500' }, invoice)
  return record
}
