# Pass 3 delivery · Revty Business Model 0.3.0

**22 December 2026 · Native Windows · Financial engine 1.0.0**

The existing development workspace was upgraded in place. Open [Revty](http://127.0.0.1:4317) with your usual login. To try a populated team, follow the [isolated demo guide](PARTNER_MANAGEMENT.md#start-a-fictional-demonstration-on-windows). This is a local proof of concept.

## 1. What changed

- **Partners** now includes a searchable directory with role and status filters, sorting, summary counts, mobile cards and individual profiles. Members can maintain personal information. Authorized management can record positions, changes of authority and membership transitions.
- **Invitations** tracks pending, accepted, expired and revoked links. The five-step journey covers a welcome, account details, model explanation, informational acknowledgment and dashboard access.
- **Recommendations** tracks submissions, review, withdrawal, decline and conversion to a private invitation. Only accepting an invitation creates the new account.
- **My history** shows relevant dated events, actors and transitions. Future operational sections are marked unavailable. Departures retain historical records.
- **Simulator** flags individual months with excessive hours. Its fictional people remain independent of the roster.

## 2. Changed files

| Area | Files |
| --- | --- |
| Release and commands | `package.json`, `package-lock.json`, `apps/api/package.json`, `apps/web/package.json`, `packages/shared/package.json`, `infrastructure/manage.ts` |
| Database | `apps/api/prisma/schema.prisma` and the [partner migration](../apps/api/prisma/migrations/20261222020000_partners/migration.sql) |
| API and fictional data | Under `apps/api/src` — `app.ts`, `security.ts`, `partners.ts`, `invitations.ts`, `fixtures.ts` |
| Shared code | Under `packages/shared` — `index.ts`, `partners.ts`, `month.ts` |
| Web application | Under `apps/web/src` — `main.tsx`, `Access.tsx`, `Manage.tsx`, `ui.tsx`, `style.css` |
| Partner screens | Under `apps/web/src/partners` — `Partners.tsx`, `Profile.tsx`, `Invitations.tsx`, `Onboarding.tsx`, `Recommendations.tsx`, `common.tsx`, `partners.css` |
| Simulator | Under `apps/web/src/simulator` — `HoursWarning.tsx`, `Editor.tsx`, `Results.tsx`, `Simulator.tsx`, `simulator.css` |
| Verification | Under `tests` — `month.test.ts`, `upgrade.test.ts`, `api.test.ts`, `workspace.spec.ts` |
| Guides and delivery | [README](../README.md), [partner management](PARTNER_MANAGEMENT.md), [onboarding](PARTNER_ONBOARDING.md), [simulator guide](SIMULATOR_GUIDE.md), [pgAdmin](PGADMIN.md), [testing](TESTING.md) and this report |
| Design and project records | [Plan](MASTER_DEVELOPMENT_PLAN.md), [specification](BUSINESS_MODEL_SPECIFICATION.md), [architecture](ARCHITECTURE.md), [database](DATABASE_DESIGN.md), [engine](FINANCIAL_ENGINE.md), [security](SECURITY.md), [decisions](DECISION_LOG.md), [questions](OPEN_QUESTIONS.md), [changes](CHANGELOG.md) |

## 3. Migration and preservation

`20261222020000_partners` extends account status, membership and invitation records. It adds PartnerProfile, Recommendation, ModelAcknowledgment and StatusReason. MembershipHistory projects the existing append-only audit trail. Additional checks protect invitation outcomes and roles. Triggers protect acknowledgments and confidential reasons. The local migration command also installs inspection views and grants.

- A populated Pass 2 test upgrade retained all original values across the ten prior application tables, including ten memberships, eight simulations and eight revisions. A separate automated upgrade check ran the migration SQL in an isolated schema and rolled back.
- Development had one membership and no saved scenarios or revisions. Compared all original columns on all rows in memory before and after migration. They matched, including identity, credentials and audit history. Local configuration stayed identical. No historical acknowledgment was added. Development was never reset or seeded.
- After migration, a disposable test reset and two seeds left development identical across all fourteen application tables. The second seed left all fourteen test tables unchanged. The seed contained ten people, eight active, one inactive and one former, four invitation states, five recommendation states, one completed onboarding and acknowledgment, 35 audit events and eight scenario revisions.
- With the actual inspector login on both databases and the development editor login on development, all five partner inspection views were readable and had no write grants. Checked the absence of grants on sensitive raw records. Test returned ten Partners, four Invitations, five Recommendations, 32 MembershipHistory rows and ten Acknowledgments rows. The last view includes people awaiting review. Only one had both completion timestamps. An event may appear in more than one timeline.

For an older installation, stop the application and follow the [upgrade guide](../README.md#upgrade-or-try-the-simulator-on-an-existing-windows-installation). Do not erase schemas or run an older client against the upgraded data. Use a compatible forward correction if necessary.

## 4. Role and permission matrix

| Active account action | Owner | Manager | Regular partner |
| --- | --- | --- | --- |
| Browse profiles | All | All | Active directory |
| Edit personal details | Own | Own | Own |
| See timeline | All | Own and regular partners | Own |
| Set business title | All | Regular partners | No |
| Invite, replace, renew or revoke | Manager or regular | Regular only | No |
| Recommend and withdraw open submissions | Own | Own | Own |
| Review, decline and convert recommendations | Yes | Yes | No |
| Promote or demote | Non-owner | No | No |
| Deactivate or reactivate | Non-owner | Regular only | No |
| Record departure or restore a former partner | Non-owner | No | No |
| Access private scenarios and business settings | Yes | No | No |
| Remove, suspend or transfer the owner | No | No | No |

Inactive and former accounts lose access immediately. Reactivation requires fresh sign-in. Owner restoration retains the previous role. Authority has no financial premium. The same weight applies to each accepted minute of work.

## 5. Security and privacy

The API reloads authority for protected requests and serializes sensitive writes. Suspension and departure revoke sessions. Loss of issuing authority revokes pending invitations. Only the owner can grant manager access. The owner cannot be replaced through onboarding or partner actions.

New private links use 32 random bytes, a stored digest, a 48-hour expiry, email binding and one successful redemption. Renewing or replacing rotates the code. Preview and acceptance validate the link again. The signed-out join page removes the secret fragment. Audit entries exclude invitation codes and private free text. Acceptance records model 1.0 and explanation 1.0 with the timestamp, onboarding and session in the same transaction. Existing users can review voluntarily.

Shared profiles omit login email, secrets and personal contact preferences. Sharing a preference with authorized management requires opt-in. Prospective details are visible to the recommender and management. Internal notes and private status reasons have narrower access. See [security controls and remaining hosting work](SECURITY.md).

## 6. Simulator warning

For the selected year and month, [calendar logic](../packages/shared/month.ts) counts UTC calendar days and multiplies by 24 nominal hours. Each participant is checked in minutes, strictly above 672, 696, 720 or 744 hours as appropriate. Combined time never triggers a warning. The input, individual result and summary respond to corrections and month changes. A browser journey exceeded the leap-February limit for two participants, saved and reopened the month, confirmed the warnings and unchanged profit, then moved to March and cleared the warnings.

## 7. Automated and local verification

Windows, Node 24.18.0, npm 12.2.1, native PostgreSQL and Chromium. The final type check, production build and complete test run exited 0. No browser retries were needed.

| Check | Final result |
| --- | --- |
| `npm.cmd run typecheck` | Passed |
| `npm.cmd run build` | Prisma client generation, API compilation and optimized Vite build passed |
| `npm.cmd test` · Vitest | 86 passed, including 39 ordinary finance, 37 API/database, eight calendar, one migration and one randomized harness |
| `npm.cmd test` · Playwright | 25 passed, including owner, manager, partner and invitee journeys at 360, 390, 430, 768, 1024 and 1440 pixels |
| Ordinary total | **110 passed**. The randomized harness is excluded from this count. |
| `npm.cmd audit --audit-level=moderate` | Reported zero known vulnerabilities at the time of the check |
| Local startup | Application state and sign-in page returned HTTP 200. Chromium displayed v0.3.0 and the sign-in button with zero page errors. Application and database listeners were on 127.0.0.1. |
| Demo | Verified fictional owner login and directory counts, four invitation states and five recommendations. Incorrect confirmation aborted. A simultaneous management command was refused. A direct Ctrl+C closed the demo port and released the lock. The following migration check reported no pending migrations. |

Coverage includes immediate authority changes, simultaneous invitation redemption, expiry and replacement, permission checks, private contact fields, review notes, historical records, inactive and former access, role protection, audit integrity and database isolation. Selected Chromium axe checks and mobile and desktop layout checks passed. See [test instructions](TESTING.md).

**Issues found during verification.** Initial invitation tests needed the new name, acknowledgment and explicit link replacement steps. Browser checks needed scoped status and role selectors and independent browser contexts for accessibility scans. A demotion assertion confused two fictional recommendations with the same address. Distinct addresses now verify that only the author’s own submission remains visible, with no internal notes. A test wrapper initially left a demo child running after interruption. That process was stopped and the demo now holds its management lock in the server process. The deliberate Windows Ctrl+C interruption returned exit 1. It was checked separately from the successful test command.

## 8. Prior regressions

All 83 ordinary cases from the [Pass 2 baseline](PASS_2_REPORT.md) ran within the total above, including the original Pass 1 coverage. That includes 39 engine, 28 API/database and 16 browser cases. Invitation setup now follows the required review flow, and fixture assertions reflect the new data. Authentication, owner protection, business settings, private simulations, revision conflict checks, comparison, archiving, isolation and audit protections passed. The new release adds 27 ordinary cases. Historical destructive development exercises were not repeated on the owner’s workspace.

## 9. Financial verification

**10,000 of 10,000 randomized cases passed**, counted once. The unchanged [randomized test](../tests/randomized.test.ts) uses xorshift32 seed `0x52e72026`. It checks cent reconciliation, quotas, nonnegative pay, zero time, equal time, repeatability, role neutrality and input ordering. A Git comparison with Pass 2 commit `8b928e0` showed no changes to the engine, rules, examples, ordinary financial tests or randomized test. The split remains 10% ownership, 20% reserves and 70% working partners on positive distributable profit.

## 10. Windows startup

The upgraded local installation is ready. If it is already running, open [the app](http://127.0.0.1:4317). To start it again, open PowerShell and run

```powershell
Set-Location -LiteralPath 'D:\Revty Business Model'
npm.cmd run local:start
```

Keep that window open and sign in with your existing owner account. Ctrl+C stops the application. Once the app and any demo are stopped, `npm.cmd run db:stop` stops the private database. A new installation needs the [initial setup](../README.md#windows-powershell-with-installed-postgresql) first.

## 11. Try it without editing your business

1. With the database running, open a second PowerShell window in the same folder. Run `npm.cmd run demo`. Confirm with `DEMO revty_test` only if the disposable test data may be replaced. Leave this window open and use its temporary credentials privately.
2. Open [the demo](http://127.0.0.1:4397). Look for the fictional demo banner and Summit Studio. As the demo owner, filter the ten people, open a profile, change a responsibility, grant and remove manager access, record a departure, then restore and check the timeline.
3. Try a manager login. Deactivate and reactivate a regular partner. Try a regular partner login, submit a recommendation and check its status. Return as management to review and invite. Follow [managing partners](PARTNER_MANAGEMENT.md).
4. Open the copied link in a separate signed-out private window on this computer. Follow [inviting and joining](PARTNER_ONBOARDING.md). Check the resulting dashboard and history. Reusing the accepted code should fail.
5. As the demo owner, set February 2024 in the simulator. Try 696 hours, then add a minute, save, reopen and change to March. Observe the warning disappear.
6. Follow [pgAdmin inspection](PGADMIN.md#inspect-partner-management) with the read-only test login. Verify the database name, refresh after resets and inspect partner, history, invitation, recommendation and acknowledgment views. Stop the demo with Ctrl+C before automated testing.

## 12. Limits of this release and verification

- One local business. No external email sender or mailbox verification. Local invitation links work only on the computer running Revty. Share privately. The seeded pending example has a fixed future expiry for repeatability. Replacing it starts the normal 48 hours.
- This pass records no operational time, shifts, compensation or payments. Departing during a month must preserve eligibility for the applicable distribution on previously accepted time. An authorized statement delivery process for former partners remains future work.
- The new inspection views were tested over SQL with the actual database logins. The pgAdmin desktop interface and Docker were not exercised in this pass. Existing pgAdmin definitions were left in place. No home server or production environment was contacted.
- The owner’s existing workspace was checked signed out. Authenticated workflows ran on fictional data. Chromium viewport tests and selected accessibility scans do not establish physical-device behavior, other browser compatibility or full accessibility conformance.

## 13. Screenshots

Open these files in the local checkout under `.local/screenshots`. Project rules keep screenshots and generated output out of Git. The browser suite regenerates the workflow captures. The populated demo was captured separately.

| Screen | Local PNG files |
| --- | --- |
| Fictional team and directory | `demo-directory.png`, `directory-390.png`, `directory-1440.png` |
| Profile, dark theme and recommendation | `partner-profile.png`, `partner-dark.png`, `partner-recommendation.png` |
| Onboarding | `onboarding-390.png`, `onboarding-1440.png` |
| Simulator results | `simulator-hours-warning.png` |

## 14. Readiness for Pass 4

The tested local release is ready for owner evaluation. Stable membership IDs, preserved history and immediate access changes provide a foundation for a separately authorized timekeeping pass. Decisions about time approval, corrections, disputes and month boundaries remain [open](OPEN_QUESTIONS.md). Pass 4 has not started.
