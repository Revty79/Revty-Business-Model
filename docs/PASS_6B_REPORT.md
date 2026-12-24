# Revty 0.6.2 · Pass 6B completion report

24 December 2026 · Native Windows · local PostgreSQL · starting commit `023b6ebdd5efd57df300e74df136fafb601ffd40`

## What changed

**Ideas & Decisions** connects named suggestions, collaborative proposals, voluntary ballots, independent decisions and follow-up work. It uses existing authentication, members, tasks, messaging, notifications and audit infrastructure. Dashboard, profile, management, task, instruction and discussion links lead into the new area. All 22 milestones remain in the [master plan](MASTER_DEVELOPMENT_PLAN.md). Pass 6C remains unstarted.

### Submission and collaboration

- Every active partner can save private drafts or publish a [suggestion](PARTNER_SUGGESTIONS.md) with a title and description. The original author can clarify, revise, withdraw or convert a pending suggestion. Similar ideas can be linked without losing attribution.
- A [proposal](BUSINESS_PROPOSALS.md) can begin independently or from a suggestion, a task or training. Management maintains 16 starter categories and 12 starter templates plus custom entries. Historical versions retain their wording. Published invitations require consent. Editors use optimistic version checks. A canonical team thread supports questions, alternatives, replies, feedback and normal message reporting.
- Use the register to filter decisions and follow prior versions, recommendations, corrections and outcomes. Reports and private management notes have a separate access boundary. Factual alerts respect preferences and accepted coordination duties. There are no promotional reminders.

### Estimates, voting and authority

- The estimate uses integer cents. Monthly net equals additional revenue plus savings less new operating expense. Annual net is twelve times monthly. Year one deducts initial cost once. Simple payback divides initial cost by positive monthly net and rounds half up to hundredths of a month. Unknowns remain missing, negative results remain visible and partner hours stay separate. The supplied example produced $1,500 monthly, $18,000 annual, $13,000 first year and 3.33 months.
- [Advisory votes](ADVISORY_VOTING.md) lock the exact revision, schedule and choices. Opening eligibility uses database-recorded membership changes, including missed openings. Active members have one replaceable vote each under the same rules. Server timing, per-selection versions, a composite key and serialized reconciliation protect simultaneous requests. Closing seals counts. Abstention and absence have distinct denominators. A cancelled ballot has no published result. Replacing a deadline requires explained cancellation and a new ballot.
- Individual votes stay out of team views, general audit, alerts and ordinary inspection. A voter can see their own selection while open. This is application confidentiality. Privileged raw database access or small-group inference can reveal choices. No cryptographic anonymity is claimed.
- Only the owner records a reasoned [decision](BUSINESS_DECISIONS.md), with conditions and review date as needed. Approval can be staged or limited. A contrary decision and a decision without voting are both supported. Neither voting nor approval moves funds or changes the model.
- Approved plans support consent, work requirements, milestones and follow-up. Management can confirm a link or generate one chain of unassigned voluntary drafts. Publish prerequisites first. Plan revisions preserve generated work. The record retains unsuccessful outcomes and discontinuation alongside successful and inconclusive observations. Reports are manual, separate from verified accounts.
- No points, rewards, mandatory voting, weight changes, personal scores or preferential scheduling were introduced. Tests compared counts for simulations, revisions, work sessions, activities, clock events, shifts, assignments and learning records through the workflow. No automatic work, financial posting or qualification grant occurred. The two Pass 6A review items received eligibility-aware alternative filtering and an inactive-original reopening test.

## Database and preservation checks

