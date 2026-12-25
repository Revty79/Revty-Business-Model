# Pass 7 · Revty 0.7.0 · 25 December 2026

## Delivery

The [Financials workspace](OPERATIONAL_FINANCES.md) records operating activity and preserves its history independently from the Simulator. The rollout adds account and category settings, revenue and costs, cash flow, funding, approval and reimbursement, commitment tracking, reserves, corrections, evidence, review and proposal comparisons. The [22 milestones](MASTER_DEVELOPMENT_PLAN.md) remain in the plan. This is a native Windows proof of concept. No deployment, real payment, bank integration, individual earnings, close, inventory or behavioral intervention was introduced.

## Accounting and financial choices

[Migration 12](../apps/api/prisma/migrations/20261225070000_ledger/migration.sql) adds FinanceEvent and FinanceFile. [One immutable journal record](FINANCIAL_LEDGER.md) carries equal debit and credit legs using a single positive integer cent amount. Decisions, source links, reversals and approvals use the same ordered history. Application authorization, business date, linked state, balance checks, unique command and transaction lock protect each operation. File and audit writes commit with their event.

- [Ordinary recognition](REVENUE_AND_EXPENSES.md) uses receipt and payment dates. Expected, invoiced and recurring activity requires explicit confirmation. Refunds reduce the appropriate amount. Late corrections post today against the original.
- [Expense claims](FINANCIAL_APPROVALS.md) recognize on approval. A personal cost creates a payable. Subsequent partial or final reimbursement settles only that debt. No labor time is created.
- [Cash and reserves](CASH_AND_RESERVES.md) use separate operating, growth and restricted balances. Internal transfers cancel. Only unpaid authorized commitments reduce availability. A shortfall stays visible without any fictitious payment. Protection requires explicit owner action and remains separate from available growth.
- [Owner support](OWNER_CONTRIBUTIONS.md) distinguishes equity, principal, repayable or permanent purchases and reimbursable claims. Neither capital nor borrowed cash enters sales.
- The existing monthly-2.0.0 allocator applies the current illustrative reference at the end of a selected range, initially 10/20/70. The combined owner and growth limit is 50%. The remaining collective pool receives at least half after rounding. No private model activates and no preview posts. Earlier 1.0.0, monthly-2.0.0 and annual-1.0.0 code and histories remain intact.
- [Privacy](FINANCIAL_TRANSPARENCY.md) separates team entries and aggregate warnings from private originals, unapproved claims, notes, financial concerns and customer references. Active management authority is checked inside the write. Only an owner with a documented absence of independent management may exceptionally approve the owner's own purchase. Independent dispute resolution has no override.

## Reconciliation examples

| Case | Verified result |
| --- | --- |
| A | $10,000 opening + $50,000 received − $20,000 paid = $40,000 cash. Profit $30,000. Preview $3,000 / $6,000 / $21,000. |
| B | $15,000 capital, $10,000 sales and $8,000 expenses leave $2,000 profit. |
| C | Moving $5,000 to growth reduces operating cash equally. Profit and consolidated cash are unchanged. |
| D | $250 approved, then $50 and $200 returned. Exactly $250 in expense. Reversing the first payment reopens $50. |
| E | $6,000 authorized less $2,000 settled leaves $4,000. Only $2,000 charged. |
| F | $50,000 total less $20,000 protected and $10,000 committed leaves $20,000 free growth. |
| G | $100,000 less $40,000 yields a $15,000 / $15,000 / $30,000 preview at 25/25/50. No participant calculations. |

The additional liquidity checks distinguish a $4,000 loss with $16,000 cash left from a $12,000 unpaid bill against $9,000 cash and a $3,000 requirement.

## Verification

Native Windows, Node 24.18.0, npm 12.2.1 and private PostgreSQL. The final type check, Prisma validation, production build, standalone engine run and complete npm.cmd test returned exit code 0. The workspace lockfile installed successfully with npm.cmd ci in an isolated manifest copy. The dependency audit reported zero vulnerabilities at check time. Anonymous requests to the compiled local ledger and file endpoint returned 401 with no-store.

