# Decision log

## 2026-12-24 · Equality, peer learning and revised allocations

The owner adopted [equal inherent value](FOUNDATIONAL_BUSINESS_PRINCIPLES.md) and identical accepted time weight for all work, including instruction. Responsibility for competence is shared. Offer voluntary peer coordination, version-specific learning, independent sign-off and narrowly justified eligibility. Preserve task identity and completed portions when management elects to restore duties. Never recreate a volunteer commitment.

The original percentage lock remains historical evidence of the fixed control. The [owner revision](FINANCIAL_MODEL_REVISION.md) supersedes that lock for future models. Adopt the full combined 50% limit, automatically derived worker remainder and [annual surplus by accepted annual time](ANNUAL_SURPLUS_DISTRIBUTION.md). Add Pass 6C after 6B and amend Passes 7–11. No engine change in 6A. Activation, notice, protected retention, carry-forward and departing-partner policy need owner review. Keep behavioral interventions separate and unauthorized by default.

## 2026-12-23 · Responsibilities and accountability 0.6.0

- Keep a shared result and individual instances distinct. A single contribution can reference an existing activity. Accepted participation remains exclusively under timekeeping.
- Preserve one task across voluntary handovers. Require an affirmative recipient decision before changing responsibility. Team discussion is a separate optional communication.
- Use explicit prerequisite edges and business-date matching across recurring series. A cancellation needs a management decision. Reopening invalidates readiness while retaining and flagging affected completed work.
- Preserve immutable event snapshots alongside current state. Restrict management notes, concern contents and personal time notes separately. Keep team operational history visible to active members.
- Reuse the scheduling calendar and time command transaction. Use a 60-date window, manually extended, one-hour reminders and opt-out opportunity broadcasts as provisional defaults. Preserve the roadmap and stop before 6A.

## 2026-12-22 · Team communication and attendance 0.5.1

- Determine individual attendance from linked work, configured thresholds, assignment state and explicit review. Keep the shift lifecycle separate. Messages have no timekeeping, scheduling or financial authority.
- Use canonical pairs and occurrence-specific discussions. Active claimants see earlier coordination. Assignment access ends on release or exchange. Current management can see prior management history. Group admission starts a new visibility interval. Membership changes are transactional.
- Keep private bodies outside broad notices, inspection and audit. Only independent management can decide reports. The reporter and subject cannot adjudicate. Keep reported evidence, edits, version receipts and removal placeholders pending a separate retention decision. No automatic deletion.
- Choose visible-tab polling, PostgreSQL order, user-scoped command identifiers and persistent forward-only read positions. Use generic grouped alerts and in-memory drafts. See [architecture](ARCHITECTURE.md), [privacy](MESSAGING_PRIVACY.md) and the [report](PASS_5A_REPORT.md). No future milestone starts with this decision.

## 2026-12-22 · Voluntary scheduling 0.5.0