1. Applied [decisions](../apps/api/prisma/migrations/20261224070000_decisions/migration.sql) to a populated, isolated Pass 6A **revty_test** before running reset-based suites. Compared sorted full-row JSON for 63 existing tables, membership history and monthly participation plus local configuration. Existing values matched. Evidence included 10 users and memberships, eight simulations and revisions, 82 sessions, 213 clock events, 51 shifts, 49 assignments, 12 attendance links, 59 messages, 42 tasks, 23 dependencies, 40 learning items, 41 revisions, 21 learning records and 134 audit events.
2. The initial comparison helper referenced a new table too early. It stopped before migration and ran again with the original table set. An initial API run had six failures because some profile join timestamps were seven hours ahead in this local setup. The follow-up [membership-clock migration](../apps/api/prisma/migrations/20261224071000_membership_clock/migration.sql) records arrivals independently without changing profile data. The isolated populated schema upgrade test applies both migrations, including the follow-up. The late-member test uses a deliberately backdated profile.
3. With the old app stopped, deployed both additive migrations to **revty_development**. The same comparison passed with the existing account, membership, session and audit history intact. No development reset or seed. No production or home server connection. The new schema adds ten tables and nine inspection views. See [storage controls](DATABASE_DESIGN.md).
4. The first demo count check found 11 cases. Added a standalone staged approval for inspection. The completed fictional fixture has 12 submissions over 119 days, 13 revisions, 51 team events, two open and four closed ballots, 45 tasks and 25 dependencies. Repeat seed and refused demo replacement preserved all 73 test tables. All 73 development tables matched before and after test reset, seed, repeat and refusal.
5. Queried all nine [inspection views](PGADMIN.md) with the test and development inspection accounts and the development editor. All were read-only and the ten raw tables were inaccessible. All four closed tallies reconciled with their roster sizes. A separate privileged aggregate comparison found zero choice-count mismatches. Checked SQL privileges and rows directly. No pgAdmin UI session was required or claimed.

## Verification

| Check | Result |
| --- | --- |
| TypeScript, Prisma generation, compiled API and Vite production build | Passed |
| Final `npm.cmd test` | Exit 0. 268 Vitest cases across 11 files plus 72 Chromium journeys. 340 ordinary tests total, preserving the prior 306. |
| Separate `npm.cmd run test:engine` | Exit 0. 40 tests including 10,000 seeded randomized cases. Engine, rules, examples, month logic and existing financial tests unchanged from Pass 6A. |
| Browser coverage | 360, 390, 430, 768, 1024 and 1440 CSS pixels. Suggestion, search and linked discussion at every width. Mobile estimate, voting, early close and independent owner decline. Selected automated accessibility checks and visual review of light and dark layouts. |
| Native development startup | HTTP 200, initialized non-demo state, v0.6.2 sign-in, no page errors. Unauthenticated message access returned 401 with no-store. |
| Dependency check | `npm.cmd audit --audit-level=moderate` reported zero known vulnerabilities. |

After the eligibility correction the intermediate API run passed 260 cases. An expanded run then passed 266 and 71 of 72 browser journeys. The last journey timed out selecting the owner dropdown by its label. The accessibility tree showed a named combobox. Selecting that role directly and rerunning the full suite resolved the timeout. A separate type check caught an overly narrow task-reference helper in new tests, fixed before the final run. The PostgreSQL driver emitted a concurrent-query deprecation warning during the suite. It did not change the exit code. Recheck the adapter before a future major driver upgrade.

The two-account Chromium demonstration checked the cabinet discussion, independent owner view, changed partner selection, hidden in-progress totals, draft privacy and refusal of a concurrent migration under the demo lock. A second run also created a plan via the UI, accepted coordination, generated two voluntary draft tasks, verified their dependency and confirmed their IDs remained hidden from the partner.

## Windows evaluation

