# Architecture

Revty is a single-business, same-origin application. The browser renders React pages. Fastify validates inputs, resolves the session, applies authorization and coordinates PostgreSQL writes through Prisma. No other project, identity provider, payment service or mail account is required.

## Repository map

| Path | Responsibility |
| --- | --- |
| `apps/web` | React Router views, accessible forms, Tailwind and component styles, local font and SVG artwork. |
| `apps/api/src` | Fastify routes, validation, session and audit helpers, server, owner-key and seed commands. |
| `apps/api/prisma` | Schema and ordered SQL migrations. Generated client goes into ignored `apps/api/generated`. |
| `packages/shared` | TypeScript view contracts, role labels, app version, fixed and configurable model rules, pure financial engines and fictional examples. No server configuration. |
| `tests` | Independent arithmetic tests, randomized cases, real PostgreSQL API tests and browser journeys. |
| `infrastructure` | Dockerfile, local setup, native database and isolated test runners. |
| `docs` | Decisions, rules, test results, plan and open questions. |

One npm workspace lockfile coordinates dependencies. Keep shared interfaces small. API authorization never relies on TypeScript, URL visibility or the displayed role. The financial engine has no database, network, clock or React dependencies.

## Runtime

- Production build output uses `dist/apps/api/src/server.js` plus `apps/web/dist`. Fastify serves static assets, React Router history fallback for HTML requests and JSON at `/api/*`. Start from the repository root.
- Development uses Vite on port 4317 forwarding `/api` to Fastify on 4318. Keep the configured browser origin exact. Vite reads port values independently of the API environment to keep production React builds reproducible.
- Native development uses PostgreSQL on 127.0.0.1 port 55439. The optional Compose stack maps the same loopback ports to a private service network with a PostgreSQL 18 named volume and a non-root Node application. It applies migrations on app startup. The native and container data directories are independent.
- Within a process, application state lives in PostgreSQL except in-memory request throttling. The browser retains only the appearance preference in local storage and a session cookie. It reloads membership after writes, when focused and every minute while visible. Every protected request loads the live role and status.
- Mutations run with a short PostgreSQL transaction and a transaction-scoped advisory lock shared by Revty writes. The server rechecks authority inside the lock. This deliberately serializes a small proof-of-concept workload, including setup and acceptance, and commits audit events with their actions. Revisit contention before higher-volume modules.

## Simulator

The owner route `/simulator` loads separately. Drafts stay in React memory. The editor converts typed hours and extra minutes to integer minutes. The shared schema validates entries before the browser calculates the live preview. Formatting, accessible chart labels and presentation stay in the browser. See [engine details](FINANCIAL_ENGINE.md).

Fastify applies the live owner guard and business scope to each route under `/api/simulations`. GET lists headers. GET `/:id` returns the stored snapshot and supports an optional `revision` query. Comparison reads two snapshots. POST accepts strict scenario inputs, plus an ID and expected revision for updates. The server validates and computes independently, then writes the header, new snapshot and audit event together. The save body limit is 1 MiB. POST `/:id/copy` copies the selected revision under a new ID. POST `/:id/archive` changes archive status. Stale writes receive HTTP 409. The latest editable revision can be renamed by saving its changed name.

Simulation entry IDs are local to a revision. Only the scenario business and author refer to operational identity. Future engines must retain access to earlier version rules and stored snapshots. Opening a snapshot shows its stored results. A new save uses the current engine.

## Working partners

React routes under `/partners` cover the directory, profile by user ID, invitations and recommendations. The shell loads a minimal roster. Individual details, invitation metadata and recommendations use scoped API responses. `/profile` edits the signed-in person. `/join` handles a private link or manually entered code. Protected writes acquire the existing advisory lock before checking the live actor.

- [Partner routes](../apps/api/src/partners.ts) handle directory, profile, review, recommendations, positions, roles and lifecycle. User.status remains the single access state for this single-membership workspace. A read-only projection joins existing events to membership. Reasons are separate.
- [Invitation routes](../apps/api/src/invitations.ts) authorize invitations and link rotation. POST preview verifies a token. Acceptance rechecks the invitation and normalized email, then creates the user, profile, membership, review, audit events and session together. The browser never assigns the accepted role.
- [Shared contracts](../packages/shared/partners.ts) specify model and explanation versions and authority helpers. The [calendar helper](../packages/shared/month.ts) provides UI warnings only.
- The local demo uses the test database, its own cookie name and port, a visible label, and the management lock. This prevents concurrent resets by the normal test runner. Use separate browser profiles when testing multiple people. Loopback ports are not independent cookie domains.

## Timekeeping

