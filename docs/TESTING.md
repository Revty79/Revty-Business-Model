# Testing Revty 0.7.1

## Run automated checks

Use the [local setup](../README.md) with Node 24, both local databases and Chromium. From the project root run

```bash
npm run test:db:init
npm run build
npm run typecheck
npx playwright install chromium --only-shell
npm test
npm audit
```

`npm run test:api` runs Vitest with live PostgreSQL and Fastify injection. `npm run test:browser` starts the compiled server and Chromium with Playwright. Build first after any application changes. The browser tests run in order against a single workspace. A failure may skip dependent journeys. A nonzero process exit fails verification regardless of assertion summaries.

The runner verifies the local target and obtains a PostgreSQL advisory lock. Each suite resets **revty_test** and migrates it from scratch. Do not put persistent or personal data there. The runner rejects mismatched URLs and modes. It selects the dedicated test role for Prisma, the API and the browser server. The database denies connections to development with that role. Tests never use a production profile. Direct test invocations without the expected test configuration are refused. Do not point environment variables at another server.

## Calculation checks without PostgreSQL

Run `npm.cmd run test:engine` from PowerShell. [Unit cases](../tests/finance.test.ts) include the supplied examples, minute precision, ownership, role neutrality, exact tie handling, loss, extreme inputs, validation and target thresholds. The independent test expectations use known amounts, including the manager and partner receiving $5,040 each.

[The randomized test](../tests/randomized.test.ts) starts xorshift32 at `0x52e72026`. Each step applies left 13, unsigned right 17 and left 5 XOR shifts in order, then takes the unsigned result modulo the requested range. It runs 10,000 cases with 1–14 participants, including matching times, zeros, large amounts, break-even and losses. It checks nonnegative pay, bounds, exact cent totals, minute quotas, equal time within one cent, zero time, repeatability, reversed order and role changes. A failure includes the seed and zero-based case index. Rerun the unchanged test from the beginning to reproduce it. Report these cases separately from ordinary tests. Vitest counts the whole loop as one test.

## Coverage

| Suite | What it verifies |
| --- | --- |
| API and PostgreSQL | Safety checks, inspection permissions, fixture repeat, concurrent setup, expiration and replacement of grants, login and throttling, cookies, origin checks, protected routes, restricted submissions, role changes, inactivity, invitation binding, password changes, session expiry, restart and audit integrity. |
| Scenario storage | Owner checks, server calculation, validation, conflict detection, history, copying, archiving, restoring, inspection and auditing. |
| Browser | Setup, sign-in, invitations, manager promotion, partner restrictions, settings, profile, password, logout, deep links and the Pass 1 destinations. Simulator tests edit and validate inputs, save and reopen, read history, fork, archive, restore, duplicate and compare. Includes keyboard open, Escape and focus return on the mobile menu. |
| Layout | Chromium viewports 360×800, 390×844, 430×932, 768×1024 and 1440×980. Check horizontal overflow and headings, plus light and dark renderings. Simulator coverage adds widths from 360 to 1440 including 1024. Automated axe checks cover setup, login, selected dashboard sizes and representative simulator screens. |

Screenshots are saved in `.local/screenshots`. Inspect for cropping, unreadable labels, contrast and navigation overlap. Browser emulation and axe checks do not establish physical device behavior or full accessibility conformance.

## Pass 3 acceptance