- A claim occupies a numbered position. Capacity, consent, non-overlap and active membership are mandatory. The first eligible committed transaction wins. The shared lock, expected versions and PostgreSQL constraints protect concurrent changes.
- Keep [operational defaults](SHIFT_MANAGEMENT.md#provisional-operational-defaults) adjustable. Timings, limits, staffing and fairness statistics have no effect on minute weight. Treat a flexible opening as a reservation of the whole window.
- Generate explicit local-calendar occurrences in manager-controlled batches. Lock historical instances. Keep accepted work and association history after cancellation, release and departure.
- Link new sessions separately. Require an explanation at unscheduled submission and review through the existing independent decision process. Mark unanswered scheduled ends provisionally without stopping the clock. Split pending work at conflicts for display only.
- Keep team messaging, task management and financial operations in their separate passes.

## 2026-12-22 · Roadmap expansion

The owner requested all ten additional features in the [master plan](MASTER_DEVELOPMENT_PLAN.md). Group them by dependency after scheduling, tasks, finances, earnings and research. Timing is provisional. Preserve the current timekeeping scope, advisory voting, equal hours and the locked financial split.

## 2026-12-22 · Timekeeping 0.4.0

- Use one server timer per membership, a transaction lock, command IDs and database-enforced nonoverlap. A pause excludes work but reserves the session interval. Handle conflicts visibly through review. Stop first and submit the summary separately.
- Store exact UTC instants, with transaction-local UTC for time operations. Use the business zone and Monday weeks. Round per person after the monthly sum. Project with the rounded accepted base plus precise eligible live work. Exclude unreconciled abandoned timers from projection.
- Separate effective time from pending snapshots and confidential disputes. Corrections and voids require an independent decision. No allegation or pending change deducts accepted work.
- Limit designated reviewers to owner time. Record a justified public exception only when all eligible independent reviewers are absent for the owner’s own submission. Retain reviewer changes in the audit trail.
- Use in-app reminders with periodic server checks and catch-up on reopening. Preserve a stopped session needing reconciliation when membership access ends.
- Keep the extended demo restricted to verified disposable test data. No operational financial integration or scheduling.

## 2026-12-22 · Partner management 0.3.0

- One business and one membership per account allow the existing account status to represent access and membership. Add FORMER, retain the original join date and use the append-only history for past departures. Owner restoration restores the retained role. No deletion or automatic inactivity.
- Use a history view over original audit events with separately protected management reasons. Contact preferences default to private. Regular partners continue to see active profiles only. Management access to a regular partner never confers elevation rights.
- Make duplicate invitations explicit conflicts. Use the same invitation ID with a rotated secret on renewal, including replacements after revocation. Revoke pending links on loss of issuing authority. Keep one role-bound invitation per normalized email. Only the owner can invite managers.
- Accept a current, informational model 1.0 and explanation 1.0 review during onboarding. Never synthesize earlier reviews. The existing account’s review is voluntary. Recommending someone creates no membership.
- Keep the demo behind a confirmation on the verified disposable test profile. Use a separate cookie and port. The native startup shortcut starts the private cluster before the application.
- Calculate nominal monthly hours independently of financial results. Allow stress tests with warnings and preserve exact cents and prior revisions.

## 2026-12-22 · Simulator 0.2.0

- Engine 1.0.0 shares immutable percentages, input validation and exact arithmetic between live preview and authoritative server saves. Keep the rules version independent of the application version.
- Use integer USD cents and whole minutes. Allocate residual cents by largest remainder with ascending stable IDs. Show labor rates independently of ownership. Display rounded ratios only after distributing cents.
- For positive profit with no time, isolate the worker pool without carry-forward pending owner review. A loss triggers no automatic financial action.
- For a target, find the first cent at or above break-even whose actual worker pool supports the requested average. An entered zero targets break-even. Cash is context only. USD stays explicit even when a business preference differs.
- Keep fictional people and entries in separate immutable JSONB snapshots. Enforce owner access, check expected revisions and audit each scenario change. Expose read-only views for pgAdmin. Existing workspaces load examples on demand without a seed or backfill.
- Preserve native Windows PostgreSQL. Both database-backed suites use only the verified test profile. No Docker or external service is required.

## 2026-12-22 · Foundation 0.1.0

| Decision | Reason and consequence |
| --- | --- |
| Independent npm workspaces and one Fastify process serving the compiled React client | One lockfile, one browser origin and a simple future reverse proxy. Vite runs separately only for development. |
| Node 24 LTS, stable Prisma 7, PostgreSQL 18 | Fits the local toolchain. Use the Prisma PostgreSQL adapter and keep CLI and generated client aligned. Pin compatible fixes for indirect effect and mysql2 packages reported by npm audit. |
| Native PostgreSQL helper plus optional Docker Compose | Supports local Windows verification without a Docker engine. Both bind to loopback and use separate persistence. |
| Terminal-authorized setup and manually shared invitations | No paid service or public registration. Only an operator with local access can issue the first key. Codes expire after 15 minutes for setup and 48 hours for invitations. |
| Single role per membership, one membership per user | Managers work through Partners. Administration is owner-only. Promotion is separate from joining. No owner transfer or self-deactivation. |
| Server sessions with a 12-hour absolute lifetime and in-process throttling | Supports immediate revocation with one small server. Revisit for multiple instances. |
| Transaction-scoped write lock, SQL constraints and audit protection trigger | Serializes authorization-sensitive writes in this small deployment and defends against concurrent bootstrap or redemption. |
| Editable display names, immutable login email in the profile | Email changes require an identity verification workflow that has not been defined. |
| Light default, device-local appearance preference, original SVG illustration | Avoid external font or image requests. Mobile uses a More menu for less frequent actions. |
| Read-only positive-profit split on Home and Financials | Explains the supplied model without simulated money, invented data or a calculation engine. No policy decision on outstanding financial cases. |
| Two named local databases, separate PostgreSQL roles, environment checks and installation markers | Block crossed targets before destructive work. Both can coexist on the same private local cluster. The production name is documentation only. |
| Deterministic fictional dataset with newly generated secrets | Stable domain records and dates make scenarios repeatable. A repeat seed preserves credentials. No known test password ships with the project. |
| Optional pgAdmin inspection with redacted views | Inspect both databases. Restrict direct edits to the development business name and log them. Use Revty for authority changes. A desktop import export supports Windows without Docker. |

For runtime background see the [Node release schedule](https://nodejs.org/en/about/previous-releases), [Prisma 7 guide](https://www.prisma.io/docs/guides/upgrade-prisma-orm/v7) and [PostgreSQL image persistence guidance](https://hub.docker.com/_/postgres).

## Experimental integrity

The purpose of this application is to objectively evaluate the Revty Business Model.

The application must preserve the owner's established business philosophy and allow participant behavior to develop naturally.

Features intended to artificially encourage participation, increase productivity, influence motivation, reward specific behaviors or manufacture favorable experimental outcomes must be excluded from the baseline model.

Operational tools may facilitate necessary business functions, financial transparency, coordination, safety, education, communication and accurate recordkeeping.

The application must preserve evidence of successful and unsuccessful outcomes, including evidence that contradicts the original hypothesis.

Future development agents must distinguish between

- Established business model requirements.
- Necessary operational infrastructure.
- Experimental measurements.
- Optional interventions that could influence the results.

Optional experimental interventions require explicit owner authorization before implementation or activation.

## 2026-12-24 · Pass 6B pilot

- Use named submissions, private drafts, versioned coauthor changes after acceptance and one team discussion per publication. Links keep both original authors visible.
- Freeze revisions from scheduling until termination. Use one replaceable, equally weighted selection per opening member. Preserve valid votes on exit. Capture arrivals and status changes on the database clock because legacy local join timestamps can be offset. Reconstruct delayed openings without changing existing records.
- Keep confidential choices out of ordinary views. Publish sealed counts with explicit denominators, no quorum and no automatic outcome. Keep a separate owner decision with reasons, referenced votes and recommendations.
- Generate one ordered set of unassigned drafts only after coordinator consent and management confirmation. Require publication of dependencies first. Record manual outcomes including failure and corrections without overwriting history.
- Preserve the financial simulator. Proposed model changes require separate future authority. No later pass was opened.

## 2026-12-24 · Pass 6C financial experiments

Keep the historical engine. Add monthly-2.0.0 and annual-1.0.0 for simulation only. Use integer basis points, a rounded-up half-profit floor for workers and stable largest remainders. Record named model editions or inline period snapshots. Separate published scenarios from owner drafts. A future simulated effective month never activates itself.

Provisional choices are calendar years, whole accepted minutes including departing workers, pending zero-time surplus, no loss carryforward, prior protection counted toward a total target, explained opening releases and six retention options. Reserve commitments have priority. Attribute opening funds before current funds for reporting. Record unresolved funding separately. See [the reconciliation rules](FINANCIAL_RECONCILIATION_RULES.md). No operational policy or Pass 7 work follows automatically.

## 2026-12-25 · Pass 7

Use an immutable paired journal, single-business serialization and exact USD cents. Separate nonposting expectations, authorizations, unpaid obligations, evidence and private questions from posted effects. Record direct costs on payment and personal costs on independent approval. Show payment shortages and losses separately. Reserve designations stay inside total cash. Require explained current-day corrections and owner-controlled reserve uses. Keep the [sole-owner exception](FINANCIAL_APPROVALS.md) provisional and visible.

Use a dated proof-of-concept reference, default 10/20/70, with the Pass 6C allocator on positive aggregate profit. No operating rate activation, individual earnings, close, payout, owner injection, automatic consumption or behavior intervention follows. Retain adverse and unresolved results. Keep all 22 milestones, with separate authorization after Pass 7.

## 2026-12-26 · Pass 7A physical records

Use one immutable typed event history for resource definitions, current projections and corrections. Serialize writes with the existing business lock. Explicit requests, approvals, receipts, assignments, acceptance, returns and journal entries remain separate actions. A shift or role change cannot return equipment. Reuse Pass 6 task obstacles and 6A qualification standing. These are operational controls. They confer no financial privilege or assumed fault.

Use item-specific exact unit factors. Treat approved future stock holds conservatively. Require a separate reviewer for a count adjustment. Treat overdue debt and principal conservatively in an illustrative distribution comparison. Only explicit unreversed growth designations count toward funded allocations. These are provisional implementation choices for review, without a distribution rule or new experimental intervention.
