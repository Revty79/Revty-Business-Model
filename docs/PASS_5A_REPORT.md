# Pass 5A completion report · Revty 0.5.1

22 December 2026 · Native Windows, local PostgreSQL 18, Chromium · Baseline `c52801864cf26ace01223f6b074cc3d1fcc92c43`

**Ready for local owner review.** The release checks passed 235 ordinary tests and 10,000 randomized financial cases. The populated migration preserved existing rows. Pass 6 has not started.

## 1. Implementation summary

The first stage separated individual attendance from the shift lifecycle. The second added PostgreSQL records, server authorization, command replay and review evidence. The third integrated the six conversation types, notifications and handovers into the responsive workspace. The fourth added fictional examples and verified preservation, permissions and delivery. [Using Messages](TEAM_MESSAGING.md) covers the controls.

## 2. Changed files

The release consists of 61 files. The repository paths below include the new guides and this report.

| Directory | Files or relative paths |
| --- | --- |
| Root | .env.example, README.md, package.json, package-lock.json |
| infrastructure | manage.ts |
| apps/api | package.json, prisma/schema.prisma, prisma/migrations/20261222050000_messaging/migration.sql |
| apps/api/src | app.ts, seed.ts, time/core.ts, time/routes.ts, messages/access.ts, messages/actions.ts, messages/fixtures.ts, messages/read.ts, messages/routes.ts |
| apps/web | index.html, package.json |
| apps/web/src | Dashboard.tsx, api.ts, main.tsx, style.css, time/Time.tsx, schedule/Calendar.tsx, schedule/Management.tsx, schedule/ShiftClock.tsx, schedule/base.tsx, messages/Bubble.tsx, messages/Messages.tsx, messages/Thread.tsx, messages/Tools.tsx, messages/messages.css, messages/state.tsx |
| packages/shared | index.ts, package.json, messages.ts, schedule.ts, time.ts |
| tests | api.test.ts, attendance.test.ts, messages-api.ts, upgrade.test.ts, workspace.spec.ts |
| docs | ARCHITECTURE.md, BUSINESS_MODEL_SPECIFICATION.md, CHANGELOG.md, DATABASE_DESIGN.md, DECISION_LOG.md, MASTER_DEVELOPMENT_PLAN.md, OPEN_QUESTIONS.md, PGADMIN.md, SCHEDULING.md, SECURITY.md, SHIFT_MANAGEMENT.md, SHIFT_TIMEKEEPING_INTEGRATION.md, TESTING.md, TEAM_MESSAGING.md, MESSAGING_MODERATION.md, MESSAGING_PRIVACY.md, PASS_5A_REPORT.md |

The environment template adds an optional character limit. Actual local configuration, credentials, database contents, generated clients, screenshots, build products and logs stay out of Git.

## 3. Database migrations

[20261222050000_messaging](../apps/api/prisma/migrations/20261222050000_messaging/migration.sql) is the sixth migration. It adds 14 tables, foreign keys, indexes, message and report integrity constraints, forward-only read positions and history protections. Canonical direct keys order the two account identifiers. Occurrence and kind are unique. Existing financial and scheduling tables are unchanged. No message history was backfilled into development. See [database design](DATABASE_DESIGN.md).

## 4. Attendance correction results

The regression reproduced a claimed position reaching its start without any applicable clock. It now shows **Awaiting clock-in** while the scheduled shift can be in progress. Before start it shows Scheduled. Strictly after the configured tolerance it shows Late — awaiting clock-in. At the end it shows Needs review. Only reconciliation establishes Missed.

