# Testing Revty 0.1.0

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

## Coverage

| Suite | What it verifies |
| --- | --- |
| API and PostgreSQL | Safety checks, inspection permissions, fixture repeat, concurrent setup, expiration and replacement of grants, login and throttling, cookies, origin checks, protected routes, restricted submissions, role changes, inactivity, invitation binding, password changes, session expiry, restart and audit integrity. |
| Browser | Setup, sign-in, invitations, manager promotion, partner restrictions, settings, profile, password, logout, deep links and all seven destinations. Includes keyboard open, Escape and focus return on the mobile menu. |
| Layout | Chromium viewports 360×800, 390×844, 430×932, 768×1024 and 1440×980. Check horizontal overflow and headings, plus light and dark renderings. Automated axe checks cover setup, login and selected dashboard sizes. |

Screenshots are saved in `.local/screenshots`. Inspect for cropping, unreadable labels, contrast and navigation overlap. Browser emulation and axe checks do not establish physical device behavior or full accessibility conformance.

## Fictional scenario

The [fixture module](../apps/api/src/fixtures.ts) fixes the clock, IDs, names, account statuses and event order. Expected contents are one Summit Studio business, ten memberships (one owner, two managers and seven partners), nine active users and one inactive user, one accepted and one expired invitation, and twenty representative audit events. No working session is created by seeding. Passwords, salts and invitation secrets are freshly generated. Repeating the seed is a no-op on an intact seeded workspace. Other existing workspaces are refused.

After automated tests, use `npm run test:db:reset` followed by `npm run test:db:seed` to restore the demonstration data in test. Use [pgAdmin](PGADMIN.md) to check the roster and current database. Run `npm run db:seed` only for an empty fictional development workspace. Keep passwords private. Do not record them in test artifacts.

Future fixture stages should take the scenario identifiers and simulated date as inputs. Add working histories, schedules, time, revenue, expenses, reserves, distributions, profitable and unprofitable months, then multi-year scenarios only in their authorized passes. Preserve stable existing cases. Separate exact expected results from implementation logic.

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
- See the [Pass 1 report](PASS_1_REPORT.md) for executed results, earlier failed checks and remaining verification.
