# Revty 0.6.0 · Pass 6 completion report

**Ready for local owner review · 23 December 2026**

All 269 ordinary checks and the existing 10,000 randomized financial cases passed. The native development upgrade preserved existing data. The previous synchronized revision was `21e8df94b9f35809a5ca2208eae46bf742f7da13`. Pass 6A remains outside this release.

## 1. Implementation summary

Tasks brings assignments, voluntary opportunities, shared work, checklists, recurrence, dependencies, delays, contributions, handovers and verification into the existing app. Home, Schedule, Time, Partners, Messages and notifications link to Tasks. The permanent [business principle](BUSINESS_MODEL_SPECIFICATION.md) protects accepted time and equal participation.

## 2. Changed files

64 paths in this release. For the exact list use `git diff --name-only 21e8df94b9f35809a5ca2208eae46bf742f7da13 HEAD` at this release.

| Area | Files |
| --- | --- |
| Release | README.md, package.json, package-lock.json and the API, web and shared workspace manifests |
| Storage | apps/api/prisma/schema.prisma, the seventh migration, infrastructure/manage.ts |
| Server under apps/api/src | tasks/actions.ts, creation.ts, fixtures.ts, handover.ts and store.ts, plus messages/read.ts, schedule/management.ts, seed.ts and time/actions.ts, core.ts and routes.ts |
| Client under apps/web/src | tasks/Tasks.tsx, Detail.tsx, Editor.tsx, common.tsx and tasks.css, plus Dashboard, main, messages/Bubble and Thread, partners/Profile, schedule/Editor and base, time/Clock and Time |
| packages/shared | index.ts, messages.ts, tasks.ts and time.ts |
| tests | api.test.ts, tasks-api.ts, tasks.test.ts, upgrade.test.ts and workspace.spec.ts |
| docs | This report, four task guides, master plan, specification, architecture, database design, security, testing, pgAdmin, decisions, open questions, changelog, scheduling, shift management, shift time integration, timekeeping, team messaging and messaging privacy |

## 3. Database migrations

[20261223060000_tasks](../apps/api/prisma/migrations/20261223060000_tasks/migration.sql) adds Task, TaskTemplate, TaskAssignment, TaskItem, TaskDependency, TaskRecord, TaskEvent, TaskMessage and TaskSetting. Stable membership and occurrence references retain historical attribution. Indexes, constraints, transaction checks and protected records prevent contradictory writes. No existing activity or summary was converted. See [database design and recovery](DATABASE_DESIGN.md).

## 4. Tasks and assignments

Management publishes assignments, per-person copies, one shared result, ongoing work or voluntary openings. The first selected person is primary. Claims check active membership, applicable roster, opening, conflicts, capacity and saved version. Required steps gate completion. Optional steps remain optional. Overdue is independent of blockage. Library templates and calendar rules support bounded extension. Existing completed work survives edits. See [Task management](TASK_MANAGEMENT.md).

## 5. Dependencies

Every requirement is a stored edge. Parallel branches can finish independently. Final verification must be complete before downstream readiness. Reopening recomputes unfinished work and flags completed descendants without erasing results. Cancellation stays unsatisfied. Management can add a replacement and remove the old link or record an explained waiver. Recurring edges match one predecessor per business date. See [Prerequisites and delays](TASK_DEPENDENCIES.md).

## 6. Cycle prevention

The normal serialized command transaction checks the current graph and proposed edge, including indirect paths, duplicate edges, self-links and business scope. A PostgreSQL insert trigger also checks reachability under a transaction advisory lock. Concurrent opposite links produced one success and one conflict. Simultaneous last-place claims and competing review submissions also produced one success each.

## 7. Operational blockage

Multiple reported obstacles remain independent of automatic waits. Each retains its reporter, cause, explanation, assistance and resolution. The task links to alternative work and lets the partner privately explain when none is available. Management can inspect category counts, repeated causes, handovers, contributions, verification outcomes and elapsed delays. Overlapping waits can exceed elapsed calendar time when summed. Neither estimates nor delays determine recorded hours. See [Accountability](TASK_ACCOUNTABILITY.md).