- [Upgrade test](../tests/upgrade.test.ts) applies the real SQL in a scratch schema on verified revty_test, inserts representative pre-upgrade rows, performs the additive upgrade, checks preserved values and missing historical acknowledgments and rolls back. It runs alongside the fresh database suite.
- [API cases](../tests/api.test.ts) cover the authority matrix, invitation rotation, duplicate and expiry handling, concurrent single-use acceptance, acknowledgments, profile isolation, recommendation access, private notes, timeline visibility, session revocation and restoration. Earlier invite cases now supply the required name and explicit review, and use the dedicated replacement action.
- [Calendar cases](../tests/month.test.ts) check 28–31 days, leap centuries, exact minute limits and independent participants. The unchanged arithmetic and randomized suites still run. [Browser tests](../tests/workspace.spec.ts) verify warning removal and saved stress cases.
- Owner, manager, partner and invitee workflows run at 360, 390, 430, 768, 1024 and 1440 pixels. Selected light and dark axe checks cover directory, profile and onboarding. Earlier setup and invitation journeys now use the new onboarding and management controls.
- To evaluate manually use the [demo guide](PARTNER_MANAGEMENT.md#start-a-fictional-demonstration-on-windows). Canceling the prompt must leave the database alone. During a demo a second test management command must be rejected by the database lock. Stop the demo with Ctrl+C before running automation.

## Pass 4 acceptance

- [Calendar tests](../tests/time.test.ts) exercise actual elapsed time, both DST transitions, ambiguous and skipped times, Monday boundaries, leap dates, overnight pauses, aggregate rounding and both participation calculations.
- [Time API tests](../tests/time-api.ts) extend the verified PostgreSQL suite. They exercise competing clock and review requests, retries, private fields, alerts, exact stored instants, independent decisions, overrides, deactivation and departure. The existing upgrade test continues through the partner and timekeeping migrations. Fixture checks compare the SQL monthly totals and percentages with the app.
- [Browser journeys](../tests/workspace.spec.ts) cover the live checklist, pause, summary and team details at all six widths. Additional journeys interrupt a request, reopen a timer in another browser timezone, log out and back in, submit manual work, review a change, designate an owner reviewer and read notices. If earlier logins saturate the local limiter, the test waits the full cooldown.
- Manual demo checks and account mapping are in [Timekeeping](TIMEKEEPING.md#try-summit-studio-on-windows). Confirm the local test identity before disposable resets and check [inspection permissions](PGADMIN.md#inspect-timekeeping).

## Fictional scenario

The [fixture module](../apps/api/src/fixtures.ts) fixes the clock, IDs, names, account statuses and event order. Expected contents are one Summit Studio business, ten memberships (one owner, two managers and seven partners), eight active users, one inactive and one former, four invitation states, five recommendation states, one completed onboarding with model acknowledgment and 35 representative audit events. The pending fixture uses a fixed future expiry for reproducibility. Replacing its link starts the usual 48-hour window. A fresh seed also creates eight scenarios with one versioned revision each, 30 simulated participants, eight revenue entries, seven expenses and 30 individual results. Simulated people are separate from the ten accounts. Development seeding creates no working sessions. The [test-only time stage](../apps/api/src/time/fixtures.ts) adds three prior months, recent sessions, pauses, activities, decisions, a concern, a reviewer, an override and notifications. It adds time events to the original 35 audit records. It anchors to the current minute. For a reproducible test seed set `$env:REVTY_DEMO_DATE = '2026-03-01T08:00:00Z'` before the test seed, then use `Remove-Item Env:REVTY_DEMO_DATE`. This controls fictional timestamps only. The actual server clock continues to run, so use the default for current dashboards. Re-seeding an intact workspace changes nothing. Passwords, salts and invitation secrets are freshly generated. Repeating the seed is a no-op on an intact seeded workspace. Other existing workspaces are refused.

After automated tests, use `npm run test:db:reset` followed by `npm run test:db:seed` to restore the demonstration data in test. Use [pgAdmin](PGADMIN.md) to check the roster and current database. Run `npm run db:seed` only for an empty fictional development workspace. Keep passwords private. Do not record them in test artifacts.

Future fixture stages should take the scenario identifiers and simulated date as inputs. Keep the existing hypothetical months separate when adding future revenue, expenses, reserves, distributions or multi-year scenarios in their authorized passes. Preserve stable existing cases. Separate exact expected results from implementation logic.

## Operator verification

Run destructive checks only on a disposable local copy with a fresh `.env`, its own data directory and unused ports. Never perform them on valued development data.

1. Initialize both databases. Seed and record nonsecret IDs, counts, timestamps and relationships. Repeat seeding and verify no duplicates or credential rotation.
2. Verify wrong database names, swapped URLs, foreign installation markers and production mode are refused before mutation. Cancel a development reset by entering anything except the required phrase. Check both snapshots.
3. On the disposable copy only, type the exact requested confirmation. Verify development is empty and migrated, while test is unchanged. Reseed and compare nonsecret values. Repeat for test and check development is unchanged.
4. Check owner, manager, active partner and inactive login. Stop and restart the private cluster. Verify both datasets, sessions and history. Test that both application roles are denied cross-database access.
5. Verify the inspector can query both safe rosters and cannot change a name or read the raw user table. Confirm the editor can change a development business name with an audit event and cannot update roles or connect to test. Roll back the test edit.
6. For Compose, run `docker compose config --quiet` and `docker compose --profile inspection config --quiet`. Do not display expanded configuration containing credentials. When a Docker engine is available, run the [documented stack](../README.md#docker-compose-alternative), inspect both grids, stop the optional profile, check normal app operation, restart and confirm volume-backed preferences.

## Troubleshooting

- On a failed guard, check generated credentials and the exact 127.0.0.1 URLs, including ports and database names. Review inherited NODE_ENV and DATABASE_URL. Do not loosen the guard.
- Close pgAdmin transactions and other test runners before resets. If the browser server cannot bind, choose a free TEST_PORT and rerun.
- If a clean seed is refused, check for an existing business or outstanding setup grant. Use a fresh isolated test copy when data must be preserved.
- See [Pass 5A](PASS_5A_REPORT.md), [Pass 5](PASS_5_REPORT.md), [Pass 4](PASS_4_REPORT.md), [Pass 3](PASS_3_REPORT.md), [Pass 2](PASS_2_REPORT.md) and [Pass 1](PASS_1_REPORT.md) for executed results, earlier failed checks and remaining verification.

## Pass 5 acceptance

1. Stop the demo first. Run `npm.cmd run typecheck`, `npm.cmd run build` and `npm.cmd test`. Check the final exit status. The guarded runner replaces only the verified test schema. The [upgrade test](../tests/upgrade.test.ts) also populates a scratch Pass 4 schema, checks original rows and confirms no classification backfill.
2. Check [calendar and policy](../tests/schedule.test.ts) and [pending time](../tests/time.test.ts) for overnight, DST, year rollover, bounded recurrence, adjacent, partial, nested, paused and multiple overlaps. For 8–9 and 8:30–10 verify 60 accepted, 60 pending and 30 conflicting minutes.
3. [Scheduling integration](../tests/schedule-api.ts) runs after the established time cases. It exercises actual role boundaries, publication, competing claims, swaps, rollback, private fields, review, expiry, attendance, notices and direct SQL constraints. Controlled timestamp adjustments occur only in disposable tests.
4. [Browser tests](../tests/workspace.spec.ts) use the existing role and clock journeys plus recurrence, claim confirmation, release, calendars and first offers. The clock setup uses the business zone selected during profile tests. Exercise 360, 390, 430, 768, 1024 and 1440 pixels. Check the current browser report before claiming coverage.
5. For [the demo](SCHEDULING.md), verify current assignments, four or more weeks each side of the reference date, released and cancelled history, unresolved attendance, a missed decision and an overlapping exchange. The [test schedule stage](../apps/api/src/schedule/fixtures.ts) follows the time fixture. Run it only via the guarded commands. See [inspection](PGADMIN.md#inspect-scheduling) and [the delivery report](PASS_5_REPORT.md).

## Pass 5A acceptance

1. Stop the demo. Build, type check and run the full guarded suite above. Use `npm.cmd run test:engine` for the standalone financial checks. Require exit code zero for each command. Verify the [populated upgrade](../tests/upgrade.test.ts) and inspect the [delivery results](PASS_5A_REPORT.md).
2. [Attendance regression](../tests/attendance.test.ts) exercises scheduled boundaries including the exact late tolerance, early start, pause, return, continued work, multiple intervals, review, closed assignment states, overnight finish and preservation of accepted minutes.
3. [Message API cases](../tests/messages-api.ts) run after the membership, time and schedule journeys in the same disposable business. Check status, authority, admission, read cursors, reactions, revisions, moderation, notifications, concurrent requests, occurrence changes, expiration and protected evidence. Use the transaction-local UTC helper for direct timestamp fixtures. Wrong server time zone handling can make an expired record look valid.
4. [Browser journeys](../tests/workspace.spec.ts) exercise General, drafts, replies, escaping, links and overflow at 360, 390, 430, 768, 1024 and 1440 pixels. Separate browser contexts cover delivery after a lost response, explicit retry, reconnect, read state, membership removal, renewed acknowledgment and scroll position. Inspect only shared fictional screenshots. Never attach private reports, test output containing messages or credentials.
5. Recreate [Summit Studio](TEAM_MESSAGING.md#try-summit-studio-on-windows) only in the disposable test database. Use distinct browser profiles. Check the two private threads are absent for unrelated accounts, new group members cannot find older posts, and released participants cannot open the shift from a saved link. Check inspection metadata and permissions using the [pgAdmin steps](PGADMIN.md#inspect-messaging). End the demo before testing a repeat seed. The development workspace must never be reset for these tests.

## Pass 6 acceptance

1. Use the guarded commands above. Keep the demo stopped during the run. Check the real exit code for type checking, build, the combined suite, `npm.cmd run test:engine` and dependency audit. The previous 235 ordinary checks and randomized suite remain in place.
2. [Calendar and status tests](../tests/tasks.test.ts) cover leap years, overnight deadlines, missing and repeated local times, weekday selection, bounds, dependency branches and overlapping overdue conditions. [Task API tests](../tests/tasks-api.ts) run within the shared test workspace after messaging. Check role loss, private drafts, reminders, claim and submission races, cycle prevention, waiver reasons, re-verification, transfers, clock-out, historical credit and shift changes.
3. [Migration rehearsal](../tests/upgrade.test.ts) uses a rollback-only test schema. For a populated upgrade, start with an isolated seeded 0.5.1 test database. Before a suite resets it, compare every original table, membership history and monthly participation before and after `npm.cmd run test:db:migrate`. No new tasks should appear automatically. Keep row snapshots in memory. Repeat seeding on the disposable test fixture and check existing records remain unchanged.
4. Browser journeys at 360, 390, 430, 768, 1024 and 1440 pixels create a task, check that a required step gates completion, confirm the saved state, finish and inspect the board. Check the manager and partner blocker journey. Examine ignored local screenshots and the accessibility checks at 390 and 1440. Use the [practice sequence](PASS_6_REPORT.md) for cross-role demonstrations.
5. Check [inspection access](PGADMIN.md) after migrations. Verify all ten task views as the inspection role in both local databases and the development editor in development. Check read-only access and absence of raw grants, private content and secrets. Never test access on a production target.

## Pass 6A verification

Run on a local Windows installation after the documented upgrade. Stop the disposable demo first. The API and browser commands use **revty_test** and replace its contents. Never point an automated test at a development or production database.

```powershell
npm.cmd run typecheck
npm.cmd run build
npm.cmd test
npm.cmd run test:engine
```

Use `npm.cmd run test:api` and `npm.cmd run test:browser` to repeat stages separately. Confirm process exit codes. The [API scenarios](../tests/learning-api.ts) exercise publication, withheld data, acknowledgments, scoped review, independent external evidence, peer consent, summary integration, eligibility races and transactional restoration. The [rule tests](../tests/learning.test.ts) cover validity boundaries, daylight saving changes, alternatives, gaps, assessment sets and safe links. [Browser journeys](../tests/workspace.spec.ts) cover mobile through desktop. The [upgrade test](../tests/upgrade.test.ts) uses populated isolated data.

For manual verification follow the [Pass 6A sequence](PASS_6A_REPORT.md). Compare accepted time before and after a failed assessment, take a restricted position only after satisfying the stated requirement and review which original tasks survived reopening. Verify absence of promotional messages, artificial gates, points, rankings and earnings inducements. Use [pgAdmin](PGADMIN.md) or the restricted database connections to check aggregate views. Repeating the test seed on an intact seed must preserve all records.

## Ideas & Decisions in Pass 6B

Run the PowerShell checks above in order. Use the private native cluster, stop the demo first and allow the runner to recreate only **revty_test**. The browser suite depends on its own preceding setup and multiple roles. Do not run a second suite or demo concurrently. Confirm actual process exit codes. Never reset development for these checks.

- [Rule tests](../tests/ideas.test.ts) cover cents, missing and zero assumptions, losses, large amounts, payback rounding, invalid tallies and available alternatives.
- [API scenarios](../tests/ideas-api.ts) cover permissions, privacy, contribution conflicts, membership and status changes, selection replacement, idle windows, opt-out, decisions, task generation, negative outcomes, history protection and inspection grants. [Learning scenarios](../tests/learning-api.ts) include inactive originals on reopening.
- [Upgrade](../tests/upgrade.test.ts) uses a rolled-back private schema and both new migration files. Verify existing published data separately using the comparison approach in the [completion report](PASS_6B_REPORT.md).
- [Chromium](../tests/workspace.spec.ts) exercises submissions, search, discussion navigation and overflow checks at 360, 390, 430, 768, 1024 and 1440 pixels. An owner journey handles a projection, confidential vote, early close and contrary decision. Inspect light and dark displays and keep screenshots local.
- For manual repeatability, run `npm.cmd run demo` on an isolated test installation and follow the [owner walkthrough](PASS_6B_REPORT.md). Check both an inactive and an active ballot, printed fictional accounts in separate browser profiles and [aggregate reconciliation](PGADMIN.md). Never commit the printed credentials or raw data.

## Pass 6C · financial verification

Run `npm.cmd run test:engine` without a database for the original and revised engines. Run `npm.cmd run typecheck`, `npm.cmd run build` and `npm.cmd test` for the combined suite. The last command replaces verified revty_test data. Stop the demo first. Never reset or seed development to test an upgrade.

- [Annual and allocation examples](../tests/annual.test.ts) include the adopted year, protected balances, movement order, outstanding obligations, zero participation, losses, entering and departing workers and rounding boundaries.
- [Randomized drivers](../tests/allocation-random.test.ts) use xorshift32 seeds `0x6c202601` for 25,000 configurable months and `0x6c202602` for 10,000 years. Preserve the original 10,000 at `0x52e72026`. Replay from the beginning. Count the three drivers separately from ordinary assertions and never count a rerun as additional cases.
- [Financial API tests](../tests/financial-api.ts) cover owner authority, partner projection, concurrency, tampering, compatibility and sealed revisions. [Upgrade checks](../tests/upgrade.test.ts) use disposable populated schemas. Compare all prior rows and inspection.MonthlyParticipation before and after applying the migration to a verified populated local database.
- [Chromium journeys](../tests/workspace.spec.ts) exercise editing, visibility and comparison at 360, 390, 430, 768, 1024 and 1440 pixels. Inspect light and dark captures locally. See [the report](PASS_6C_REPORT.md) for execution results and limitations.

## Pass 7 verification

Use the native commands above after rebuilding. The runner obtains the test database lock and resets only disposable revty_test. Use npm.cmd run test:engine to repeat the three earlier populations independently. Their results overlap npm.cmd test.

- [Ledger cases](../tests/ledger.test.ts) exercise examples A–G, liquidity, corrections, approval authority, debt, designated funds and recurring occurrences. One new xorshift32 driver starts at 0x07261225. Replay from index zero. Its 10,000 seven-posting sequences check balance, reversal history, duplicate rejection, cash and transfer neutrality. A failed case identifies its zero-based index.
- [Fastify and PostgreSQL](../tests/ledger-api.ts) check authentication, concurrent retries and excess refunds, protected history, rollback, private files, claim review and disputes. [Schema upgrade](../tests/upgrade.test.ts) replays versioned migrations in a rollback-only schema. Before resetting a populated prior test database, compare deterministic sorted row digests on each existing table before and after test:db:migrate.
- [Chromium](../tests/workspace.spec.ts) covers all six requested widths, opening a figure, recording receipts, reconciliation, partner submission and a second management session. Inspect the ignored local screenshots. Repeat with the separate [demo](PASS_7_REPORT.md). Never count a randomized driver as an ordinary unit or integration test.

## Inventory verification

Run `npm.cmd run test:engine`, `npm.cmd run typecheck`, `npm.cmd run build` and `npm.cmd test`. The last command resets only the guarded disposable test database between groups. [Inventory tests](../tests/inventory-api.ts) extend the serial API fixture. [Seeded sequences](../tests/resources.test.ts) exercise the production command validator with an in-memory append sink and independent integer expectations. The browser group includes 360, 390, 430, 768, 1024 and 1440 px. Inspect both mobile and desktop captures. Check [pgAdmin](PGADMIN.md) with the demo running. See [results](PASS_7A_REPORT.md).