- [Clock and review commands](../apps/api/src/time/actions.ts) use strict, action-specific payloads at POST `/api/time`. The server reloads membership inside the existing transaction lock. Command IDs, expected versions and decision step counts protect against duplicate and stale writes. [Clock logic](../apps/api/src/time/core.ts) uses server instants and stops lost-access sessions inside the membership transaction.
- [The read endpoint](../apps/api/src/time/routes.ts) rechecks access and returns the person’s history, authorized reviews, team-visible records and personal notifications. Visible clients check every 15 seconds, on focus and reconnect. A session-specific revision signal avoids resending unchanged records. A server sweep checks thresholds every minute. Opening the application and clock actions catch up after downtime. Persistent unique event keys prevent duplicate alerts.
- [React views](../apps/web/src/time/Time.tsx) show server time advanced locally with a monotonic timer. The [shared calendar](../packages/shared/time.ts) uses Temporal for explicit business-local boundaries. Work dates and the review queue are separate from simulated months. The authenticated snapshot is sized for one small local team. Pagination and incremental history loading should precede high-volume use.
- ShiftWork links an actual session to at most one assignment. Later assigned tasks can reference activity IDs. A future period lock must gate proposed changes at submission and again at acceptance across every affected month, preserving the immutable request and decision trail.

## Next boundaries

Future financial periods and closing corrections require separate records and authorization. Follow the [specification](BUSINESS_MODEL_SPECIFICATION.md) and [open questions](OPEN_QUESTIONS.md). Future Ubuntu/Caddy integration, proxy trust, TLS and backup testing require separate work and authorization.

## Scheduling

The [schedule workspace](../apps/web/src/schedule/Schedule.tsx) and the Home clock use the same session-checked snapshot. GET `/api/time` includes a role-filtered schedule, current policy and authorized links. A POST carries a unique key, action `schedule` and a strictly validated command. Clock actions use the same authorization boundary. The server computes time, loads current memberships, enforces policy and records changes under the existing transaction lock. No optimistic claim becomes a commitment before commit.

- [Shared rules](../packages/shared/schedule.ts) cover local recurrence, coverage, availability, time comparisons and booking checks. [Management](../apps/api/src/schedule/management.ts) validates future dates, category activity, staffing and scope before applying a batch.
- [Actions](../apps/api/src/schedule/actions.ts) handle voluntary consent and revalidate both parties before an atomic swap. [Storage](../apps/api/src/schedule/store.ts) separates change snapshots from public audit metadata. Releases and access changes preserve history.
- [Clock integration](../apps/api/src/schedule/clock.ts) uses the existing minute sweep and persistent notification keys. A private explanation stays separate from the accepted work summary. Sessions remain the only input to participation.
- The owner reviews each additional 60-date generation window. All role-visible history is loaded together, with incremental rendering of shift cards. Large multi-year datasets will need server-side range queries. No background message service, financial integration or external scheduler is required.

## Internal messaging in 0.5.1

[The Messages workspace](../apps/web/src/messages/Messages.tsx) loads on demand. [Shared types](../packages/shared/messages.ts) describe rooms, pages, reports and alerts. The [connection provider](../apps/web/src/messages/state.tsx) is scoped to the signed-in workspace. It shares account and clock providers but has its own state. A chat command cannot dispatch time, schedule or financial actions.

- [Routes](../apps/api/src/messages/routes.ts) use authenticated same-origin POSTs. Search terms stay out of URLs. The viewer header or command identity must match the session. [Access](../apps/api/src/messages/access.ts) derives eligibility from the current business, active membership, private membership intervals and the exact occurrence. Group exits and succession run in the same transaction as account suspension.
- [Commands](../apps/api/src/messages/actions.ts) take the existing single-business transaction lock, recheck eligibility and use per-user UUIDs plus a command digest. Successful replays return the prior room only after current authorization. Changed payloads under an old key fail. Delivery, evidence, notices and audit writes commit together. Versions protect edits and decisions.
- [Reads](../apps/api/src/messages/read.ts) use PostgreSQL sequence order. The visible client checks every four seconds in Messages, every 15 seconds for the badge elsewhere and again on focus or reconnect. A session-bound digest of the command watermark and audit count detects changes. Unchanged responses carry only identity, server time and revision. The dashboard requests a count without previews. Changed inboxes hydrate authorized summaries. The active thread requests up to 30 posts plus pins, using a fixed cursor for older reading. Returning to latest retrieves the tail and missed intermediate pages remain accessible.
- This approach reuses HTTP sessions, transactions and the local server without a separate connection broker. It trades instant display for a small polling delay. A change elsewhere can invalidate the digest. The inbox evaluates rooms and rosters together and substring search can scan eligible text. The moderation queue loads eligible cases together. For larger teams measure lock contention, invalidations, roster cost and search before scaling. No third-party service is required.

[Individual attendance](../packages/shared/schedule.ts) is a pure projection of linked sessions, assignment decisions, policy and server time. It shares no state transitions with messaging.

## Task coordination in 0.6.0

The Tasks route and Home clock use the existing TimeProvider. Revision polling refreshes authenticated data. GET `/api/time` projects published responsibilities to active business members and filters private fields and cases. Management also receives drafts and templates. POST `/api/time` accepts a strictly parsed task command with the current viewer and a unique command key. Updates include a version. The service reloads business membership and checks authority, availability, eligibility, workflow and version in the normal serialized write transaction.