1. In PowerShell, open `D:\Revty Business Model`. On this migrated workspace use `npm.cmd run local:start` if stopped. Sign in at [local Revty](http://127.0.0.1:4317). For another checkout use the [upgrade instructions](../README.md). No Docker dependency.
2. Stop other test runs. In another terminal use `npm.cmd run demo`. Confirm **DEMO revty_test** only when ready to replace disposable test records. Sign in with the temporary fictional accounts shown locally at [Summit Studio](http://127.0.0.1:4397) in separate browser profiles. Keep the terminal open. Ctrl+C stops the demo.
3. As a regular partner save a suggestion, confirm draft privacy from another profile, submit it and open its thread. Convert to a proposal, invite another partner and compare revisions. Check the sample projection and a loss.
4. Open **Decisions → Replace the drying cabinet**. Follow the partner discussion about filters, revised expense, 5 support, 1 oppose, 1 abstention and 1 nonparticipant, owner approval, three dependent tasks and the fictional $520 monthly result against $550 expected.
5. Change a selection on **Combine packaging orders**. Check another profile sees only its own selection. Review the tied handover, zero-turnout sample sleeves, declined pocket prints and discontinued evening service. Inspect the inconclusive returns shelf trial too.
6. As management open **Reuse display frames**. Prepare a plan, obtain consent and confirm draft creation. Publish prerequisites in order through Tasks. Review the generated links, progress updates, failed outcomes and private notes from the appropriate roles.

## Limits and next-pass assessment

Intended for a small local pilot. Histories are read together. Authorization is server-side. A report preserves original material with a recorded disposition, without automatic quarantine. Template guidance is textual. Draft preservation uses explicit saves and limited navigation warnings. Coediting is versioned and asynchronous. Previously generated tasks require manual adjustment after a plan revision. No live financial verification, public hosting, production acceptance, external penetration testing or owner usability acceptance is claimed. See [open questions](OPEN_QUESTIONS.md).

Pass 6B is ready for owner evaluation. The tested version provides a baseline for separately authorized Pass 6C planning. The active control remains 10/20/70. No configuration, annual surplus work or deployment was started.

## Changed files

- API and schema (15) — `apps/api/package.json`, `apps/api/prisma/migrations/20261224070000_decisions/migration.sql`, `apps/api/prisma/migrations/20261224071000_membership_clock/migration.sql`, `apps/api/prisma/schema.prisma`, `apps/api/src/ideas/actions.ts`, `apps/api/src/ideas/ballots.ts`, `apps/api/src/ideas/fixtures.ts`, `apps/api/src/ideas/plans.ts`, `apps/api/src/ideas/store.ts`, `apps/api/src/messages/read.ts`, `apps/api/src/seed.ts`, `apps/api/src/tasks/actions.ts`, `apps/api/src/time/actions.ts`, `apps/api/src/time/core.ts`, `apps/api/src/time/routes.ts`.
- Web app (18) — `apps/web/package.json`, `apps/web/src/Dashboard.tsx`, `apps/web/src/Manage.tsx`, `apps/web/src/ideas/Detail.tsx`, `apps/web/src/ideas/Editor.tsx`, `apps/web/src/ideas/Ideas.tsx`, `apps/web/src/ideas/Plan.tsx`, `apps/web/src/ideas/Votes.tsx`, `apps/web/src/ideas/common.tsx`, `apps/web/src/ideas/ideas.css`, `apps/web/src/main.tsx`, `apps/web/src/messages/Thread.tsx`, `apps/web/src/partners/Profile.tsx`, `apps/web/src/tasks/Detail.tsx`, `apps/web/src/tasks/common.tsx`, `apps/web/src/time/Clock.tsx`, `apps/web/src/time/Time.tsx`, `apps/web/src/training/Learning.tsx`.
- Shared code (6) — `packages/shared/ideas.ts`, `packages/shared/index.ts`, `packages/shared/learning.ts`, `packages/shared/messages.ts`, `packages/shared/package.json`, `packages/shared/time.ts`.
- Tests (6) — `tests/api.test.ts`, `tests/ideas-api.ts`, `tests/ideas.test.ts`, `tests/learning-api.ts`, `tests/upgrade.test.ts`, `tests/workspace.spec.ts`.
- Documentation (21) — `docs/ADVISORY_VOTING.md`, `docs/ARCHITECTURE.md`, `docs/BASELINE_MODEL_REVIEW.md`, `docs/BUSINESS_DECISIONS.md`, `docs/BUSINESS_MODEL_SPECIFICATION.md`, `docs/BUSINESS_PROPOSALS.md`, `docs/CHANGELOG.md`, `docs/DATABASE_DESIGN.md`, `docs/DECISION_LOG.md`, `docs/FOUNDATIONAL_BUSINESS_PRINCIPLES.md`, `docs/KNOWLEDGE_BASE.md`, `docs/MASTER_DEVELOPMENT_PLAN.md`, `docs/MESSAGING_PRIVACY.md`, `docs/OPEN_QUESTIONS.md`, `docs/PARTNER_SUGGESTIONS.md`, `docs/PASS_6B_REPORT.md`, `docs/PGADMIN.md`, `docs/SECURITY.md`, `docs/TASK_MANAGEMENT.md`, `docs/TEAM_MESSAGING.md`, `docs/TESTING.md`.
- Setup and release (4) — `README.md`, `infrastructure/manage.ts`, `package-lock.json`, `package.json`.
