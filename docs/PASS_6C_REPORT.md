# Pass 6C · 0.6.3 · 24 December 2026

## What changed

Owners can test monthly allocation, proposed future changes and complete hypothetical calendar years. Partners can inspect expressly published versions. Comparison columns share a reference and show monetary and percentage differences. No configuration activates an operating rule. No live transactions, bank connection, guarantees, payroll or close were added.

Development proceeded through versioning and allocation, historical storage and authority, annual participation and reserves, comparisons and examples, then regression and inspection. All 22 milestones and the earlier remote planning additions remain in the [master plan](MASTER_DEVELOPMENT_PLAN.md), [decision log](DECISION_LOG.md) and [changelog](CHANGELOG.md).

## Calculations and history

| Version | Behavior |
| --- | --- |
| 1.0.0 | Original fixed reference. Its arithmetic and fixtures are unchanged. Open saved results directly or deliberately copy them into the revised engine. |
| monthly-2.0.0 | Subtract expenses. Split only positive profit. Owner and reserve inputs are nonnegative integer basis points totaling at most 5,000. Labor is the exact remainder. A period stores its inline configuration and any named edition ID. |
| annual-1.0.0 | Accumulate twelve revised monthly results. Divide eligible surplus once by combined annual working minutes. All accepted minutes count equally, including zero-pay months, learning and time before departure. |

The API enforces business and role boundaries, recomputes results and rejects altered worker shares, invalid rates, mismatched models, stale revisions and retroactive proposed effective months. Published versions omit private notes. Separate model and year histories preserve versions, timestamps and authors. See [configuration](FINANCIAL_MODEL_CONFIGURATION.md).

Whole cents come first. Largest fractional remainders receive residual cents with stable ID ties. For revised allocations only, the last nonlabor residual yields to workers if needed to reach half rounded up. The $0.01 case at 25/25/50 sends the cent to the pool. Split actual labor and surplus by minutes. Keep funds pending separately if nobody worked. Target rates search the exact cent outcomes under the chosen allocation.

Unpaid commitments stay due. Fund spending from free reserves. Preserve opening protection unless explicitly released, retain only the gap to the desired total up to available funds, then distribute the remainder. Compare fixed, percentage, monthly average, months of coverage, projected and no-additional-retention assumptions. The historical average includes zero months. Keep losses and unmet funding visible. Report effective shares against positive monthly profits only when net profit is positive. Trace opening funds separately. See [annual methods](ANNUAL_FINANCIAL_ENGINE.md), [protection](RESERVE_RETENTION_SIMULATOR.md) and [source and use checks](FINANCIAL_RECONCILIATION_RULES.md).

## Adopted example · verified

Twelve months of $75,000 sales and $25,000 costs produce $900,000 revenue, $300,000 expenses and **$600,000 profit**. At 10/20/70, ownership gets $60,000 and monthly workers get $420,000. The $120,000 reserve contribution funds $30,000 June spending. Of the remaining $90,000, protect $30,000 and distribute $60,000. No second ownership deduction. No funding gap. Closing protection is $30,000.

| Participant | Hours | Monthly labor total | Ownership | Annual surplus | Combined |
| --- | ---: | ---: | ---: | ---: | ---: |
| Owner | 1,200 | $63,000 | $60,000 | $9,000 | $132,000 |
| Partner A | 2,000 | $105,000 | $0 | $15,000 | $120,000 |
| Partner B | 1,800 | $94,500 | $0 | $13,500 | $108,000 |
| Partner C | 1,600 | $84,000 | $0 | $12,000 | $96,000 |
| Partner D | 1,400 | $73,500 | $0 | $10,500 | $84,000 |
| Total | 8,000 | $420,000 | $60,000 | $60,000 | $540,000 |

Labor rises from $52.50 to $60.00 per hour before and after surplus, excluding ownership. Effective uses are 10% ownership, 80% labor, 5% growth spending and 5% held.

## Verification

The original 340 test entries remain. On the Pass 6B counting convention the total is 392 entries. Excluding the three randomized drivers leaves **389 ordinary cases**. This separates the individual generated inputs from the test runner counts.

