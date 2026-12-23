# Testing Revty 0.2.0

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

## Fictional scenario

The [fixture module](../apps/api/src/fixtures.ts) fixes the clock, IDs, names, account statuses and event order. Expected contents are one Summit Studio business, ten memberships (one owner, two managers and seven partners), nine active users and one inactive user, one accepted and one expired invitation, and twenty representative audit events. A fresh seed also creates eight scenarios with one versioned revision each, 30 simulated participants, eight revenue entries, seven expenses and 30 individual results. Simulated people are separate from the ten accounts. No working session is created by seeding. Passwords, salts and invitation secrets are freshly generated. Repeating the seed is a no-op on an intact seeded workspace. Other existing workspaces are refused.

After automated tests, use `npm run test:db:reset` followed by `npm run test:db:seed` to restore the demonstration data in test. Use [pgAdmin](PGADMIN.md) to check the roster and current database. Run `npm run db:seed` only for an empty fictional development workspace. Keep passwords private. Do not record them in test artifacts.

Future fixture stages should take the scenario identifiers and simulated date as inputs. Keep the existing hypothetical months separate when adding future operational time, schedules, revenue, expenses, reserves, distributions or multi-year scenarios in their authorized passes. Preserve stable existing cases. Separate exact expected results from implementation logic.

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
- See [Pass 2](PASS_2_REPORT.md) and [Pass 1](PASS_1_REPORT.md) for executed results, earlier failed checks and remaining verification.
