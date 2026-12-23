# Revty Business Model 0.2.0 · Pass 2 completion report

**22 December 2026 · Windows local evaluation · Calculation engine 1.0.0**

Pass 2 is implemented and verified on the native local PostgreSQL installation. The app and private database were stopped after verification. The development business and owner were preserved. Pass 3 has not started.

## 1. What the owner can try

Open **Simulator** to build a hypothetical month, enter sales, costs and time, and see profit, margin, allocations, reserve balances and individual labor and ownership amounts. Four labeled charts and an expandable calculation walkthrough explain the numbers. The optional target estimates required revenue without changing the allocation.

Load eight fictional examples, including two otherwise identical participation cases. Save and reopen a scenario, change its name, read a prior revision, make an independent copy, archive or restore it, or compare two saved scenarios. The application limits simulator access to the owner. Fictional people never create accounts. No money moves.

## 2. Changed files

| Area | Files relative to the workspace |
| --- | --- |
| Version, commands and dependencies | `package.json`, `package-lock.json`, `apps/api/package.json`, `apps/web/package.json`, `packages/shared/package.json`, `packages/shared/index.ts` |
| Financial engine and examples | `packages/shared/rules.ts`, `finance.ts` and `examples.ts` in the same directory |
| PostgreSQL and API | `apps/api/prisma/schema.prisma`, `apps/api/prisma/migrations/20261222010000_simulations/migration.sql`, `apps/api/src/app.ts`, `apps/api/src/simulations.ts`, `apps/api/src/fixtures.ts`, `infrastructure/manage.ts` |
| Web application | `apps/web/src/main.tsx`, `Dashboard.tsx`, `style.css`, plus `simulator/Simulator.tsx`, `Editor.tsx`, `Results.tsx`, `Library.tsx`, `model.ts` and `simulator.css` under that source folder |
| Tests | `tests/finance.test.ts`, `tests/randomized.test.ts`, `tests/api.test.ts`, `tests/workspace.spec.ts` |
| Documentation | `README.md` and the following files in `docs/` — `MASTER_DEVELOPMENT_PLAN.md`, `BUSINESS_MODEL_SPECIFICATION.md`, `ARCHITECTURE.md`, `DATABASE_DESIGN.md`, `SECURITY.md`, `TESTING.md`, `PGADMIN.md`, `DECISION_LOG.md`, `OPEN_QUESTIONS.md`, `CHANGELOG.md`, `FINANCIAL_ENGINE.md`, `SIMULATOR_GUIDE.md`, `PASS_2_REPORT.md` |

## 3. Migration and local data

The [additive migration](../apps/api/prisma/migrations/20261222010000_simulations/migration.sql) creates Simulation and SimulationRevision, foreign keys, revision checks, lookup indexes and a trigger blocking snapshot updates, deletion and truncation. Each revision preserves its author, time, validated inputs, line items, fictional participants, notes, results and engine version. Header updates require the expected revision. The server calculates and audits in one transaction. Four inspection views expand entries per revision. See [database design](DATABASE_DESIGN.md).

- Both migrations applied from an empty test schema. Only the simulation migration was pending on development. It applied successfully using the verified local development profile.
- Compared every row of all eight original development tables before and after migration in memory. All were identical, including account and session data. Both new development tables were empty. The private environment file was byte-identical. No development seed, reset, password change, owner setup or pgAdmin reconfiguration occurred.
- Repeating a test seed left all test rows unchanged. Two fresh test resets and seeds reproduced identical simulations and revisions including IDs, timestamps and calculated results. Comparing all ten development tables before and after those test operations found no changes.
- Left `revty_test` with eight scenarios, eight revisions, 30 simulated participants, eight revenue lines, seven expenses and 30 individual distributions, alongside the Pass 1 fictional roster.
- No production database initialization, Docker requirement, home server access, deployment or public hosting.

## 4. Financial design and example checks

[Engine 1.0.0](FINANCIAL_ENGINE.md) uses BigInt cents and whole minutes. Largest remainder distributes exact cents across the locked 10% ownership, 20% reserve and 70% worker shares, then across worker minutes. Stable IDs break ties. Ownership is separate from labor. Every calculation verifies all three reconciliation identities. Losses remain visible. No automatic contributions, reserve withdrawals, guaranteed rates or maximum pay apply.

| Example tested | Verified result |
| --- | --- |
| Standard profitable | $30,000 profit, $3,000 ownership, $6,000 reserve, $21,000 worker pool. 500 hours at $42. Owner labor $6,720, combined $9,720. Manager and Partner A $5,040 each. Partner B $4,200. |
| Break-even | $20,000 revenue covers $20,000 expenses. All allocations zero. |
| Loss | $5,000 shortfall. Zero allocations, no loss assigned to people, no reserve draw. |
| Sole worker | Owner $2,000 without labor, reserve $4,000, Partner A $14,000. |
| Extraordinary | $100,000 ownership, $200,000 reserve and $700,000 worker pool. Each earns $175,000 for work. Owner combined $275,000. |
| Zero hours | $1,000 ownership, $2,000 reserve and $7,000 undistributed. Hourly rate undefined. |
| Participation A and B | Doubling time from 500 to 1,000 hours reduced the hourly average from $42 to $21. Individual dollar totals were unchanged. |

## 5. Executed verification

Windows, Node 24.18.0, npm 12.2.1, native local PostgreSQL, compiled Fastify and Vite application, Chromium. All final commands below exited 0.