## 8. Shifts and timekeeping

Duties attach during shift creation or on existing occurrences. Claims, releases, exchanges and cancellations reconcile outstanding work and preserve contributions. [Handovers](TASK_HANDOVERS.md) keep the task identity and require acceptance before transfer. Only a separately authorized discussion post shares the link. A contribution can add an activity to an existing session. Clock-out stops first, then offers the editable summary, outstanding responsibilities, reasons and handover actions. No task command changes working duration, accepted participation or compensation.

## 9. Permission and privacy matrix

| Person | Operational access | Restrictions |
| --- | --- | --- |
| Owner | Management, templates, assignment, waivers, history, measurements and review | Cannot independently verify own submission or bypass chat admission |
| Manager | Same task management and operational review | Same independent review and conversation boundaries |
| Active partner | Published team work, own assigned actions, eligible claims, contributions, handovers and concerns | No management notes, drafts, private cases of others or administrative actions |
| Designated time reviewer | Existing time authority and ordinary partner task access | No extra task authority |
| Inactive or former | Historical attribution survives | No authenticated workspace access |
| Inspection and development editor | Approved operational views | No raw task tables, protected notes, private messages or task editing |

Task and chat permissions are checked separately. Treat published operational text as team-visible. Concern and no-alternative explanations are limited to management and the author. Independent review excludes the submitter and stays unresolved if no eligible management reviewer exists.

## 10. Database inspection verification

Verified directly in native PostgreSQL using revty_inspect on both local databases and revty_editor on development. All ten new [inspection views](PGADMIN.md) were readable and read-only, for 46 inspection views in total. No raw access to the nine task tables was granted to those logins. Checked sensitive column exclusions.

The restored test fixture produced 38 TaskList, 40 TaskAssignments, 11 ShiftTasks, 4 TaskChecklist, 20 TaskDependencies, 28 TaskContributors, 2 TaskObstacles, 1 TaskHandovers, 2 TaskVerification and 4 TaskCompletion rows. The guide query returned three required Aspen predecessors, two completed and materials open. Development had no task rows after migration. Desktop pgAdmin and optional Compose were not exercised in this pass.

## 11. Regression results

| Command | Observed result |
| --- | --- |
| `npm.cmd run typecheck` | Passed |
| `npm.cmd run build` | Prisma generation, API compilation and web production build passed |
| `npm.cmd test` | Exit 0. All nine Vitest files, 212 tests including the financial loop. All 58 Playwright journeys passed. |
| Ordinary cases | 211 Vitest plus 58 browser = 269. Retained 235, added 21 task API, six calendar and status, and seven browser cases. |
| `npm.cmd audit --audit-level=moderate` | Exit 0, zero reported vulnerabilities |
| Native startup | HTTP 200, v0.6.0 sign-in, no page errors. Unauthenticated time/tasks and messages returned 401 with no-store. |

Two earlier browser runs stopped after 51 successes. The new task test initially used a mismatched select label, then assumed a server-backed checkbox saved synchronously. Changed the locator and awaited the actual saved state. The next browser run and the full final run passed. An earlier PostgreSQL client warning about concurrent reads cleared after sequencing relation loads. No failed or skipped cases were counted as passes.

## 12. Financial calculations

The full suite and independent `npm.cmd run test:engine` passed the same 10,000 seeded cases. Count them once. The independent run passed 40 Vitest tests including the loop. The engine, rules, examples, month helper and both financial test files were unchanged from 0.5.1. No task count, estimate, idle period or status enters compensation.

## 13. Browser verification

Tested Chromium at 360, 390, 430, 768, 1024 and 1440 pixels. Each width created, checked, completed and viewed work on the board. The manager and partner journey exercised measurements, publication, claiming and reporting a blockage. Targeted accessibility checks ran on the task list at 390 and 1440. Reviewed mobile, dark and desktop screenshots.

