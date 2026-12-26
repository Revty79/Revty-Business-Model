# Revty Business Model · 0.7.1

Local, mobile-first proof of concept for studying equal-time partner compensation. Pass 1 provides account access, business settings, partner permissions, private invitations, audit history, a dashboard and an isolated test environment. Pass 2 adds an owner-only simulator with live financial results, eight fictional months, comparisons and saved revisions. Pass 3 adds partner profiles, directory filters, membership history, recommendations, invitation links, onboarding and advisory monthly hour checks. Pass 4 adds a home clock, activities, summaries, manual time, independent reviews, concerns, team participation and notifications. Pass 5 adds voluntary scheduling, recurring opportunities, exchanges, requests and attendance review. Pass 5A adds internal messaging and separates individual attendance from the shift’s scheduled window. Pass 6 adds individual and team responsibilities, voluntary claims, dependencies, verification and handovers. Pass 7 separates recorded USD activity from hypothetical simulations. No payroll or payments occur.

Start with the [master plan](docs/MASTER_DEVELOPMENT_PLAN.md), [business specification](docs/BUSINESS_MODEL_SPECIFICATION.md) and [open questions](docs/OPEN_QUESTIONS.md). See [architecture](docs/ARCHITECTURE.md), [database design](docs/DATABASE_DESIGN.md), [security](docs/SECURITY.md), [testing](docs/TESTING.md), [pgAdmin guide](docs/PGADMIN.md), [decisions](docs/DECISION_LOG.md), [changes](docs/CHANGELOG.md) and [Pass 1 report](docs/PASS_1_REPORT.md). See the [Pass 2 report](docs/PASS_2_REPORT.md), [owner’s simulator guide](docs/SIMULATOR_GUIDE.md) and [calculation rules](docs/FINANCIAL_ENGINE.md).

## Inventory and equipment

Open **Inventory** from Home or More. Set up a category and location, register an item, then record its custody or actual quantities. Use **Financials** for an authorized posting and **Allocate** to link it once. See [equipment](docs/EQUIPMENT_MANAGEMENT.md), [stock and counts](docs/INVENTORY_MANAGEMENT.md), [reservations](docs/RESOURCE_RESERVATIONS.md), [maintenance](docs/MAINTENANCE_MANAGEMENT.md), [funding](docs/INVENTORY_FINANCIAL_INTEGRATION.md) and [Summit Studio walkthroughs and verification](docs/PASS_7A_REPORT.md).

## Upgrade from Pass 7 or 6C

Stop the previous local app. Preserve your private database. Run these commands once in PowerShell.

```powershell
Set-Location -LiteralPath 'D:\Revty Business Model'
npm.cmd ci
npm.cmd run db:start
npm.cmd run db:migrate
npm.cmd run build
npm.cmd run local:start
```

Choose **Financials** for the [operating ledger](docs/OPERATIONAL_FINANCES.md). Start with **Operating cash → Opening balance**. Select **Revenue** or **Expenses** to record activity. Open a row for evidence, questions, approval or settlement. Choose **Financial review** to reconcile each account. The preliminary split uses the Pass 6C engine. It creates no earnings, payments or closed periods. For fictional examples run the separate demo below. See [Pass 7 results](docs/PASS_7_REPORT.md).

## Run the current Windows workspace

```powershell
Set-Location -LiteralPath 'D:\Revty Business Model'
npm.cmd run local:start
```