| Check | Result |
| --- | --- |
| Type checking and production build | Both exited zero on native Windows. Generated Prisma client and compiled API and web assets. |
| Full suite | `npm.cmd test` exited zero with 313 Vitest entries across 13 files and all 79 Chromium journeys. Prisma validation and formatting checks also passed. |
| Browser coverage | Chromium at 360, 390, 430, 768, 1024 and 1440 pixels. Verified models, annual amounts, monthly navigation, spending, protection, individual breakdown and comparison. Checked overflow at each width, light and dark screenshots and targeted axe checks including partner access. |
| Earlier failures and corrections | An import correctly refused a reused ID with a different person. The test now checks that rejection and a compatible import into a blank year. The next run reached the last axe check, which required an explicit browser context. Both runs stopped at 78 of 79 journeys with exit 1. Corrected the test setup and reran. |
| Privacy and concurrency | Confirmed a single successful revision from concurrent proposals. Fixed owner preview filtering to show only the same published fields partners receive. Verified old monthly copies, immutable annual history and access checks. |
| PostgreSQL driver | The Pass 6B warning came from concurrent relation queries on one Prisma transaction connection. Queued reads and writes per transaction. No dependency upgrade. No matching driver warning appeared in the final traced run. The browser runner still reports a console color preference conflict. |
| Dependency audit | `npm.cmd audit --audit-level=moderate` reported zero vulnerabilities at verification time. |
| Local launch | Verified the v0.6.3 sign-in page with Chromium on port 4317 and no page exceptions. Anonymous annual and model calls returned 401 and no-store. No development credentials used. |

### Demonstration

Launched the guarded test demo on port 4397. Owner and partner sign-ins worked. Confirmed the prior clock and ideas data, six saved model examples and 18 saved years. Opened the adopted fixture, saved a separate version with a $20,000 target and verified $70,000 surplus and the unchanged original. Duplicated an original monthly revision into the new engine. The first automated demo check missed the counter in the Saved button label. The corrected check passed. The working partner saw the published reference, passed the accessibility scan and received 403 for the annual library. The active demo lock refused a competing migration.

### Mathematical checks

| Population | xorshift32 seed | Cases |
| --- | --- | ---: |
| Historical monthly | `0x52e72026` | 10,000 |
| Configurable monthly | `0x6c202601` | 25,000 |
| Annual | `0x6c202602` | 10,000 |

All **45,000** cases passed. No mathematical counterexample surfaced. Checks cover signed results, nonnegative distributions, worker floors, whole-cent reconciliation, target revenue, stable identity and order, authority neutrality, unchanged historical calculations, reserve conservation, protected funds, time aggregation, eligible limits and one ownership deduction. Training status cannot weight the calculation. It is absent from the financial input contract. The 79-case standalone engine command also exited zero and overlaps the full suite.

A separate local check enumerated 1,326 whole-percentage allocation pairs, 132,600 cent splits from $0.01 to $1 and the first profit reaching each worker target of 1–50 cents. All 66,300 target minima matched the engine.

### Database and preservation

[Migration 11](../apps/api/prisma/migrations/20261224080000_financial_models/migration.sql) creates two tables, Experiment and Edition, plus validation and immutability triggers. There is no historical rewrite. The local manager installs ten additional inspection views for 77 total.

On the isolated populated Pass 6B test database, sorted full-row comparisons before and after migration matched across all 73 original tables, the membership history and monthly participation. Local configuration matched. The population included ten accounts and memberships, eight historical simulations and eight revisions, 82 sessions of work, 51 shifts, 48 assignments, 12 attendance links, 66 messages, 47 tasks, 40 learning items, 12 learning records, 13 ideas and proposals, 54 decision events, six ballots, 24 selections and 129 audit events. The isolated schema test also exercised the upgrade.

The same comparison passed on the existing development database, including its account, membership, sign-in session and ten audit records. Development had no saved months. No development reset or seed. Neither production nor the home server was contacted.

A clean test-only reset applied all 11 migrations. A repeat seed and a cancelled demo replacement left all 75 current test tables identical. Across test reset, seed, repeat and cancellation, all 75 development tables matched. The new 24 fixture histories have one revision each.

Queried all ten new views with the test inspector, development inspector and development editor. The views were read-only and the two underlying tables were inaccessible to each account. The seeded test views contained six models, 224 monthly allocations, 18 years, 90 participant statements and 216 reserve periods. Independent SQL found no monthly allocation, reserve, annual flow or individual-total mismatches. The adopted example returned 8,000 hours, 6,000,000 surplus cents and 6,000,000 ownership cents. Verified directly through PostgreSQL. The pgAdmin GUI was not exercised.

