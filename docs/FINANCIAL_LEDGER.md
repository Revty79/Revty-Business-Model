# Financial ledger

Every FinanceEvent holds its UUID, command identity, business, sequence, actor, recorded instant, business day, classification, description, category, cents, source and optional proposal. Detail holds the validated fields and business zone. A memo or decision has no legs. A posted event always has distinct debit and credit accounts sharing one positive bigint amount. Enter at most 15 whole USD digits and two decimal places. All derived money uses BigInt or PostgreSQL exact arithmetic. Only chart geometry uses scaled visual numbers.

| Movement | Debit | Credit |
| --- | --- | --- |
| Opening | Corresponding cash | Opening equity |
| Receipts | Operating cash | Revenue |
| Paid cost | Expenses | Operating cash |
| Approved personal purchase | Expenses | Reimbursements due |
| Reimbursement | Reimbursements due | Operating cash |
| Funding | Operating cash | Capital, owner debt or external borrowing |
| Owner pays vendor | Expenses or growth spending | Explicitly chosen capital or owner debt |
| Repayment or conversion | Debt | Operating cash or permanent capital |
| Transfer or designation | Destination | Source |
| Reserve use | Growth or emergency spending | Unprotected growth cash |
| Asset | Equipment | Operating cash |
| Refund or reversal | Original credit | Original debit |
| Cash reconciliation | Operating cash or adjustments | Opposite side of variance |

## Invariants

The API validates the session again under the single-business transaction lock and checks business membership, linked versions, role, active reviewers, account purpose, amount, dates, categories, references and available balances. The event, file and audit commit together. A unique request UUID stops replay. A failed response warrants a refresh before trying a new command. Independent submissions with new IDs can describe the same purchase. Exact matching date, amount, pair and description are review candidates. This cannot establish human intent.

PostgreSQL checks leg completeness, positive amounts, unique occurrences, one claim posting and one reversal per source. It refuses normal updates, deletion and truncation. Service checks enforce the allowed pair for each action and reconstruct balances in business-date and sequence order, rejecting negative cash and unsupported liability payments including intermediate states after backdating. Database administrators retain privileged access. Do not enter SQL transactions by hand.

**Financial review** shows opening plus received minus spent plus net transfers and signed corrections equals closing. Positive debit balances and negative credits reconcile across all accounts. On noncash accounts read received and spent as additions and subtractions to the debit balance. View all cash together to verify internal transfers disappear. Look for mismatched balances or unsupported classifications before relying on any result. Warnings identify open items separately. Use [independent SQL](PGADMIN.md#inspect-pass-7-operational-finances).

## Correcting history

Refunds apply at most the still-eligible amount. A mistaken full posting may be reversed by the owner with a dated reason. First unwind dependent settlements or refunds. The original remains visible. Reversing a reimbursement or settlement restores the relevant obligation. For a mistaken classification open the reversal and record one linked replacement for a receipt, operating expense, asset, growth or emergency use. For other workflows repeat the correct authorization after reversal and record the cross-reference. An identified cash variance must reference a posting, name a reason and use a separate increase or decrease against Adjustments. It cannot manufacture sales or erase costs.

Record late corrections and refunds today under the provisional policy. Preserve business dates of originals. No close or locked-period mutation exists. Before closing is implemented define original-entry cutoff, immutable statements, authorized reopenings, correction timing and permanent accounting treatment. Retain all records and private evidence for at least seven years. There is no purge.

## Resource references

The owner can record a supplier credit for eligible asset or reserve spending using the original accounts. Each [physical allocation](INVENTORY_FINANCIAL_INTEGRATION.md) references the existing posting. Physical actions cannot create a journal entry. Use the original posting's **Resource references** link to review net funding and corrections.