This starts the native private database and compiled app. Leave that terminal open. Visit [Revty](http://127.0.0.1:4317) with your existing owner login. Use **Clock In** on Home to begin actual session recording in this local workspace. Choose **Time** for history, team activity, participation and reviews. Choose **Partners** to manage people. For an isolated demonstration open a second PowerShell terminal here, run `npm.cmd run demo`, and follow the [demo instructions](docs/PARTNER_MANAGEMENT.md#start-a-fictional-demonstration-on-windows). The demo replaces only disposable test data after explicit confirmation.

## Try financial experiments in 0.6.3

Open **Simulator → Annual → Annual example** as owner. Choose **Adopted example**, open **Summary** and expand the owner's statement. Try a different protection target in a copy. The $600,000 example and comparisons work without seeding development.

Choose **Financial models** for percentages and proposed changes. New months start at 10/20/70. Previously saved 1.0.0 months keep their original arithmetic. Select **Duplicate into revised model** to compare. On Home, active partners can read explicitly published scenarios. All results are hypothetical.

For an existing native installation upgrading from 0.6.2, stop the old app and run these commands from the project directory. Leave the final terminal open. No development reset or seed is necessary.

```powershell
npm.cmd run db:start
npm.cmd run db:migrate
npm.cmd run build
npm.cmd run local:start
```

For Summit Studio use `npm.cmd run demo` and confirm `DEMO revty_test` only if the disposable test data can be replaced. Open [the demo](http://127.0.0.1:4397) with the temporary login printed locally. Read the [configuration guide](docs/FINANCIAL_MODEL_CONFIGURATION.md), [annual walkthrough](docs/ANNUAL_FINANCIAL_ENGINE.md), [retention methods](docs/RESERVE_RETENTION_SIMULATOR.md), [reconciliation rules](docs/FINANCIAL_RECONCILIATION_RULES.md) and [Pass 6C verification](docs/PASS_6C_REPORT.md).

## Ideas & Decisions in 0.6.2

Open **Ideas & Decisions** on Home or in More. Submit a [named suggestion](docs/PARTNER_SUGGESTIONS.md), develop a [proposal](docs/BUSINESS_PROPOSALS.md) with other partners, review a [confidential advisory ballot](docs/ADVISORY_VOTING.md) and follow the [owner decision and implementation](docs/BUSINESS_DECISIONS.md). Voting is optional. The app protects individual choices from other participants. Privileged database administrators can inspect them and small groups may infer them. All financial estimates are informational.

Try **Decisions → Replace the drying cabinet** in the disposable demo. Check both revisions, read the discussion, then compare the vote, independent decision, dependent tasks and reported costs. Use **Advisory votes** for an open example. See the [Pass 6B report](docs/PASS_6B_REPORT.md) for verification and limitations.

## Knowledge and peer learning in 0.6.1

Open **Training** in the sidebar or mobile **More** menu. Search the [knowledge base](docs/KNOWLEDGE_BASE.md), volunteer to teach or request a joint session in [Peer learning](docs/TRAINING_MANAGEMENT.md). Use the usual clock for actual work. See [qualifications](docs/QUALIFICATIONS.md), [shift and task eligibility](docs/SHIFT_ELIGIBILITY.md) and [reopening responsibilities](docs/TASK_RESTORATION.md).

Read the [Pass 6A report and demo sequence](docs/PASS_6A_REPORT.md). The [owner revision](docs/FINANCIAL_MODEL_REVISION.md) keeps 10/20/70 as the working simulator reference. Configurable allocations and [annual surplus](docs/ANNUAL_SURPLUS_DISTRIBUTION.md) are available in the Pass 6C simulator. See [foundational principles](docs/FOUNDATIONAL_BUSINESS_PRINCIPLES.md) and [baseline review](docs/BASELINE_MODEL_REVIEW.md).

## Try Tasks

Open **Tasks** or **More → Tasks** on mobile. Use **Create task** for an assignment or an available opening. Use **Schedule** to attach work to a shift. Check required steps directly on the card. Task status never changes accepted hours or financial participation.

For a populated example, run `npm.cmd run demo` in another terminal and confirm **DEMO revty_test** only when ready to replace the disposable test database. Use the printed temporary sign-in details at [Summit Studio](http://127.0.0.1:4397). In **Blocked Tasks**, open **Aspen · Produce customer order** and trace the missing materials. The normal development workspace receives no sample tasks during upgrade.

Read [task management](docs/TASK_MANAGEMENT.md), [prerequisites and delays](docs/TASK_DEPENDENCIES.md), [handovers](docs/TASK_HANDOVERS.md), [accountability](docs/TASK_ACCOUNTABILITY.md) and the [0.6.0 completion report](docs/PASS_6_REPORT.md).

## Try Messages and check attendance

Open **Messages** from the sidebar or speech bubble. Use General for team updates, **New** for a direct or group discussion and **Discuss this shift** for a single occurrence. Check **Schedule** for each person's actual attendance. A shift can be underway while a partner still needs to clock in. No message changes a booking, a timer or pay.

For two-person testing, run `npm.cmd run demo` in a second terminal. It asks before replacing **revty_test**. Use two browser profiles and follow the [Summit Studio walkthrough](docs/TEAM_MESSAGING.md#try-summit-studio-on-windows). Read [privacy and retention](docs/MESSAGING_PRIVACY.md), [reporting](docs/MESSAGING_MODERATION.md) and the [0.5.1 report](docs/PASS_5A_REPORT.md). Local application access controls protect private threads. There is no end-to-end encryption.

## Try scheduling on an existing installation

Read [Choosing shifts](docs/SCHEDULING.md), [Managing shifts and provisional defaults](docs/SHIFT_MANAGEMENT.md), [Connecting shifts to the clock](docs/SHIFT_TIMEKEEPING_INTEGRATION.md) and the [Pass 5 report](docs/PASS_5_REPORT.md). The existing local development workspace keeps its data. To upgrade from 0.4.0, 0.5.0, 0.5.1, 0.6.0 or 0.6.1, stop the app and demo and run these commands from the project directory in PowerShell.

```powershell
npm.cmd run db:start
npm.cmd run db:migrate
npm.cmd run test:db:migrate
npm.cmd run build
npm.cmd run local:start
```

Sign in on [port 4317](http://127.0.0.1:4317). Choose **Schedule → Schedule Management → Create Shift**. For a populated practice team, open a second terminal here and run `npm.cmd run demo`. Confirm only if ready to replace disposable **revty_test**. Open [Summit Studio on port 4397](http://127.0.0.1:4397) and use the temporary sign-in details in that terminal. No development seed or reset is needed.

Read [timekeeping and the fictional demo](docs/TIMEKEEPING.md), [reviews, corrections and overrides](docs/TIME_REVIEW_AND_CORRECTIONS.md), [participation calculations](docs/PARTICIPATION_CALCULATIONS.md) and the [Pass 4 report](docs/PASS_4_REPORT.md).

Read [partner management](docs/PARTNER_MANAGEMENT.md), [inviting and joining](docs/PARTNER_ONBOARDING.md) and the [Pass 3 delivery report](docs/PASS_3_REPORT.md).

## Upgrade or try the simulator on an existing Windows installation

Keep the existing database, owner, credentials and pgAdmin connections. From this folder, start the native cluster with `npm.cmd run db:start`. When upgrading a 0.1.0, 0.2.0 or 0.3.0 installation, stop the application, install dependencies using `npm.cmd ci`, run `npm.cmd run db:migrate`, `npm.cmd run test:db:migrate` and `npm.cmd run build` once. An already upgraded workspace needs only the database and app started. No reset, seed, new owner key or Docker is needed.

Run `npm.cmd start` and sign in as the owner at [Revty](http://127.0.0.1:4317). Open **Simulator** (under **More** on mobile), choose **Load example → Standard profitable month** and open **Results**. Try **Compare** with the two participation examples to see what happens when hours double. Use **Save** to keep a copy.

## Choose one local database

Use Node.js 24 LTS (24.11 or newer on that line), npm, and either installed PostgreSQL 18 binaries or Docker with Compose v2 or newer. The timekeeping migration uses the PostgreSQL btree_gist extension. Install the standard contributed extensions with PostgreSQL if missing. The native helper creates its own cluster under `.local/pg18`. It never needs your existing PostgreSQL service or password. The Compose volume is separate. Use one database stack at a time.

Work from the repository root in a normal user terminal. `npm run local:init` creates an ignored `.env` from [the template](.env.example) with fresh local credentials. It leaves an existing file untouched. Keep that file private and retain it with the matching local cluster. Do not share a project copy that includes `.env` or `.local`.

### Windows PowerShell with installed PostgreSQL

```powershell
Set-Location -LiteralPath 'D:\Revty Business Model'
npm.cmd ci
npm.cmd run local:init
npm.cmd run db:start
npm.cmd run db:init
npm.cmd run test:db:init
npm.cmd run build
npm.cmd run owner:key
npm.cmd start
```

If this workspace is already built and initialized, only start the database, issue a key if you still need an owner, then start the app. On subsequent launches with an existing owner use only `npm.cmd run db:start` and `npm.cmd start`.

### Linux with installed PostgreSQL

From the checkout root, as a non-root user with write access to the checkout, run

```bash
npm ci
npm run local:init
npm run db:start
npm run db:init
npm run test:db:init
npm run build
npm run owner:key
npm start
```

The helper looks in `C:\Program Files\PostgreSQL\18\bin` or `/usr/lib/postgresql/18/bin` and falls back to PATH. Set `PG_BIN` to the correct binaries directory in `.env` if needed. Stop the application with Ctrl+C. Then run `npm run db:stop`. Data persists.

### First owner and login

1. Keep the one-time key printed by `npm run owner:key` private. It expires after 15 minutes. Reissuing invalidates the previous key. An existing owner prevents further initialization.
2. Open [Revty on this computer](http://127.0.0.1:4317). Use the exact host shown. The empty workspace displays **Create your workspace**.
3. Enter the key, business name, your name, email address and a new 12–128 character password twice. Select **Create owner account**.
4. Use that email and password to **Sign in**. Keep the password safe. Password recovery is not implemented.
5. Open **My profile** to change your name or password. A password change signs you out everywhere. **Administration** lets the owner adjust business name, time zone and currency. To sign out, use the sidebar, or **More** on mobile.

Under **Partners**, an owner or manager can invite a regular partner. Only the owner can invite or promote a manager. Copy the one-time link privately. Revty does not email invitations. To test locally, open the link in a separate signed-out browser profile on this computer. Follow the [five onboarding steps](docs/PARTNER_ONBOARDING.md).

### Development data instead of a first owner

On an empty development database, run `npm run db:seed` after the build **before** issuing an owner key. It creates Summit Studio, an owner, two managers, seven regular partners (one inactive and one former), four invitations, five recommendations, thirty-five audit events and eight saved fictional months. The terminal prints unique random passwords once. Sign in using an active entry such as `owner@example.test`, `manager1@example.test` or `partner1@example.test`. Repeating the command preserves the original accounts and credentials. No default password exists.

This fixture cannot be layered on an existing business or pending owner setup. Use a separate local checkout with its own private cluster for a second workspace. Reset only if you intend to erase the entire development workspace.

### Docker Compose alternative

From the repository root with the native cluster stopped, use the host Node tools to initialize the mapped loopback database. These instructions apply to Linux and PowerShell. Use `npm.cmd` if PowerShell blocks npm scripts.

```bash
npm ci
npm run local:init
docker compose up -d --wait db
npm run db:init
npm run test:db:init
npm run db:generate
docker compose up -d --build --wait app
npm run owner:key
```

Open the same [local URL](http://127.0.0.1:4317) and follow the owner steps. For fictional data, substitute `npm run db:seed` for the key command. To restart, use `docker compose up -d --wait app`. To stop, use `docker compose --profile inspection down`. Keep the named volumes. The app is independent of the optional [pgAdmin inspection service](docs/PGADMIN.md). Do not use volume-removal flags for a normal shutdown.

## Local management commands

| Command | Effect |
| --- | --- |
| `npm run local:start` | Start the native cluster and compiled app together. |
| `npm run demo` | Confirm replacement of revty_test, seed a fictional team and start the separate demo on port 4397. |
| `npm run db:start` / `npm run db:stop` | Start or stop only the native project cluster. |
| `npm run db:init` | Provision and migrate revty_development. |
| `npm run test:db:init` | Provision and migrate revty_test. |
| `npm run db:migrate` / `npm run test:db:migrate` | Deploy pending migrations and refresh inspection grants for the specified target. |
| `npm run db:generate` | Generate the Prisma client after a schema change. |
| `npm run pgadmin:servers` | Export native desktop pgAdmin definitions to `.local/pgadmin-servers.json` without passwords. |
| `npm run db:seed` / `npm run test:db:seed` | Populate an empty development or test workspace. |
| `npm run db:reset` | **Destructive.** Stop the app first. Requires typing `RESET revty_development`. Recreates the local schemas and reapplies migrations. |
| `npm run test:db:reset` | Erase and remigrate revty_test only, without a confirmation prompt. |
| `npm run dev` | Start the database separately first. Run Vite and Fastify with file watching after generating the client. Ctrl+C stops both. |
| `npm run build` / `npm start` | Compile the API and web app, then serve the compiled output. |

`revty_production` is reserved for a separately authorized future environment. No production URL, instance, pgAdmin entry or initialization command is supplied.

## Verify locally

With the local cluster and test database initialized, run

```bash
npm run build
npm run typecheck
npx playwright install chromium --only-shell
npm test
npm audit
```

`npm run test:engine` runs the calculation checks without a database. `npm run test:api` runs those checks plus database integration tests. `npm run test:browser` runs compiled browser journeys. **The API and browser suites each reset revty_test.** Never keep valued work there. Rebuild before browser testing changed code. See [testing](docs/TESTING.md) for expected results and troubleshooting.

## Troubleshooting

- **Ports in use.** Defaults are app 4317, Vite's API 4318, tests 4397, PostgreSQL 55439 and pgAdmin 5050. Adjust `.env`. Change both APP_PORT and APP_ORIGIN together. A database port change requires DB_PORT and both database URLs to match. Stop native PostgreSQL first. Never point at an existing server.
- **Database not ready.** Check `.local/postgres.log` or `docker compose logs db`. Check PG_BIN and the active stack. Run both initialization commands. A new password in the file cannot change an existing database password.
- **Refused target or local marker.** Restore the matching private configuration and verify environment variables inherited by the terminal. Do not bypass the guard or adopt another database.
- **Sign-in or invitation fails.** Use the exact APP_ORIGIN and matching email. Ask for a replacement invitation if expired. Wait one minute after throttling. Inactive partners require reactivation and a fresh login.
- **Missing client, static files or browser.** Run the build and Chromium install commands above. Linux may require browser system libraries. Check `docker compose logs app` for container startup failures.
- **PowerShell policy.** Use `npm.cmd` and `npx.cmd`. No machine-wide policy changes are needed.