| Population | Earlier coverage retained | Final total |
| --- | ---: | ---: |
| Ordinary unit and integration entries | 310 | 334 |
| Chromium journeys | 79 | 86 |
| Randomized drivers | 3 | 4 |
| Generated financial cases | 45,000 | 55,000 |

The final 338 Vitest entries across 14 files include the four drivers. The separate 79-entry engine run overlaps these totals. No failed, skipped or retried browser journeys in the final run. Browser coverage exercised 360, 390, 430, 768, 1024 and 1440 px, including receipt entry and reconciliation. A second session reviewed and settled a partner claim. Targeted axe checks ran on the financial overview at 390 and 1440. Inspected mobile and desktop renders, including the populated demo. The runner reported a console color environment warning.

| xorshift32 seed | Cases | Checks |
| --- | ---: | --- |
| 0x52e72026 | 10,000 | Original monthly controls |
| 0x6c202601 | 25,000 | Revised monthly allocations |
| 0x6c202602 | 10,000 | Annual time and reserve identities |
| 0x07261225 | 10,000 | Seven postings per sequence, paired legs, conservation, transfer neutrality, refund, two linked reversals, history and rejected duplicate |

No randomized counterexample surfaced. Deterministic examples exposed two issues in an earlier API suite run, which exited 1 with 331 passing and two failing. Reversing a reimbursement correctly restored debt but the review projection also counted the reversing entry as another liability. It now counts only originating claim postings. Recurring revenue now accepts the payment method. Type checks also caught an unused import and a demo attachment type mismatch during development. Both were corrected. A first successful suite with 333 Vitest entries and 86 browser journeys was followed by additional cases and another full run. The demo review led to separate team pending counts, restricted request details, historical concern counts and shorter mobile forms. See [testing](TESTING.md).

## Upgrade, inspection and demo checks

Compared sorted full-row digests for all 75 existing application tables before and after migrating the isolated populated Pass 6C test database, excluding Prisma's own migration ledger. No differences. That database held ten accounts and memberships, eight simulated months with eight revisions, 24 model and year editions, 82 work sessions, 51 shifts, 48 assignments, 12 attendance links, 66 messages, 45 tasks, 78 task events, 40 learning items, 12 learning records, 12 ideas and proposals, 51 idea events, six ballots, 24 selections and 121 audit events. All existing tables, including qualification and suggestion history, participated. The separate rollback-only upgrade test and clean test rebuild also passed.

After the private development upgrade and again after demo/testing, all 75 original development tables matched, including the existing account, membership, session and 13 audit events. No development reset, fixture load or login. Test automation used the disposable database only. No production or home server access.