Fourteen new checks cover the boundary, unrelated clocks, early and late arrivals, Working, Paused, multiple sessions, early finish, overnight completion, pending or excluded time, provisional review, continued work, accepted minutes and Released, Exchanged and Cancelled history. [Individual attendance](SHIFT_TIMEKEEPING_INTEGRATION.md#individual-attendance) documents precedence. No automatic punishment or time adjustment was added.

## 5. Messaging permission matrix

| Conversation | Active partner | Owner or manager |
| --- | --- | --- |
| General | Read, post, reply, react and report | Also pin and moderate shared posts with reasons |
| Direct | Only the active pair, either may pin | Same participant requirement |
| Group | Current members since admission, group administrators manage members and pins | Same membership and group rules |
| Shift | Eligible assignees, including prior coordination for the occurrence and retained completed assignments | Published occurrences, including shared pins and moderation |
| Announcements | Applicable company or assigned occurrence notices, version-specific acknowledgment | Publish, revise, pin and inspect applicable receipts, including management notices |
| Management | No access, including designated time reviewers | Current managers and owner, including earlier management history |

Inactive, former and expired sessions are denied. A cancelled occurrence retains eligible history with new posts disabled. An open exchange does not change access until completion. Report review requires independent management and grants no additional conversation rights.

## 6. Privacy protections and limitations

[Privacy](MESSAGING_PRIVACY.md) explains the role, membership, admission and assignment checks on history, previews, replies, notifications, mutations and search. Bodies stay out of general logs, audit and inspection views. [Reporting](MESSAGING_MODERATION.md) discloses the reported item and narrowly scoped report details. The reporter and author cannot resolve it. Cases without an independent reviewer remain open.

There is no end-to-end encryption. Privileged server and database operators can access stored text. Copies already delivered cannot be recalled. Removal hides ordinary content and preserves protected records. Permanent retention remains undecided. No automatic purge or blanket financial retention rule applies.

## 7. Delivery and synchronization

[Polling](ARCHITECTURE.md) uses the existing authenticated server. Visible clients check every four seconds in Messages and every 15 seconds for badges elsewhere. Focus and reconnect trigger checks. A revision avoids retransmitting unchanged inboxes. History uses 30-item pages, server sequence order and a fixed reading position. The sender can retry uncertain delivery with the same account-scoped UUID. Ordinary read state advances across devices. Acknowledgments remain separate. Replies, mentions, shift activity and official notices use the existing persistent alert system with preferences and grouped delivery.

## 8. Database inspection verification

Connected through the local PostgreSQL driver as revty_inspect on both databases and as revty_editor on development. All six [inspection views](PGADMIN.md#inspect-messaging) were readable and non-writable. No raw messaging table granted read, edit, delete or truncate privileges to these accounts. Checked exposed column names for sensitive fields. The seeded views returned six types, nine room rows, 12 explicit membership rows, one bulletin, two moderation status groups and one notification status group. The checks used the accounts directly. The pgAdmin graphical interface was not retested in this pass.

## 9. Previous regression results

| Check | Verified result |
| --- | --- |
| Type checking and compiled API / web build | Passed |
| Full guarded run | Exit 0. Eight Vitest files, 185 tests including the one randomized loop. All 51 browser tests passed. |
| Ordinary tests | 184 Vitest plus 51 browser = 235. All 192 earlier ordinary checks retained. Added 14 attendance, 19 message integration and 10 browser cases. |
| Dependency audit | npm reported zero known vulnerabilities at verification time. |
| Native startup | Local app and database listening on loopback. Sign-in showed 0.5.1 without page errors. Anonymous messaging returned HTTP 401 with no-store. |

Earlier unsuccessful runs were corrected. Two API checks exposed fixture timestamps written seven hours ahead in the local database zone. Direct fixtures now use transaction-local UTC. The first browser run passed 49 of 50 and timed out locating a prefilled announcement textarea. The accessible textbox locator exercised the visible revision editor successfully on rerun. The final suite includes additional completed-assignment and scroll checks. No skipped final journeys.

## 10. Randomized financial results

The existing 10,000 cases passed in the full suite and the independent engine run, which passed 40 Vitest tests including the loop. Count those cases once. Verified the engine, examples, rules, month helper and both financial tests were unchanged from the Pass 5 commit. No pay calculation or ledger operation was added.

## 11. Browser test results

Chromium exercised General, posting, multiline text, safe links and escaped markup, replies, drafts and horizontal fit at 360, 390, 430, 768, 1024 and 1440 pixels. Selected 390 and 1440 messaging pages passed the automated accessibility checks. Other journeys verified a lost response and explicit retry, offline recovery, cross-device read position, removal during use, renewed acknowledgment after revision and retaining the scroll position.

A separate populated demo check used Maya, Noah, Avery and Iris. It verified search and older pages, archived conversations, group mute, management restrictions, report visibility, explicit acknowledgment, a shift link and handover, an unrelated occurrence denial and direct delivery between two browser contexts. A concurrent migration attempt was rejected by the demo lock.

## 12. Database preservation verification

- Compared all original values across 36 application tables and the membership history view before and after upgrading the populated isolated Pass 5 database. Preserved 10 memberships, 32 history rows, 56 audit events, eight scenarios and eight revisions, 82 working sessions, 209 clock events, 45 shifts, 44 assignments, four exchanges and 12 shift-work links. The automated scratch upgrade also covers the new migration.
- Applied only the additive migration and refreshed inspection views on the verified native development database. The same comparison found existing data and local configuration unchanged. No development reset or seeding occurred.
- The refreshed test fixture held 59 messages in nine rooms, spanning 35 calendar dates in this run. All 50 application tables matched after a repeat seed and after declining demo recreation. All 50 development tables remained identical throughout those disposable test operations.

## 13. Known limitations

This is a local proof of concept. Polling adds latency and an offline page may retain its last display until it reconnects. Drafts do not survive reload. Separate submissions with different IDs are independent. Bulletin changes preserve prior versions and require fresh acknowledgment when selected. Alerts can be suppressed by preference. Only ten shared pins are shown at once. Bulk room lookups, search and moderation have not been load-tested at production scale. Physical phone keyboards, other browser engines and full assistive-technology conformance remain unverified. There is no external messaging, push service, file transfer, automatic deletion or deployment.

## 14. Windows startup

For this migrated workspace, open [Revty](http://127.0.0.1:4317). If stopped, use PowerShell.

```powershell
Set-Location -LiteralPath 'D:\Revty Business Model'
npm.cmd run local:start
```

On another Pass 5 checkout stop the application and demo first and follow the [upgrade instructions](../README.md#upgrade-and-try-scheduling). Native PostgreSQL works without Docker. Never reset development to install this release.

## 15. Demonstration instructions

In another PowerShell window in the project directory run `npm.cmd run demo`. Confirm **DEMO revty_test** only when disposable test changes may be replaced. Use [port 4397](http://127.0.0.1:4397) and the private temporary passwords printed in that terminal. Use separate browser profiles. The [account guide](TEAM_MESSAGING.md#try-summit-studio-on-windows) maps each example. Stop with Ctrl+C before automated tests.

## 16. Recommended manual test sequence

1. As Avery, send Iris a direct message. Reply as Iris, react, mute and mark read. Check that Maya cannot open the private link.
2. Create a group. Add someone after a post, verify earlier history is unavailable, transfer administration and remove a member.
3. As Maya, open Workshop setup from Schedule. Share a handover. Check that the booking and timer are unchanged. As Iris, compare Walk-in welcome desk with the unrelated workshop.
4. Publish an important announcement, acknowledge it as Avery, revise it and verify the new version needs review again.
5. Use the open fictional report for clarification. Check shared removal, case history and the metadata views. Compare the personal attendance label with the scheduled window and inspect an explicit Missed decision.

## 17. Screenshots

Five local captures were inspected. The automated shared General journeys produced `.local/screenshots/messages-390.png` and `messages-1440.png`. The populated checks captured only the shared active panel as `demo5a-general.png`, `demo5a-dark.png` and `demo5a-bulletin.png` in that folder. These files stay outside Git. No private message screenshots accompany the report.

## 18. Readiness for Pass 6

The occurrence, assignment and handover references are available for separately authorized future work. Review the [open questions](OPEN_QUESTIONS.md) and [preserved roadmap](MASTER_DEVELOPMENT_PLAN.md) with the owner. No task system, home server connection, production deployment, payroll or financial transfer was undertaken. Pass 6 requires separate authorization.
