# Pass 7A · Equipment and inventory

Revty 0.7.1 · 26 December 2026 · native Windows proof of concept

## 1. Reconciliation before changes

The working directory was `D:\Revty Business Model`. The repository was [Revty79/Revty-Business-Model](https://github.com/Revty79/Revty-Business-Model) on main. After fetch, HEAD, origin/main and the direct main reference were all **cf74094b4634d47c0511bfbc8abd314c41ad6efc**. The working tree and index were clean, including untracked project files. Zero ahead and zero behind. All four package versions and the built shared version were 0.7.0. Both private databases had the twelve successful migrations through 20261225070000_ledger.

Repository, migration, documentation, test and fixture inspection found Pass 7A planned only. There was no existing physical resource register, quantity history, reservation system, purchase allocation service or Pass 7A report. No remote or local changes required recovery. The [master plan](MASTER_DEVELOPMENT_PLAN.md) retains all 22 milestones.

## 2–4. Existing behavior and implementation

| Area | Reused | Added |
| --- | --- | --- |
| Access | Active membership, server role checks, transaction lock, audits and notices | Inventory, redacted team projections, scoped forms, owner administration and custody reconciliation |
| Business operations | Tasks, existing blockage actions, shifts, templates, qualifications and proposals | [Asset register](EQUIPMENT_MANAGEMENT.md), acceptance, return, restrictions, [maintenance](MAINTENANCE_MANAGEMENT.md), issues and [reservations](RESOURCE_RESERVATIONS.md) |
| Stock | Existing PostgreSQL instance and guarded native setup | [Materials, supplies and products](INVENTORY_MANAGEMENT.md), locations, exact conversions, batch labels, expiry, movements, deliveries, counts and reconciliation |
| Money | Pass 7 authorization, accounts, journal, commitments, private evidence and correction process | [Purchase allocations](INVENTORY_FINANCIAL_INTEGRATION.md), net capacity, refund review, funding coverage and links back to resources |

Inventory access is reachable from Home, navigation, partner, work, training, decision and financial details. A task blockage remains an operational record separate from performance and attendance. No equipment premium, automatic liability, payroll, reserve withdrawal, purchase execution, behavioral intervention, surveillance or new experiment was introduced.

## 5. Defects and unsuccessful attempts

- Corrected duplicate Prisma back-relations after generation failed. The migration itself was unchanged. The first disposable service fixture needed refreshed work references after creating its task.
- The first randomized fixture lacked a schedule list. The first funding test attempted protection directly from operating cash. Fixed the inputs and preserved Pass 7 account restrictions. Replaced a random test alias that occasionally matched the sensitive-number guard with a fixed fictional phrase. The guard remains enforced.
- A concurrent checkout test exposed an erroneous transfer exception. The failure left the asset checked out, affecting four subsequent cases. Restricted that exception to explicit transfer workflows. The corrected race admits one checkout.
- Corrected the net funding calculation so repaying a debt or reimbursing a partner cannot reduce the purchase price. Added a specific regression. Added movement cutoff verification when saving a reading as well as at submission and approval.
- Narrowed a local demo check to the inventory dialog. In the initial combined regression, all 86 older browser checks passed before the new register test timed out on an exact label locator and six serial journeys did not run. The browser exposed the correct combobox name. Used role and accessible name selectors and confirmed the workflow with both roles before rerunning.

## 6. Changed files

See the [file manifest](#file-manifest) below. Only source, package metadata, migration, tests and documentation belong in this change. Generated clients, secrets, databases, captures and test logs stay local.

## 7. Schema and migration

[20261226070000_resources](../apps/api/prisma/migrations/20261226070000_resources/migration.sql) is the only new migration. It adds ResourceEvent with ordered immutable facts, unique command identity, scoped indexes, original event, actor, resource and existing posting references. PostgreSQL protects against edits, deletion and truncate. A single transfer event carries both legs. The locked service enforces typed references, active access, stock and financial limits. See [database design](DATABASE_DESIGN.md) for upgrade and recovery. The [inspection guide](PGADMIN.md) includes the 14 new views and reconciliation SQL.

## 8–11. Acceptance results

| Example | Verification |
| --- | --- |
| A · asset purchase | $5,000 sales less $100 ordinary costs gives $4,900 profit. Buying a $1,200 asset leaves $3,700 operating cash and $1,200 Equipment. The positive distribution funding gap is $1,200. |
| B · split funding | Three $1,000 allocations use one $3,000 debit. Concurrent contenders for the last $1,000 produce one success. Even one additional cent is refused. The journal rows and complete statement before and after linking are identical. |
| C · transfer | 100 and 50 become 70 and 80. The combined quantity stays 150. The reversal restores both locations and a second reversal fails. |
| D · reserved stock | 100 on hand less 30 held and 10 restricted leaves 60. After using 20 from the hold, 80 on hand less 10 held and 10 restricted still leaves 60. A retry cannot repeat the movement. |
| E · reversal | One authorized reversal leaves the physical asset available, retains the original reference and gives zero purchase capacity. The review event records the change. |
| Partial refund | $1,200 less $200 gives $1,000 eligible. The original allocation remains visible until explicitly unlinked. An unresolved excess prevents reconciliation. |
| Stock count | The first reading of 94 against 100 becomes stale after a receipt of two. A recount of 96 against 102 produces one approved adjustment of −6, even under simultaneous approval. |

For an additional end-to-end check of A, the compiled app accepted three postings in a separate earlier test period. The register rejected a duplicate request. The full journal matched before and after registration and allocation, and the browser showed the $1,200 funding gap. The disposable demo was regenerated afterward.

Physical registration, holds, consumption, custody and count changes have no journal effect. The operational cash shortage still measures obligations. The separate indicative gap provisions outstanding principal, includes operating commitments and reimbursements once, excludes restricted balances and credits explicitly funded preliminary growth once. Neither indicator changes the equal-hour calculations or authorizes distribution.

## 12–15. Verification

All final commands exited 0. The combined run passed all 15 Vitest files and all 93 Chromium journeys with no skips or retries. Playwright printed a console color environment warning. The native build regenerated Prisma Client, compiled the server and built the Vite client. Type checking and the separate engine suite exited successfully. The 79 engine entries overlap the totals below. Counting excludes generated-case drivers from ordinary checks.

| Population | Pass 7 | Pass 7A |
| --- | ---: | ---: |
| Ordinary unit and integration checks | 334 | 351 |
| Deterministic drivers | 4 | 5 |
| Vitest entries | 338 | 356 |
| Browser journeys | 86 | 93 |
| Ordinary checks including browsers | 420 | 444 |
| Financial, engine and ledger cases | 55,000 | 55,000 |
| Additional inventory cases | 0 | 10,000 |

[Inventory sequences](../tests/resources.test.ts) use seed 0x7a010026. Each sequence applies the production validator through an in-memory append sink and checks independent integer expectations for transfer conservation, exact fractions, restricted and reserved quantities, single consumption, rejection of overdrafts, excess funding and retry attempts, and unchanged earlier records. These are 10,000 generated sequences, separate from the PostgreSQL [API races](../tests/inventory-api.ts).

| Seed | Cases | Retained population |
| --- | ---: | --- |
| 0x52e72026 | 10,000 | Original monthly 1.0.0 |
| 0x6c202601 | 25,000 | Configurable monthly-2.0.0 |
| 0x6c202602 | 10,000 | Annual-1.0.0 |
| 0x07261225 | 10,000 | Pass 7 journal, transfer, refund, reversal and duplicate checks |

The local Chromium walkthrough visited equipment, materials, products, holds, custody, work requirements, maintenance, movements, purchase requests, counts, issues and locations as owner and partner. Checked widths of 360, 390, 430, 768, 1024 and 1440 pixels. Inspected mobile and desktop screens including the populated overview, product and usage form. Checked private field omission and targeted axe results. These checks do not constitute universal accessibility or real-device certification.

## 16. Preservation

Before any test reset, compared sorted full-row digests and counts of every pre-existing application table in both private databases before and after the additive upgrade. **77 of 77 tables matched in each database**, covering 1,592 prior disposable rows and 30 development rows. Migration bookkeeping and the new empty table were excluded. The populated upgrade included 10 accounts and memberships, 70 financial events and one supporting file, 24 editions, historical simulations and revisions, 82 work sessions, 51 shifts, assignments, attendance, 66 chat messages, 45 tasks and their history, learning records and qualifications, proposals, votes and 190 audit events. The unchanged underlying financial rows preserve operating cash, reserve balances and commitments. Both environments now have 13 migrations. A subsequent development comparison also matched. Only revty_test was replaced for the expressly requested regression and demo runs.

All 108 inspection views were readable without write grants under both development inspection roles and the disposable test inspector. Raw resource, posting and evidence tables were inaccessible to those roles. The rebuilt demonstration contained 74 resource events and 59 journal entries. All seven documented inspection statements ran under the test inspector. Exception queries returned zero rows, the three purchase groups included the intentional press excess, and four nonzero item-location balances reconciled. The disposable check using a truncated output pipe returned an abnormal status during an earlier browser run. The complete inspection rerun with output captured to a local log exited 0.

## 17. Limits and provisional choices

- The local prototype rebuilds projections from the event stream. The business-wide transaction lock favors consistency. High-volume performance and multi-business operation are unqualified.
- Enter exact base quantities with up to six decimals. Assign a separate number per tracked batch. A compatible conversion is an explicit operator declaration. A public location alias must never contain a private address.
- Approved future material holds reduce availability immediately. Requirement shortages are per responsibility. They do not optimize competing unreserved needs or guarantee a future allocation. Recheck at issue. Recurrence carries requirements, never physical custody.
- Meter readings and condition evidence are manual. A recorded authorization cannot prove physical presence, supervision or actual equipment safety. A separate authorized reviewer is needed for counts. A sole owner must arrange an eligible second reviewer.
- A purchase reference alone does not establish cost. Approvals, receipts and accounting are distinct. Same-key retries are rejected. Independently re-entering the same external invoice under a new request requires human review.
- No automatic valuation, binding debt priority, depreciation, tax treatment, liability, incentive, external execution, individual earnings or close. See [open decisions](OPEN_QUESTIONS.md).

## 18. Windows startup

From the existing native installation, stop the old app first and preserve the private database. Use Node 24 and PowerShell. Docker is unnecessary.

```powershell
Set-Location -LiteralPath 'D:\Revty Business Model'
npm.cmd ci
npm.cmd run db:start
npm.cmd run db:migrate
npm.cmd run build
npm.cmd run local:start
```

Open [development](http://127.0.0.1:4317). For first-time setup use the [README](../README.md). Never reset development for a verification run.

## 19. Summit Studio

After building, use `npm.cmd run demo`. Type `DEMO revty_test` only when ready to replace disposable test data. Open [the demo](http://127.0.0.1:4397) and use a temporary login printed in that local terminal. Stop it with Ctrl+C. No password is recorded here.

| Walkthrough | Where to look |
| --- | --- |
| A | Purchase Requests → Studio computer, then PC-01. Follow submission, approval, order, matched delivery, allocation, accepted assignment and return. |
| B | Compare PC-01, PC-02 and PC-03 with the single Three studio computers posting. |
| C | Work Requirements → Cotton paper. The 50-sheet task had 30 available. Follow the block, arrival of 20 and explicit resolution. A separate label shortage remains. |
| D | PR-01 shows damage, maintenance task, PART-1 usage, the $65 expense link, service completion and management clearance. CT-1 remains under maintenance and DR-1 remains restricted. |
| E | PC-03 is still with a former partner. Check its history and management notification. PC-02 is assigned remotely. |
| F | Issues and Discrepancies → Review funding. PR-01 remains physically present with a $200 excess after the partial credit. |
| Other | ART-1 has an unresolved count variance, a hold and restricted stock. PK-1 is partially delivered. CAM-4 is personal and WB-2 is retired. |

## 20. Readiness

The physical register and funding comparison provide inputs for a separately authorized Pass 8 review. Establish the operating configuration, review the cash assumptions and define earning estimate visibility before implementing it. Pass 8 was not started. No deployment, home server activity or shared database changes.

## File manifest

The change covers 72 files, including this report.

- **apps/api/** `package.json`, `prisma/migrations/20261226070000_resources/migration.sql`, `prisma/schema.prisma`, `src/app.ts`, `src/inventory/actions.ts`, `src/inventory/fixtures.ts`, `src/inventory/routes.ts`, `src/inventory/store.ts`, `src/ledger/fixtures.ts`, `src/ledger/post.ts`, `src/ledger/routes.ts`, `src/schedule/management.ts`, `src/seed.ts`, `src/time/core.ts`, `src/time/routes.ts`
- **apps/web/** `package.json`, `src/Dashboard.tsx`, `src/ideas/Detail.tsx`, `src/inventory/Form.tsx`, `src/inventory/Inventory.tsx`, `src/inventory/inventory.css`, `src/ledger/Editor.tsx`, `src/ledger/Financials.tsx`, `src/ledger/Summary.tsx`, `src/main.tsx`, `src/partners/Profile.tsx`, `src/schedule/base.tsx`, `src/tasks/Detail.tsx`, `src/training/Learning.tsx`
- **packages/shared/** `index.ts`, `ledger-fields.ts`, `ledger.ts`, `package.json`, `resources.ts`, `statement.ts`
- **tests/** `api.test.ts`, `inventory-api.ts`, `ledger-api.ts`, `ledger.test.ts`, `resources.test.ts`, `upgrade.test.ts`, `workspace.spec.ts`
- **infrastructure/** `inventory-inspection.ts`, `manage.ts`
- **docs/** `BASELINE_MODEL_REVIEW.md`, `BUSINESS_MODEL_SPECIFICATION.md`, `CASH_AND_RESERVES.md`, `CHANGELOG.md`, `DATABASE_DESIGN.md`, `DECISION_LOG.md`, `EQUIPMENT_MANAGEMENT.md`, `FINANCIAL_APPROVALS.md`, `FINANCIAL_LEDGER.md`, `FINANCIAL_TRANSPARENCY.md`, `INVENTORY_FINANCIAL_INTEGRATION.md`, `INVENTORY_MANAGEMENT.md`, `MAINTENANCE_MANAGEMENT.md`, `MASTER_DEVELOPMENT_PLAN.md`, `OPEN_QUESTIONS.md`, `OPERATIONAL_FINANCES.md`, `PASS_7A_REPORT.md`, `PGADMIN.md`, `QUALIFICATIONS.md`, `RESOURCE_RESERVATIONS.md`, `REVENUE_AND_EXPENSES.md`, `SCHEDULING.md`, `SECURITY.md`, `TASK_MANAGEMENT.md`, `TESTING.md`
- **Repository root** `README.md`, `package-lock.json`, `package.json`