Queried all 94 views under both development inspection roles and the test inspector. They had no direct access to either new table and no modification privileges on the views. The [published SQL](PGADMIN.md#inspect-pass-7-operational-finances) returned no mismatched legs, account differences or protection errors. Transfers and reimbursement differences netted to zero. Verified through PostgreSQL, without exercising the pgAdmin GUI.

The guarded Summit Studio demo ran with the built app. Owner and partner sessions opened each financial section at all six widths without horizontal overflow or page errors. The two authorized accounts downloaded the fictional private receipt. API tests independently denied an unrelated partner access and revoked an earlier shared copy. The first reporting month matched A and had no open review warning. The second broke even. The third lost $4,000. The final month had $6,375 profit alongside a serious funding shortage. The twelve-month fixture contained 55 postings, $78,601 operating, $11,900 unprotected growth, $10,000 protection, $204,000 commitments and $75 reimbursement due. One concern remained open. The demo cancellation guard separately refused an incorrect confirmation with exit 1 as intended.

## Windows startup and recommended evaluation

For an earlier installation follow the [upgrade steps](../README.md). For this upgraded workspace run the following and open [Revty](http://127.0.0.1:4317).

```powershell
Set-Location -LiteralPath 'D:\Revty Business Model'
npm.cmd run local:start
```

1. In a second PowerShell terminal run `npm.cmd run demo`. Confirm `DEMO revty_test` only to replace disposable test records. Use the locally printed credentials at [Summit Studio](http://127.0.0.1:4397). Stop the demo before automated database testing.
2. Open **Financials**. The reference month is eleven months before the current month, January 2026 on this run. Select the entire month using Custom range. Trace sales, costs, cash and the preliminary split.
3. Move forward two months to see a loss covered by cash. Return to the current month to inspect the unfunded supplier order. Compare cash with the result and open Financial review.
4. Verify the remaining ventilation commitment, the partial partner reimbursement, the restricted receipt, owner loan and protected balance. Read the cabinet proposal comparison and reported outcome.
5. In a partner session submit an expense. In a manager session review, approve and record two payments. Confirm the cost appears once. Raise a concern and try independent review. Check the original remains intact.
6. As owner, enter an illustrative 25/25 reference and compare the preview. Confirm the cash register is unchanged. Compare the inspection totals. Review [open decisions](OPEN_QUESTIONS.md).

## Limits and readiness

The ledger is suitable for local owner evaluation. It loads the full authorized history, supports USD only and relies on manual classification, attribution, redaction and off-platform proof. Payment reminders are row indicators. Task, shift and project references are descriptive. Unused supplier credit, complex tax or asset policy, automated reconciliation to bank statements, forensic file validation, scheduled backups, backup restoration, physical devices, other browsers and formal security or accessibility certification were not tested or implemented here. Sensitive information entered into shared prose cannot reliably be detected. Real financial use remains unapproved.

Review expense timing, owner conflict escalation, retention, funding priority, correction cutoffs, configuration activation, scope of evidence and protection eligibility before operational reliance. The separate asset posting and stable transaction IDs can support a later inventory link without a duplicate expense. **Pass 7A has not started** and needs separate authorization. Owner evaluation is still outstanding.

## Changed files · 53

| Directory | Files |
| --- | --- |
| Root | `.env.example`, `README.md`, `package-lock.json`, `package.json` |
| apps/api | `package.json` |
| apps/api/prisma/migrations/20261225070000_ledger | `migration.sql` |
| apps/api/prisma | `schema.prisma` |
| apps/api/src | `app.ts`, `seed.ts` |
| apps/api/src/ledger | `files.ts`, `fixtures.ts`, `pdf.ts`, `post.ts`, `routes.ts` |
| apps/web | `package.json` |
| apps/web/src | `Dashboard.tsx`, `main.tsx` |
| apps/web/src/ledger | `Editor.tsx`, `Financials.tsx`, `Summary.tsx`, `ledger.css` |
| docs | `ARCHITECTURE.md`, `BASELINE_MODEL_REVIEW.md`, `BUSINESS_MODEL_SPECIFICATION.md`, `CASH_AND_RESERVES.md`, `CHANGELOG.md`, `DATABASE_DESIGN.md`, `DECISION_LOG.md`, `FINANCIAL_APPROVALS.md`, `FINANCIAL_LEDGER.md`, `FINANCIAL_TRANSPARENCY.md`, `FOUNDATIONAL_BUSINESS_PRINCIPLES.md`, `MASTER_DEVELOPMENT_PLAN.md`, `OPEN_QUESTIONS.md`, `OPERATIONAL_FINANCES.md`, `OWNER_CONTRIBUTIONS.md`, `PASS_7_REPORT.md`, `PGADMIN.md`, `REVENUE_AND_EXPENSES.md`, `SECURITY.md`, `TESTING.md` |
| infrastructure | `ledger-inspection.ts`, `manage.ts` |
| packages/shared | `index.ts`, `ledger-fields.ts`, `ledger.ts`, `package.json`, `statement.ts` |
| tests | `api.test.ts`, `ledger-api.ts`, `ledger.test.ts`, `upgrade.test.ts`, `workspace.spec.ts` |
