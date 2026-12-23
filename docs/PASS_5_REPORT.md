# Pass 5 delivery · Revty Business Model 0.5.0

**22 December 2026 · Native Windows · Financial engine 1.0.0**

[Partner guide](SCHEDULING.md) · [Management](SHIFT_MANAGEMENT.md) · [Shift clock](SHIFT_TIMEKEEPING_INTEGRATION.md) · [Verification](TESTING.md) · [Inspection](PGADMIN.md#inspect-scheduling)

## 1. Implementation summary

Schedule replaces the placeholder. The dashboard connects voluntary positions to the existing clock. The team can browse openings, claim, release, exchange, propose work and share preferences. Owners and managers publish opportunities, inspect coverage and distribution, invite participants and document attendance. Booking does not grant accepted time. Private explanations stay out of team records. Participation still comes from eligible recorded work.

## 2. Changed files

| Area | Files |
| --- | --- |
| Version | `package.json`, `package-lock.json`, `apps/api/package.json`, `apps/web/package.json`, `packages/shared/package.json`, `packages/shared/index.ts` |
| Database | `apps/api/prisma/schema.prisma`, [migration](../apps/api/prisma/migrations/20261222040000_scheduling/migration.sql), `infrastructure/manage.ts` |
| Server under apps/api/src | `seed.ts`, `schedule/{actions,clock,fixtures,management,store}.ts`, `time/{actions,core,routes}.ts` |
| Shared logic | `packages/shared/{schedule,time}.ts` |
| Web | `apps/web/vite.config.ts` and under `apps/web/src` the files `Dashboard.tsx`, `main.tsx`, `schedule/{Calendar,Editor,Management,Requests,Schedule,ShiftClock,base}.tsx`, `schedule/schedule.css`, `time/{Clock,Record,Time}.tsx` |
| Tests | Under `tests` the files `api.test.ts`, `schedule-api.ts`, `schedule.test.ts`, `time-api.ts`, `time.test.ts`, `upgrade.test.ts`, `workspace.spec.ts` |
| Guides | [README](../README.md), the three guides above, [timekeeping](TIMEKEEPING.md), [review](TIME_REVIEW_AND_CORRECTIONS.md), [participation](PARTICIPATION_CALCULATIONS.md), [partners](PARTNER_MANAGEMENT.md), [testing](TESTING.md), [pgAdmin](PGADMIN.md) and this report |
| Project records | [Plan](MASTER_DEVELOPMENT_PLAN.md), [principles](BUSINESS_MODEL_SPECIFICATION.md), [architecture](ARCHITECTURE.md), [database](DATABASE_DESIGN.md), [security](SECURITY.md), [decisions](DECISION_LOG.md), [open questions](OPEN_QUESTIONS.md), [changes](CHANGELOG.md) |

## 3. Migration

The additive migration `20261222040000_scheduling` creates ten tables covering concrete shifts, recurrence, reusable templates, numbered claims and release history, exchanges, requests, policy, availability, work links and protected events. No existing application columns change. PostgreSQL checks slot bounds and exact assignment windows at commit, enforces unique active slots and excludes simultaneous commitments. Ten new inspection views bring the total to 30. Both inspector connections and the development editor could read the new views, could not write them and had no raw scheduling table access.

## 4. Provisional defaults

Open first-come voluntary claiming. All optional limits start disabled. Valid accepted exchanges complete automatically. Initial values are a 24-hour release threshold, one-hour upcoming reminder and 15-minute early, late, overrun and end-reminder settings. The first-offer window ends at shift start or earlier release to the team. Generate up to 60 dates per manager-reviewed batch. See [settings and interpretation](SHIFT_MANAGEMENT.md#provisional-operational-defaults). No minimum work, assignment by management, penalties or earnings forecasts.

## 5. Authority

| Operation | Owner | Manager | Regular partner |
| --- | --- | --- | --- |
| Claim, give up a position, offer or take an exchange | Own | Own | Own |
| Propose work, confirm changes, edit availability | Own | Own | Own |
| Browse published team work | Yes | Yes | Yes |
| Manage shifts, policy, templates, coverage, proposals and attendance | Yes | Yes | No |
| Review exceptional exchanges with receiver consent | Yes | Yes | No |
| Review actual work | Existing independent eligibility | Existing independent eligibility | Owner time only when designated |

Active membership is required. Time reviewers gain no schedule administration rights. The [existing narrow owner exception](TIME_REVIEW_AND_CORRECTIONS.md#owner-override) remains in force. Role and version checks run inside the shared write lock. Suspension or departure returns capacity and preserves recorded history.

## 6. Shift and timekeeping integration

One assignment can link several sessions. A session has at most one link. Actual instants and pauses remain exact. Work without a matching assignment can start immediately. It requires an explanation and review at submission. A provisional scheduled end preserves the running timer and excludes it from projection until reconciled. Earlier departure sends an adjustment with separate private explanation and work summary. Extension requests notify management and route actual time through review. Time decisions remain distinct from attendance decisions.

## 7. Partial-overlap verification

Accepted 8–9 AM plus pending 8:30–10 AM yields 60 accepted minutes, 60 unique pending minutes and 30 conflicting minutes. The original 90-minute submission survives. Nothing is partly approved. Six new regression cases cover full, partial, nested, adjacent, multiple paused and cross-midnight three-way conflicts. SQL and server checks continue to block conflicting approvals.

## 8. Preservation and isolation

- Compared every original row in memory across 26 tables and the membership history view before and after migration in each private database. The populated test upgrade retained ten memberships, 32 membership history rows, 50 audit records, eight simulations, eight revisions, 82 work sessions and 213 clock events. The development upgrade retained the owner membership, login session, four audit events and eight categories. Development had no working sessions or simulations to migrate. Both local configuration comparisons matched. No historical links were added.
- A separate scratch schema test upgrades populated records through Passes 2, 3, 4 and 5. The disposable reset, seed, repeated seed and declined demo left all 36 development tables identical. Repeating the seed and declining the demo left all 36 test tables identical. No development reset or development seed ran.
- The refreshed demo contained 45 shifts, 44 assignment records, four exchanges, one proposal, eight availability records and 12 linked sessions alongside all 82 working sessions. It includes past and future weekly examples, current opportunities, a missed decision, a conflict and a forgotten clock. The running demo refused another management command. The demo was stopped after testing.

## 9. Automated verification

Native Windows with Node 24, PostgreSQL 18 and Chromium. The final type check, production build and combined test process exited 0.

| Check | Result |
| --- | --- |
| TypeScript and production build | Passed, including generated Prisma client, API compilation and optimized web build |
| Vitest | 152 passed across seven files, including one randomized harness |
| Playwright | 41 passed in order, no failures or skips |
| Ordinary cases | **192 passed**. All 144 earlier cases retained with updated workflow expectations. Added six overlap, 14 scheduling rule, 20 scheduling API and eight browser cases. |
| Dependency audit | Zero known vulnerabilities reported by npm at verification |

Early runs caught missing nullable values in test definitions, reuse of a private test phrase across subjects and overlapping synthetic assignment windows. Corrected those setups. Separated relation queries that had triggered a PostgreSQL driver deprecation warning. Separate validation and calendar chunks removed the earlier build size warning. The test runner emitted a terminal color environment warning. Exit status and assertion counts were checked independently.

## 10. Financial regression

The engine, fixed rules, examples, finance tests and randomized harness matched Pass 4 commit `1fe931190e689ddc50f49f9aeeb7520a6f174c28`. All 39 ordinary finance cases and **10,000 of 10,000** deterministic cases using xorshift32 seed `0x52e72026` passed in the full suite and again in the standalone engine run. No operational money, ledger, transfer or payroll path was added.

## 11. Browser verification

- Passed at 360, 390, 430, 768, 1024 and 1440 pixels. Journeys include claiming, calendar navigation, release, clock-in for an assignment, pause, reload, summary, team activity and horizontal width checks. Additional cases cover manager publication, proposal approval, first offers, unscheduled submission and independent approval. Selected axe checks passed.
- One early run timed out because the test entered Denver times after the business changed to UTC. It now reads the business setting. Another opened the manager’s newly pending unscheduled work ahead of the intended manual request. The journey now verifies independent owner approval before the manual case.
- A separate populated demo walkthrough verified five fictional sign-ins, protected management navigation, mobile shift clock-in, dark mode, coverage, team calendar, exchanges, attendance, a provisional marker and the management lock. Local development sign-in and state returned HTTP 200 on loopback, version 0.5.0 appeared with no browser errors and anonymous schedule access returned HTTP 401.

## 12. Known limits

This is a single-business local proof of concept. The app loads the authorized team history together. Large datasets need pagination and load testing. Ongoing schedules need periodic manager extension. The preview flags skipped local times. Flexible windows reserve the entire span. Instant updates depend on the running server and connection. No offline queue or external delivery. Extensions are reviewed with the recorded work. No team messaging or task module.

Browser checks used Chromium viewport emulation and a subset of accessibility tests. Physical phones, other browsers, Docker and the pgAdmin GUI were not exercised. Inspection checks used actual SQL logins. Authenticated journeys used fictional accounts only. No production system or home server was contacted.

## 13. Start on Windows

```powershell
Set-Location -LiteralPath 'D:\Revty Business Model'
npm.cmd run local:start
```

Open [the regular workspace](http://127.0.0.1:4317) and sign in. For another checkout, follow [setup and upgrade](../README.md#try-scheduling). The regular workspace was left running locally.

## 14. Start the demonstration

Use a second PowerShell window in the project folder. Run `npm.cmd run demo`. Enter `DEMO revty_test` only when ready to replace the disposable test database. Leave the terminal open, use its temporary credentials at [Summit Studio](http://127.0.0.1:4397) and check the fictional banner. Ctrl+C stops the demo. Stop it before automated tests. See the [account map](TIMEKEEPING.md#try-summit-studio-on-windows).

## 15. Suggested owner walkthrough

1. As Iris, inspect the current welcome desk on Home. Clock in, pause, resume and submit a summary. Compare recorded and accepted time.
2. As a partner, claim a future opening, check My Schedule and Team Schedule, release it, then offer another commitment. Switch accounts to accept.
3. As management, preview recurring dates, create a draft, publish and check coverage. Try reducing capacity below occupied positions.
4. Check the pending overlapping exchange. Attempt approval, verify the original assignments remain, arrange a voluntary release of the conflicting shift and retry.
5. Propose additional work and have management request a change. Confirm, approve and offer it first to the requester. Verify they still have to claim.
6. Examine Kai’s overdue timer and review a past attendance exception. Compare the stored time and schedule in the inspection views. Recreate the disposable demo when finished if desired.

## 16. Local screenshots

Generated screenshots remain outside Git in `.local/screenshots`. See `schedule-claim-390.png`, `schedule-claim-1440.png`, `schedule-management.png`, `schedule-preview.png` and the ten `demo5-` images for attendance, calendar, clock, coverage, dark appearance, exchanges, forgotten clock-out, personal schedule, mobile clock and team schedule.

## 17. Readiness

Ready for owner evaluation. The original 27 lines of remote roadmap additions were compared with the plan, changelog and decision log. All ten additions remain, including Passes 5A, 6A, 6B, 7A, 8A, 11A and 11B. Stable shift, membership and session identifiers and recipient-scoped notifications provide integration points. Review [open decisions](OPEN_QUESTIONS.md) and establish conversation privacy and retention requirements before separately authorizing Pass 5A. Pass 5A has not started.