- [Shared rules](../packages/shared/tasks.ts) provide the editor contract, progress, status, dependency traversal and calendar generation. The server rechecks the same contract and uses stored people and edges.
- [Task actions](../apps/api/src/tasks/actions.ts) coordinate decisions, work and reviews. [Creation](../apps/api/src/tasks/creation.ts) materializes series and reconciles membership and shift changes. [Storage](../apps/api/src/tasks/store.ts) projects views, checks capacity, records immutable history and updates waiting intervals, review flags and alerts. [Handovers](../apps/api/src/tasks/handover.ts) validate acceptance and conversation access separately.
- A contribution can reference a completed activity on an existing open clock. Only timekeeping changes session state. The compensation engine receives no task inputs. A linked chat post carries a navigable task identifier and no authority to mutate it.
- The initial design loads visible history in one workspace. It targets the local proof of concept. Measure growth and page older records before expanding usage. Stable task and template identifiers can support future references. No knowledge base is included.

## Learning and eligibility in 0.6.1

The [shared definitions](../packages/shared/learning.ts) validate structured materials and requirements. The [training service](../apps/api/src/training/actions.ts) uses existing authenticated time commands, replay keys, database serialization, audit events and in-app notices. It shares the work clock. The [read projection](../apps/api/src/training/review.ts) removes answer keys, personal browsing and unauthorized content before sending data. Search operates over those permitted records. The [web workspace](../apps/web/src/training/Training.tsx) serves learners and reviewers from the same current snapshot.

The [eligibility evaluator](../apps/api/src/training/eligibility.ts) checks applicable assignments, positions and dates in each write transaction. Recurring work uses the occurrence window. The minute sweep and full reads check expiring evidence and coverage even when no learner is on screen. A separate [restoration routine](../apps/api/src/training/restore.ts) previews and applies choices inside the existing shift command. This architecture targets a small local team. Larger libraries will require paged, permission-aware queries and measured load testing.

## Ideas & Decisions in 0.6.2

The lazy [workspace](../apps/web/src/ideas/Ideas.tsx) shares the authenticated time provider and revision polling. [Strict commands](../apps/api/src/ideas/actions.ts) recheck identity, membership, authority, current version and references inside the same PostgreSQL transaction lock used for account changes. Storage, transitions, [ballots](../apps/api/src/ideas/ballots.ts) and [plans](../apps/api/src/ideas/plans.ts) are separate modules. Read projections load published content or the author's own drafts, allowed management history, visible task IDs, counts and at most the caller's own active selection. Full authorized histories load together at pilot scale.

One canonical Idea room per submission uses normal chat access, reply delivery and moderation. Task generation reuses draft creation, eligibility checks and dependency evaluation. Authoritative publishing remains in Tasks. Announcements use existing personal notices. No vote payload enters general audit. A server sweep plus request-time reconciliation handles deadlines and downtime. The [shared calculator](../packages/shared/ideas.ts) reuses amount parsing and integer cents without changing the active engine.

## Financial experiments in 0.6.3

The browser and server import pure [monthly](../packages/shared/allocation.ts) and [annual](../packages/shared/annual.ts) functions. They share cent and remainder utilities with the original engine. Inputs use strict schemas. The browser previews changes. The server independently verifies references and derives every new result before writing. Reading an edition returns its stored result.

The existing simulation API retains original revisions and now supports an inline allocation and source for revised months. [Experiment routes](../apps/api/src/experiments.ts) handle model and year libraries, publication projections, saves and archival. The transaction performs role validation, business-scoped reference checks, revision checks, insert and audit together. Old model IDs never resolve to a newer edition. The small local libraries return full snapshots. Revisit pagination before expanding beyond local experiments.

The Prisma PostgreSQL adapter queues raw reads and writes on each interactive transaction's connection. This avoids overlap between sibling relation queries. Separate pool clients and separate transactions remain independent. Recheck this adapter at the next driver upgrade.

## Pass 7 · recorded activity

Financials loads separately from Simulator. [Contracts and history projection](../packages/shared/ledger.ts), [field definitions](../packages/shared/ledger-fields.ts) and [statement calculations](../packages/shared/statement.ts) serve the dedicated [workspace](../apps/web/src/ledger/Financials.tsx). The only allocation call is to the established monthly aggregate allocator. Operating entries do not write to Experiment, Edition, Simulation, participation or compensation.

GET /api/ledger returns session-filtered metadata, authorized projections and daily aggregate review counts. POST /api/ledger accepts a bounded structured command, viewer header and optional attachment. [Posting](../apps/api/src/ledger/post.ts) replays source events under the standard transaction lock. It determines both accounts and checks the dated balance sequence. [Routes](../apps/api/src/ledger/routes.ts) recheck session status before persistence. GET /api/ledger/files/:id independently checks the current projection. Details and limitations are in the [ledger guide](FINANCIAL_LEDGER.md).

The proof of concept loads one business's history on demand. The UI reconstructs statements using the same exact primitives. Review scaling, pagination, per-period materialization, storage quotas and least-privilege migration roles before expanding beyond a small local pilot.
