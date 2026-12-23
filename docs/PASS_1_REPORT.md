# Pass 1 delivery · Revty Business Model 0.1.0

Verified locally on Windows on 2026-12-22. The independent application foundation is ready for local evaluation. Pass 2 has not started. No home server or production database was contacted, initialized or changed.

## Delivered

The npm workspace contains `apps/web` for the mobile-first React interface, `apps/api` for Fastify and Prisma, `packages/shared` for shared contracts, `tests` for API and browser journeys, `infrastructure` for setup, guarded operations and pgAdmin definitions, and `docs` for permanent guidance. The [architecture](ARCHITECTURE.md) and [database design](DATABASE_DESIGN.md) describe relationships and boundaries.

PostgreSQL holds Business, BusinessSettings, User, Membership, Session, Invitation, SetupGrant and AuditEvent. Role and AccountStatus are enums. The migration adds single-owner and single-business constraints plus an audit trigger. The application loads current membership at every protected request. Owner setup requires a 15-minute operator key. Argon2id protects passwords. Sessions expire after 12 hours, use HttpOnly cookies and are revoked on deactivation or password change. [Security](SECURITY.md) lists permissions and implementation references.

## Versions checked

| Component | Version |
| --- | --- |
| Node.js / npm / TypeScript | 24.18.0 / 12.2.1 / 7.1.2 |
| React and React DOM / React Router DOM | 19.3.1 / 7.18.8 |
| Vite / Tailwind CSS | 8.4.5 / 4.3.5 |
| Fastify / Zod / argon2 | 5.12.10 / 4.6.7 / 0.45.3 |
| PostgreSQL native / Prisma CLI, client and PostgreSQL adapter / pg | 18.0 / 7.10.1 / 8.23.1 |
| Vitest / Playwright / axe Playwright integration | 5.1.2 / 1.66.1 / 4.14.1 |
| Headless Chromium | 161.0.8219.4 |
| Compose configuration validator / native pgAdmin 4 | 5.8.1 / 9.8 |
| Configured container images | node:24-bookworm-slim, postgres:18-bookworm, dpage/pgadmin4:9.20. Docker Engine unavailable here. |

## Acceptance checklist

| # | Result | Evidence |
| ---: | --- | --- |
| 1 | Pass | Clean copy, locked npm install, config generation, isolated cluster, both database initializations and full test run. |
| 2 | Pass | One versioned migration applied to each fresh PostgreSQL database. Reapplication reported no pending migrations. |
| 3 | Pass | Wrong, expired and replaced keys refused. Two simultaneous valid requests produced one owner. |
| 4 | Pass | Owner sign-in, logout and protected navigation exercised in Chromium. |
| 5 | Pass | Fresh fictional seed produced all three roles. Active owner, manager and partner logged in. |
| 6 | Pass | Anonymous reads and protected writes refused. No public registration endpoint. |
| 7 | Pass | Partner settings, invitations and role edits refused by the API. |
| 8 | Pass | Manager cannot become owner, alter roles or access business settings. |
| 9 | Pass | Inactive login rejected and old sessions stayed invalid after reactivation. |
| 10 | Pass | Existing cookie immediately reflected manager grant and revocation. |
| 11 | Pass | Required actions logged. Secret checks passed. Update, delete and truncate attempts rejected. |
| 12 | Pass | Application reopened with prior settings and session. Both full datasets matched across PostgreSQL restart. |
| 13 | Pass | Five responsive Chromium viewport sizes, plus light and dark screenshots and targeted axe scans. |
| 14 | Pass | All seven destinations, profile, direct page reloads and mobile menu tested. |
| 15 | Pass | Future module screens display Coming soon. The static chart shows only the specified percentages. |
| 16 | Pass | No financial, bank, payroll or payment processing implementation or credentials. |
| 17 | Pass | 21 Vitest tests plus 8 Playwright tests. All 29 passed with exit code 0 in the working copy and clean copy. |
| 18 | Pass | TypeScript checks passed. |
| 19 | Pass | Generated Prisma client, TypeScript server compilation and Vite production build passed. Docker image execution was not tested. |
| 20 | Pass | Setup, commands, roles, decisions, limits, unresolved policy and the 14-pass plan documented. |

## Database and visual verification

- Initialized and migrated revty_development and revty_test using separate roles. Cross-connections failed in both directions. The production name appears only in documentation and negative safety checks.
- On a dedicated disposable cluster, ten unsafe seed/reset invocations failed. Wrong confirmation cancelled the reset. Repeating the seed left existing records and passwords unchanged. Confirmed reset, migration and reseed of each database reproduced every nonsecret fixture field, including IDs and dates. Each operation preserved the other database.
- The seed supplies one fictional business, one owner, two managers, seven partners, nine active and one inactive account, two historical invitations and twenty audit events. New secrets are random. No future activity tables exist.
- The same three pgAdmin definitions were imported into an isolated native pgAdmin 4 server with host and port adapted to the disposable cluster. Chromium displayed ten rows from each inspection view using the read-only login. CSV export returned a header plus ten rows. The native validation process showed duplicate tree labels after repeated initialization. The queries independently confirmed the database and role. The definitions contain exactly three entries.
- PostgreSQL refused inspector writes and credential-table access. A development name edit generated an audit event inside a rolled-back transaction. Editing membership and connecting the editor to test were denied.
- Both default and inspection Compose configurations passed validation. No Docker engine was installed, so image builds, the container login, preference persistence through container recreation and Linux startup remain unverified. A real backup restore, physical devices, exhaustive accessibility and production readiness are outside this evidence.
- npm audit finished with zero reported vulnerabilities. Earlier checks exposed a changed Vitest API, static root handling, a Vite development/production mismatch, an ambiguous browser heading check, duplicate test discovery in a temporary checkout and an invalid pgAdmin email. All were corrected before the final runs. A nested process held a restart verification pipe open on Windows. The independent stop/start and row comparison subsequently passed.

## Operator handoff

The prepared workspace has an empty revty_development and a populated disposable revty_test. The application and database are stopped. There is no preselected owner password. Start from PowerShell with

```powershell
Set-Location -LiteralPath 'D:\Revty Business Model'
npm.cmd run db:start
npm.cmd run owner:key
npm.cmd start
```

Open [Revty](http://127.0.0.1:4317), supply the private key, business name, your name, email and password twice, then choose **Create owner account**. Sign in with those credentials. For later starts omit the key command. To try fictional development logins instead, run `npm.cmd run db:seed` in place of the key command on an empty database. Use the random credentials printed once. Stop with Ctrl+C and `npm.cmd run db:stop`. See the [README](../README.md) for clean installation and [pgAdmin guide](PGADMIN.md) for visual access.

Screenshots from the verification run are local in `.local/screenshots`. They are excluded from source control. The [decision log](DECISION_LOG.md) records the local-first defaults, security lifetimes, invitation delivery, editor limits and fixture design.

The foundation is ready for separately authorized Pass 2 work. Resolve [financial policy questions](OPEN_QUESTIONS.md) before implementing affected cases, especially positive profit without accepted hours and fractional-unit reconciliation. The application remains a simulation throughout.
