# Pass 4 delivery · Revty Business Model 0.4.0

**22 December 2026 · Native Windows · Financial engine 1.0.0**

[Start using timekeeping](TIMEKEEPING.md) · [Review and corrections](TIME_REVIEW_AND_CORRECTIONS.md) · [Participation](PARTICIPATION_CALCULATIONS.md) · [Inspect the database](PGADMIN.md#inspect-timekeeping)

## 1. Implementation summary

Home now has a server-backed clock with personal pauses, one activity checklist and an editable clock-out summary. Clock-out stops the session first. Missing summaries remain recoverable. Time includes a personal dashboard, range history, live team activity, independent review, corrections, voids, confidential concerns, category management and persistent notifications. Confirmed and projected shares remain separate from hypothetical simulations. No real payroll or distributions occur.

## 2. Changed files

| Area | Files |
| --- | --- |
| Release | `package.json`, `package-lock.json`, `apps/api/package.json`, `apps/web/package.json`, `packages/shared/package.json` |
| Data and inspection | `apps/api/prisma/schema.prisma`, [migration](../apps/api/prisma/migrations/20261222030000_timekeeping/migration.sql), `infrastructure/manage.ts` |
| API | Under `apps/api/src` — `app.ts`, `partners.ts`, `fixtures.ts`, `seed.ts` and `time/{core,actions,routes,fixtures}.ts` |
| Shared | `packages/shared/index.ts` and `packages/shared/time.ts` |
| Web | Under `apps/web/src` — `api.ts`, `main.tsx`, `Dashboard.tsx`, `Manage.tsx`, `partners/Profile.tsx`, `time/{Clock,EntryForm,Record,Time,TimeSettings,state}.tsx` and `time/time.css` |
| Tests | Under `tests` — `api.test.ts`, `time-api.ts`, `time.test.ts`, `upgrade.test.ts`, `workspace.spec.ts` |
| Guides | [README](../README.md), [Timekeeping](TIMEKEEPING.md), [Reviews](TIME_REVIEW_AND_CORRECTIONS.md), [Participation](PARTICIPATION_CALCULATIONS.md), [Partners](PARTNER_MANAGEMENT.md), [pgAdmin](PGADMIN.md), [Testing](TESTING.md) and this report |
| Project records | [Plan](MASTER_DEVELOPMENT_PLAN.md), [business principles](BUSINESS_MODEL_SPECIFICATION.md), [architecture](ARCHITECTURE.md), [database](DATABASE_DESIGN.md), [security](SECURITY.md), [decisions](DECISION_LOG.md), [open questions](OPEN_QUESTIONS.md) and [changelog](CHANGELOG.md) |

The local branch incorporated remote planning commits `9d8d235`, `11debb2` and `3542f6d` before publication. All 27 added lines across the plan, decision log and changelog were compared with the remote versions and preserved alongside the local Pass 4 edits. The ten future features remain planning items only.

## 3. Database migration

The additive migration `20261222030000_timekeeping` adds twelve tables, eight default categories and PostgreSQL’s btree_gist extension. Separate records capture clock events, current effective work, activity labels, requests, decisions, concern messages, permissions, settings, notices and command IDs. See [schema and recovery notes](DATABASE_DESIGN.md#pass-4-additive-upgrade). Immutable events and request snapshots preserve raw intervals, pauses and decision history. Only the guarded test seed populates demonstration time.

## 4. Roles

| Action | Owner | Manager | Regular partner |
| --- | --- | --- | --- |
| Operate clock, edit activities, finish summary | Own | Own | Own |
| Inspect team work, flag accepted time | Yes | Yes | Yes |
| Submit manual work or request a correction or void | Own and others | Own and regular partners | Own |
| Independently review another person | Eligible requests | Eligible requests including owner | Owner only with designation |
| Change categories | Yes | Yes | No |
| Assign reviewers or change thresholds | Yes | No | No |
| Justified owner override | Own submission affecting self only, if nobody eligible | No | No |

Review requires an active account independent of both requester and affected member, except for the single override rule above. All roles have identical time weight. Departed members retain applicable accepted participation. A reviewer designation grants no management privileges.

## 5. Calculation method

Normal events use server-generated instants. PostgreSQL stores millisecond timestamps and ordered pause boundaries. Time transactions pin the adapter’s connection to UTC after existing login checks. Business-local calendar windows use Temporal, initially America/Denver, with Monday through Sunday weeks. Net work is elapsed time less intersecting pauses. The app splits contributions at local boundaries while preserving one continuous session.

Confirmed share uses each member’s whole minutes after rounding the monthly sum once, half up. The denominator sums those individual minutes. Projected share adds eligible active work at elapsed precision on both sides. Reconciliation flags exclude abandoned timers. Pending reductions leave accepted history intact. Empty denominators show a dash. A disputed amount is already included in its underlying bucket and never added twice.

## 6. Approval and override safeguards

- Database uniqueness and interval exclusion prevent concurrent timers and overlapping effective sessions. Commands use unique IDs, live authorization under a shared write lock, session versions and decision counts. Proposed values stay separate until approval. A void preserves the record.
- Normal valid sessions can be accepted after summary submission. Manual entries, corrections and review flags require independent action. At 8, 12, 16 and 24 hours the default stages remind, seek confirmation, require review and require reconciliation. A server sweep and catch-up checks persist each alert once. Loss of access stops an open timer and flags it for reconciliation.
- A designated reviewer or eligible manager immediately disables the owner exception. Override requires confirmation, justification and a fresh eligibility check in the write transaction. Active partners can inspect original and adjusted durations, actor, date, reason and linked reviewer change. Requests affecting anyone else wait for an independent reviewer.
- Disputes keep restricted evidence and dated resolutions. Concerns alone cannot change accepted hours. Private activity and pause notes do not appear in shared records or inspection grids.

## 7. Financial regression

Compared the engine, rules, examples, financial unit tests and randomized harness with Pass 3 commit `f6b1912`. All five files were unchanged. The 39 ordinary finance cases and **10,000 of 10,000** deterministic randomized cases passed, using the existing xorshift32 seed `0x52e72026`. Role neutrality, cent reconciliation and repeatability remain covered. The simulator still uses fictional participants and retains its separate monthly warning rules.

## 8. Automated results

Windows, Node 24.18.0, npm 12.2.1, native PostgreSQL and Chromium. The final type check, production build and complete test run exited 0.

| Check | Result |
| --- | --- |
| `npm.cmd run typecheck` | Passed |
| `npm.cmd run build` | Prisma client generation, API compilation and optimized web build passed |
| Vitest | 112 passed across six files. 39 ordinary financial, eight simulator calendar, eleven working-time calendar and participation, 52 API/database, one upgrade and one randomized harness. |
| Playwright | 33 passed with no test retries |
| Ordinary total | **144 passed**, excluding the randomized harness. All 110 previous ordinary cases are included. |
| `npm.cmd audit --audit-level=moderate` | Reported zero known vulnerabilities at verification |
| Database inspection | Eleven new views readable and read-only for the inspector on both databases and for the development editor on development. All twelve new raw tables denied these roles. |

The API checks include duplicate and competing requests, immediate permission changes, owner exception races, stale decisions, original retention, correction recalculation, concern privacy, threshold catch-up, deactivation while paused and departure. Regression expectations were updated for the operational Time destination and expanded view count. An isolated scratch-schema test upgrades from Pass 2 through populated Pass 3 to Pass 4 and checks preserved records and database-level timer uniqueness.

## 9. Browser results and issues corrected

- Chromium exercised clock-in, reload, checklist, pause, resume, summary, team inspection and page width at 360, 390, 430, 768, 1024 and 1440 pixels. Selected axe checks passed. Additional journeys covered a blocked network action, another browser context set to Tokyo, sign-out and re-entry, draft recovery, manual submission, manager approval, correction, clarification, reviewer assignment and notifications.
- A separate demo walkthrough verified five fictional logins, a designated regular partner accepting the owner’s manual request, manager resolution of a concern, restricted concern visibility, missing summaries, abandoned work, active and paused clocks and the management lock. The disposable fixture was restored afterward.
- Early runs found a label selector affected by prefilled text, duplicate summary and activity text, an outdated inspection view count and a sign-in rate limit. Tests now check both rendered texts, use accessible names, expect all 20 inspection views and honor the existing cooldown. The demo check was corrected to expect a narrower roster for regular partners.
- The independent SQL calculation exposed a 15-minute mismatch from the database adapter handling UTC fields in the server’s local zone. Time transactions now use UTC. SQL totals and application percentages matched on the fixture. A separate test reads the PostgreSQL epoch of a spring-transition entry. Sequential relation queries also removed an earlier database driver warning.

## 10. Development preservation and isolation

Compared original rows in memory before and after upgrading all 14 prior application tables and the membership history view. The populated test upgrade retained ten memberships, 32 membership history rows, 35 audit records, eight simulations and eight revisions. The owner workspace retained one membership, one membership history row and four audit events. It had no saved simulations to migrate. Local configuration was identical. Neither upgrade fabricated time records.

No development reset or seed ran. A disposable test reset, repeated seed and canceled demonstration left all 26 development tables unchanged. Repeating an intact seed and canceling the demo also left all 26 test tables unchanged. The populated test fixture had 82 sessions across four calendar months, 29 pause rows, 50 audit events and eight simulator revisions. A concurrent management command was refused while the demo ran. Intentional Ctrl+C returned an interrupted Windows exit code of 1, closed port 4397 and released the lock. A follow-up test migration found nothing pending.

## 11. Limitations

The application is a local, single-business proof of concept. Authenticated journeys used fictional users. Development verification stopped at the existing sign-in page. SQL checks used the actual inspection logins. The pgAdmin GUI, Docker, other browser engines, physical phones and exhaustive accessibility were not tested. No home server or production environment was contacted.

Synchronization requires a connection. A visible client checks for changes every 15 seconds, and server reminders run on a one-minute cadence with catch-up. There is no offline action queue, push service or automatic assumption about when work ended. Use **Save draft** before leaving an unfinished summary. Large-scale history loading and future locked-period adjustments remain outside this release. No scheduling, task assignment, productivity scoring, surveillance, closing, payroll or financial distribution was added.

## 12. Windows startup

The upgraded installation was started with the following commands. Both the application and private database were bound to 127.0.0.1. The sign-in page and state returned HTTP 200. Chromium displayed version 0.4.0 without page errors. Signed-out time access returned HTTP 401.

```powershell
Set-Location -LiteralPath 'D:\Revty Business Model'
npm.cmd run local:start
```

If already running, just open [the regular workspace](http://127.0.0.1:4317). Keep the launch window open. See [README](../README.md) for installation or upgrades.

## 13. Demonstration

In a second PowerShell window in the same folder, run `npm.cmd run demo`. Type `DEMO revty_test` only when ready to replace disposable test data. Use the temporary credentials printed privately and open [Summit Studio](http://127.0.0.1:4397). Check the fictional banner. Both workspaces ran concurrently on different ports during verification. Ctrl+C stops the demo. See the [account map](TIMEKEEPING.md#try-summit-studio-on-windows).

## 14. Recommended manual sequence

1. As the demo owner, inspect the Home clock, check off an activity, pause, resume, stop and finish the summary.
2. Check **Time → Team activity** against a previous month. Inspect the departed person’s accepted sessions and the historical override. Compare the same month in [pgAdmin](PGADMIN.md#inspect-timekeeping).
3. Sign in as the designated reviewer and evaluate the owner request. As a manager, request clarification on another submission. Switch to its author and respond from the notification.
4. Submit a correction, compare the adjustment, then approve from an independent login. Flag a record and verify that the accepted amount remains until a separate change is approved.
5. Try the missing summary and forgotten timer accounts. Use the [demo instructions](TIMEKEEPING.md#try-summit-studio-on-windows) for the optional no-reviewer exercise. Recreate the demonstration to restore the initial examples.

## 15. Local screenshots

Project rules keep generated screenshots outside Git. Open `.local/screenshots` in the local checkout.

| Workflow | PNG files |
| --- | --- |
| Populated Summit Studio | `demo-clock.png`, `demo-paused-dark.png`, `demo-team.png`, `demo-review.png` |
| Clock and team, mobile and desktop | `clock-390.png`, `clock-1440.png`, `time-team-390.png`, `time-team-1440.png` |
| Manual entry and review | `time-manual.png`, `time-review.png` |

## 16. Readiness for Pass 5

Ready for owner evaluation of Pass 4. Stable membership, session and activity identifiers provide future link points. Review the [open decisions](OPEN_QUESTIONS.md) and expanded [roadmap](MASTER_DEVELOPMENT_PLAN.md) before separately authorizing later work. Pass 5 has not started.