| Check | Result |
| --- | --- |
| `npm.cmd run typecheck` | Passed |
| `npm.cmd run build` | Prisma generation, API compilation and optimized web build passed |
| `npm.cmd test` | 39 ordinary engine tests, 28 API/database tests and 16 browser journeys passed. **83 ordinary tests** in total. Vitest reported 68 including one randomized harness. Playwright reported 16. |
| `npm.cmd run test:engine` | Reran with PostgreSQL stopped. 39 ordinary tests and the randomized harness passed. Excluded this repeat from totals. |
| Layout and accessibility | Simulator widths 360, 390, 430, 768, 1024 and 1440 passed the horizontal overflow checks. Selected axe checks passed in Chromium. Reviewed desktop and mobile screenshots, including the compact editing summary and dark results. |

Earlier checks found a draft/validated-input type mismatch, a browser assertion that could not locate a restored note by exact label and a mobile test that targeted the shortcut behind the open menu. Corrected the type and selectors. The original note was present. The final full run passed without retries.

## 6. Randomized verification

**10,000 of 10,000 distinct case indices passed**, separately from ordinary tests. The [randomized test](../tests/randomized.test.ts) uses xorshift32 seed `0x52e72026`. It checks nonnegative compensation, allocation limits, three reconciliations, weighted quotas, zero minutes, equal time within one cent, role neutrality, repeatability and reversed participant order. Repeating the same deterministic suite does not increase the case count.

## 7. Pass 1 regression

All 21 original Vitest and eight original Playwright cases passed within the totals above. They exercise setup, sessions, password changes, invitation and role rules, inactivity, settings, navigation, profile changes, audit immutability, safety guards, fixture repeatability and test isolation. The seven added database cases and eight added browser journeys extend coverage to the simulator. The historical [Pass 1 report](PASS_1_REPORT.md) records separate operator checks. No destructive development verification was repeated on this installation.

## 8. Limits of this release

- One hypothetical USD month at a time, regardless of the business currency preference. Opening cash is context only. Each input list is limited to 200 entries. No operational bookkeeping, timekeeping, scheduling, real distributions or payroll.
- Drafts live in the current screen. Save before navigating away. Comparison uses latest saved revisions. Use **Save as new** on an old revision to compare it separately.
- Tested Chromium viewport emulation and selected automated accessibility checks. Physical devices, other browser engines and exhaustive assistive technology testing remain unverified. The optional pgAdmin GUI and Docker stack were not run during Pass 2. The inspection roles and SQL were tested directly.

## 9. Business decisions still open

The zero-time rule is provisional. Ownership and reserve retain their normal shares, while the worker pool stays separate without rollover. The owner must review its eventual disposition. Future questions include currencies, cash flow, accepted time across month boundaries, recognition of refunds or prior losses, reserve authority, locked corrections and inactive partner access. See [open questions](OPEN_QUESTIONS.md).

## 10. Windows startup and tests

This checkout is already migrated and built. From PowerShell run

```powershell
Set-Location -LiteralPath 'D:\Revty Business Model'
npm.cmd run db:start
npm.cmd start
```

Open [local Revty](http://127.0.0.1:4317), sign in with the existing owner and select **Simulator → Load example → Standard profitable month → Results**. On a phone, **More** also contains **Simulator**. See [the owner guide](SIMULATOR_GUIDE.md). Stop the application with Ctrl+C and the private database with `npm.cmd run db:stop`.

For automated checks with the private cluster running, use a second PowerShell window in the same directory. The full suite clears and rebuilds **revty_test** twice. Restore the disposable demonstration data afterward if wanted. Keep printed test credentials private.

```powershell
npm.cmd run typecheck
npm.cmd run build
npm.cmd run test:engine
npm.cmd test
npm.cmd run test:db:reset
npm.cmd run test:db:seed
```

The last two commands restore fictional test data only. [Testing](TESTING.md) covers the separate suites. No development reset or seed is needed.

## 11. Inspect in pgAdmin

With the private cluster running, open the installed pgAdmin 4 and select the existing **READ ONLY** connection for `revty_development` or `revty_test`. Check the database name. Under **Schemas → public → Tables** open **Simulation** and **SimulationRevision**. Under **Schemas → inspection → Views** open **SimulatedParticipants**, **SimulatedRevenue**, **SimulatedExpenses** and **SimulatedDistributions**. Match scenario ID and revision number. Choose **View/Edit Data → All Rows**. Development starts with no saved scenarios. Save one in the app to see it there.

Verified SELECT and absence of simulation editing privileges for the inspector on both databases and the editor on development. The [guide query](PGADMIN.md#find-a-simulator-month) returned all 30 fictional distributions on test, including the standard owner’s $9,720 total. Raw users and sessions remained restricted and audit writes remained unavailable to these roles.

## 12. Local screenshots

These files contain fictional test data. They stay outside Git under `.local/screenshots` and regenerate with the browser suite.

- [Desktop editor](../.local/screenshots/simulator-inputs.png) · [Complete report](../.local/screenshots/simulator-report.png) · [Desktop comparison](../.local/screenshots/simulator-compare-1440.png)
- [Mobile inputs](../.local/screenshots/simulator-mobile.png) · [Live editing](../.local/screenshots/simulator-edit.png) · [Zero time](../.local/screenshots/simulator-zero-time.png) · [Dark results](../.local/screenshots/simulator-dark.png) · [Mobile comparison](../.local/screenshots/simulator-compare-390.png)

## 13. Readiness for Pass 3

The tested local foundation is ready for owner evaluation and a separate Pass 3 decision. The simulator’s fictional participants are intentionally independent of future membership workflows. No Pass 3 functionality was started.