## Windows startup and evaluation

For the upgraded workspace run the following in PowerShell. Use the existing owner account at [local Revty](http://127.0.0.1:4317). A fresh checkout or earlier installation needs the [setup or upgrade steps](../README.md) first.

```powershell
Set-Location -LiteralPath 'D:\Revty Business Model'
npm.cmd run local:start
```

To inspect Summit Studio, use `npm.cmd run demo` in a second terminal. Confirmation `DEMO revty_test` replaces disposable test data. Use the credentials printed locally at [the demo](http://127.0.0.1:4397). Stop the demo with Ctrl+C before running automated database tests.

1. Open a saved original month and deliberately duplicate it into the revised model. Check the original again.
2. Compare 10/20/70, 25/25/50 and 5/15/80. Enter a 51% combined share and confirm save is unavailable.
3. Open **Annual → Annual example → Adopted example**. Review June, protection and all five statements.
4. Duplicate the year. Lower protection to $20,000 and check surplus rises to $70,000. Compare with the original and a shortfall case.
5. Try zero annual time, midyear changes, departures and losses. Inspect pending funds and gaps. Save, revise, reopen history and try archival.
6. Compare owner and partner access using the demo's published reference. Inspect the [local financial views](PGADMIN.md).

## Limits and readiness

This is a local USD simulation with at most 200 fictional participants per year. Import copies monthly totals and minutes. Conflicting participant identities require review. Scenarios cannot detect whether a person entered the same purchase in two unrelated fields. Libraries load complete histories. Reassess scale before large research workloads. Browser automation used Chromium emulation. Physical devices, other browsers, formal accessibility certification and owner acceptance are outside these results.

Review [open decisions](OPEN_QUESTIONS.md) before operational use. Calendar years, hundredth-point precision, odd-cent priority, historical minute aggregation, former-partner inclusion, pending zero-time funds, release timing, funding order and source attribution are provisional. The permanent retention formula, loss handling, correction process, notice period and activation authority remain open. No live financial use is approved. The simulation and preservation checks support moving to Pass 7 planning when authorized. Pass 7 has not started.

## Changed files · 59

| Directory | Files |
| --- | --- |
| Root | `AGENTS.md`, `README.md`, `package-lock.json`, `package.json` |
| apps/api | `package.json` |
| apps/api/prisma/migrations/20261224080000_financial_models | `migration.sql` |
| apps/api/prisma | `schema.prisma` |
| apps/api/src | `app.ts`, `config.ts`, `experiments.ts`, `seed.ts`, `simulations.ts` |
| apps/web | `package.json` |
| apps/web/src | `Dashboard.tsx`, `Manage.tsx`, `main.tsx` |
| apps/web/src/simulator | `AnnualReport.tsx`, `AnnualWorkspace.tsx`, `FinancialControls.tsx`, `Models.tsx`, `Periods.tsx`, `Results.tsx`, `Simulator.tsx`, `financial.css`, `model.ts` |
| docs | `ANNUAL_FINANCIAL_ENGINE.md`, `ANNUAL_SURPLUS_DISTRIBUTION.md`, `ARCHITECTURE.md`, `BASELINE_MODEL_REVIEW.md`, `BUSINESS_MODEL_SPECIFICATION.md`, `CHANGELOG.md`, `DATABASE_DESIGN.md`, `DECISION_LOG.md`, `FINANCIAL_ENGINE.md`, `FINANCIAL_MODEL_CONFIGURATION.md`, `FINANCIAL_MODEL_REVISION.md`, `FINANCIAL_RECONCILIATION_RULES.md`, `FOUNDATIONAL_BUSINESS_PRINCIPLES.md`, `MASTER_DEVELOPMENT_PLAN.md`, `OPEN_QUESTIONS.md`, `PASS_6C_REPORT.md`, `PGADMIN.md`, `RESERVE_RETENTION_SIMULATOR.md`, `SECURITY.md`, `SIMULATOR_GUIDE.md`, `TESTING.md` |
| infrastructure | `manage.ts` |
| packages/shared | `allocation.ts`, `annual.ts`, `finance.ts`, `financial-examples.ts`, `index.ts`, `package.json` |
| tests | `allocation-random.test.ts`, `annual.test.ts`, `api.test.ts`, `financial-api.ts`, `upgrade.test.ts`, `workspace.spec.ts` |