Also exercised the guarded demo with an owner, manager and two partners. Verified the parallel Aspen delay, alternative work, resolving stock, completing the prerequisite, production becoming actionable without another session, generating the next 60 dates, independent review, a voluntary claim and a shift handover link. The completed Cedar workflow spanned eight shifts and multiple contributors. The demo lock refused a conflicting migration command.

## 14. Data preservation

Compared all 50 original tables, the membership history view, monthly participation and local configuration before and after the additive migration on a populated isolated 0.5.1 database and on development. All original values matched. The isolated baseline included ten accounts and memberships, eight simulations and revisions, 82 sessions and activities, 209 clock events, 45 shifts, 44 assignments, 12 shift-work links, nine rooms, 59 posts, two reports and 56 audit events. The rollback-only migration test also retained its earlier records and message.

Development received no reset or seed. After testing, restored only the disposable test fixture. Task creation dates spanned four calendar months on this reference date. The seed included 38 tasks, two templates, 65 task events and 121 total audit records. Repeating the seed and declining a demo replacement each left all 59 test tables identical. All 59 development tables also matched across the test reset, seed, repeat and refusal. No production or home server access occurred.

## 15. Known limitations and defaults

- Calendar generation is manual in windows of up to 60 dates. Recurring links require unambiguous same-date matches. Publish upstream dates first. For a different date alignment, create explicit occurrence links.
- Reopening a cancelled shift does not revive cancelled duties. Review and replace them explicitly. Clock-out recaps use current outstanding records and saved session activities. Save summary edits before navigating away.
- Published responsibilities are visible across the active business. Automatic completion is the default. Independent review excludes the submitting person. Optional opportunity notices are configurable. Deadline warnings use one hour. See [open policy questions](OPEN_QUESTIONS.md).
- The workspace loads visible operational history together. Large-history performance, physical devices, full accessibility conformance, other browsers and hosted deployment remain unverified. This is a local proof of concept.

## 16. Start on Windows

From PowerShell in the installed workspace, run

```powershell
Set-Location -LiteralPath 'D:\Revty Business Model'
npm.cmd run local:start
```

Leave it open and sign in at [Revty](http://127.0.0.1:4317). If the server is already running, open the link directly. For another installation follow the [README upgrade steps](../README.md) before starting.

## 17. Demonstration

In a second terminal in the same directory run `npm.cmd run demo`. Confirm **DEMO revty_test** only to replace disposable test records. Visit [Summit Studio](http://127.0.0.1:4397), check the fictional banner and use the temporary accounts printed there. Use separate browser profiles for different people. Stop with Ctrl+C before tests. No passwords or database files are part of this release.

## 18. Recommended manual review

1. As owner, open Blocked Tasks and trace Aspen production to materials. Inspect the alternate display accomplishment and the completed Cedar chain.
2. Resolve the materials report with an explanation. Complete the materials task and confirm that production is ready. Reopen the prerequisite and inspect the wait again.
3. Create a shared responsibility with a required and optional step, name two partners, request help and have each person record a contribution. Complete once.
4. As a partner, claim Restock the welcome desk. Report a second obstacle and try other work. Offer a handover, request clarification and accept in the other profile.
5. Review the gallery signs, inspect a prior partner’s history, and compare the management metrics with the inspection views. Try an independent submission by the owner and verify with a different manager.
6. During an existing demo session complete work and record an additional accomplishment. Clock out with something unfinished. Confirm the stopped time, review the editable summary and use the existing time review workflow.

## 19. Screenshots

Local only under `.local/screenshots/`. Open `tasks-390.png` and `tasks-1440.png` for checklist controls, `demo6-owner.png` for the owner view, `demo6-flow.png` for parallel dependencies, `demo6-dark.png` for the phone dashboard and `demo6-handover.png` for the shift handover. Generated images stay outside version control.

## 20. Readiness for Pass 6A

The local release is ready for owner evaluation. Stable task and template IDs provide future reference points. The expanded roadmap remains intact. Pass 6A has not started and requires separate authorization. There was no deployment.
