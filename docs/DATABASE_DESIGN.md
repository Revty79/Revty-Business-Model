# Database design

PostgreSQL is authoritative. [Prisma schema](../apps/api/prisma/schema.prisma) and [initial migration](../apps/api/prisma/migrations/20261222000000_foundation/migration.sql) must be reviewed together. Prisma uses a generated ESM client and the PostgreSQL driver adapter.

| Record | Relationships and invariants |
| --- | --- |
| Business | UUID, name, creation time. Unique checked true singleton flag limits the installation to one business. |
| BusinessSettings | Business UUID primary and foreign key. One settings row created with the business. IANA zone defaults to America/Denver and currency to USD. No editable allocation data. |
| User | UUID, normalized unique email, display name, Argon2id password hash, AccountStatus (ACTIVE, INACTIVE or FORMER), creation time. |
| Membership | UUID links business to one user. Unique user ID in this release. Role is OWNER, MANAGER or PARTNER. Partial unique index allows at most one OWNER per business. Application creation and mutation rules preserve the owner. |
| Session | UUID, user ID, unique secret digest, creation and absolute expiration instants. User and expiration indexes. Revocation removes session rows. |
| SetupGrant | Singleton ID 1, unique digest and expiry. Empty after successful owner setup. |
| Invitation | UUID, business, inviter, unique normalized email, digest, creation, expiration and acceptance instants. A name, message, non-owner role and optional revocation timestamp support the link workflow. Explicit renewal rotates the code in place. Audit events preserve issue and acceptance history. |
| AuditEvent | UUID, optional business and actor, action, target type and UUID when known, selected JSON changes and occurrence instant. Actor can be absent on failed login. Indexes support business/time and actor lookup. Database trigger rejects updates, deletes and truncation. |
| Simulation | Scenario UUID, business and creating user, current name, positive latest revision, creation and update instants, optional archive instant. Indexed by business, archive and update time, and by author. |
| SimulationRevision | Composite key of scenario UUID and positive revision number. Author, creation instant, engine version, input and result JSONB objects. Separate author/time index. An append-only trigger rejects update, delete and truncate. |

The [Pass 2 migration](../apps/api/prisma/migrations/20261222010000_simulations/migration.sql) adds these two tables in a transaction. Archived scenarios retain all revisions. Restrictive foreign keys keep the scenario and creators available. The server advances the current revision only when the expected revision matches and the scenario is active. A failure rolls back the header, snapshot and audit together.

The snapshot keeps fictional people with stable IDs and integer minutes, decimal input strings, expense categories, descriptions, month, opening balances, optional target and notes. The results retain exact cent strings, percentage basis points, actual shares in cents, rates and engine version. A check ties the stored version to the results. Simulated people have no user relationship. Four read-only [inspection views](PGADMIN.md) expand the arrays for each revision. No backfill, operational balances or payments are involved.

Use UTC instants in PostgreSQL `timestamptz(3)` and ISO 8601 over the API. Convert to the business zone for local dates. Future period records should preserve their zone, calendar bounds, currency and exact inputs. Current settings changes must never reinterpret a closed period. Restrictive foreign keys avoid cascading history loss.

## Pass 3 additive upgrade

The [partner migration](../apps/api/prisma/migrations/20261222020000_partners/migration.sql) adds FORMER to AccountStatus and extends Membership with title, current departure instant and onboarding completion. User.status is authoritative for the single membership. Restoration clears current departure and preserves the dated event. Existing rows retain IDs, roles, credentials, dates and links. Old invitations default to regular partner. The original accepted time and initial invitation creation time remain intact. Status precedence is accepted, revoked, expired, pending.

| New object | Purpose |
| --- | --- |
| PartnerProfile | Optional one-to-one User extension with first and last name, skills, biography, contact preference and an explicit management-sharing flag. User.name remains the display name. |
| Recommendation | Business and recommending user, prospective details, reason, notes, management notes, indexed status and optional unique invitation link. No account is created by submission. |
| ModelAcknowledgment | Immutable timestamped review with a unique user, model version and explanation version combination. Missing rows mean no recorded review. |
| StatusReason | Private append-only text keyed to the audit event. No reason is copied into the general audit payload. |
| MembershipHistory | Read-only view over selected original audit events with actors and subjects. Includes older account, role and invitation history without manufacturing any timestamps. |

The migration adds a subject index, invitation checks and append-only triggers. It contains no seed or data backfill. Check the isolated upgrade test first, stop the app, apply `npm run db:migrate` and rebuild. Do not roll back by dropping data. Preserve the updated schema and use a compatible forward fix if needed. Older clients do not understand departed users or versioned onboarding.

## Pass 4 additive upgrade

[20261222030000_timekeeping](../apps/api/prisma/migrations/20261222030000_timekeeping/migration.sql) adds twelve tables, eight built-in category definitions and the trusted PostgreSQL btree_gist extension. No user, membership, audit, simulation or work history is backfilled. Run the guarded migration commands and rebuild the app. Preserve these records and correct forward if needed. An older app cannot reconcile an open timer on access changes.

| Record | Purpose and integrity |
| --- | --- |
| WorkSession | Stable member and author IDs, instant bounds, ordered JSON pause pairs in epoch milliseconds, summary, method, review flags, confirmation and version. An open end identifies the running or paused lifecycle. Partial uniqueness permits one open session per member. A GiST exclusion covers half-open accepted and open session intervals, including their pauses. |
| WorkCategory and WorkActivity | Built-in and custom categories, archive flag, activity descriptions, completion, private notes and historical label. Removal before submission is a soft removal. |
| ClockEvent | Append-only clock events, private pause notes, stop and submission snapshots, reminder stages unique per session. |
| TimeRequest and TimeDecision | One outstanding request per session. Protected original and proposed snapshots, net milliseconds, calculated change, request version and actor. Append-only decision steps preserve questions, replies, rejection, approval and override links. One final decision per request. |
| TimeDispute and TimeMessage | Session version, reporter and state with append-only explanation, review, evidence and resolution. Adjustments require the separate reviewed session history. |
| TimeReviewer and TimePolicy | Membership-scoped designation and four ordered reminder thresholds. Changes are audited. Default thresholds are 8, 12, 16 and 24 hours. |
| TimeNotice and TimeCommand | Per-recipient event uniqueness, read state and optional session reference. Submitted command IDs are unique, permanent retry guards. |

Time transactions set PostgreSQL’s transaction-local time zone to UTC after checking login state. This preserves the exact instants sent by the adapter even when the native cluster runs in a local zone. Application and SQL participation calculations convert to the business zone at calendar boundaries. Immutable timestamps, pause snapshots, actors and decision history allow recomputation. [Inspection](PGADMIN.md#inspect-timekeeping) grants no edits to these records.

## Pass 5 additive upgrade

[20261222040000_scheduling](../apps/api/prisma/migrations/20261222040000_scheduling/migration.sql) creates ten tables. All existing columns, identifiers, category records and history remain intact. Run the [Windows upgrade](../README.md#try-scheduling) after stopping the older application. Correct forward on failure. Preserve the scheduling schema and data. An older client cannot enforce scheduling review, access-loss releases or shift-end checks.

| Tables | Purpose |
| --- | --- |
| Shift, ShiftSeries, ShiftTemplate | A concrete occurrence stores an instant range, staffing bounds, claim window, creator, optional priority member, category IDs and captured labels. A series stores zone, rule, anchor and cursor. Its unique ordinal survives exceptions. A template is a standalone immutable definition. |
| ShiftAssignment | Membership, numbered position, claimed time, interval, state, release time, notice, remaining availability and resolution. The partial unique slot index prevents overbooking. Deferred triggers enforce shift state, matching times and capacity. A GiST exclusion rejects simultaneous active assignments. |
| ShiftExchange, ShiftProposal | Direct or public exchange, optional swap, consenting receiver, state and outcome. Proposed shifts retain requester, revisions, decisions and optional publication link. |
| SchedulePolicy, PartnerAvailability | Versioned business settings, optional member preferences, dates and in-app opt-outs. Missing settings use [defaults](SHIFT_MANAGEMENT.md#provisional-operational-defaults). |
| ShiftWork | Session primary key and nullable assignment. Many work sessions may use one assignment. A null assignment records new unscheduled work. A missing link preserves earlier history. Stores variance, provisional end, continuation, extension request and reported departure. |
| ScheduleEvent | Immutable actor, target, action, timestamp and protected snapshots. Public audit metadata omits private text. Existing clock requests and decisions preserve the time review trail. |

All scheduling tables block deletion and truncation. Additional [inspection views](PGADMIN.md#inspect-scheduling) have explicit read grants. The permission helper refreshes them on migration.

## Environment separation

| Database | Local schema owner | Purpose |
| --- | --- | --- |
| revty_development | revty_dev | Workspace for the owner or optional fictional team. |
| revty_test | revty_tester | Disposable data for automation and test inspection. |
| revty_production | None configured | Name reserved for later. No live connection or automatic setup. |

The generated bootstrap login owns the local databases and marks each with an installation identifier. The checked CLI provisions local roles, revokes public database access, deploys versioned application migrations and installs the local-only inspection views and grants. The development editor trigger is also part of this local provisioning. The application schema has thirty-six tables plus Prisma's migration ledger. The separate inspection schema has no credential-bearing tables.

Resets operate only on the verified target's public and inspection schemas. They remove **all** records in those schemas including audit data, rebuild the schema and restore grants. These are operator-only local development tools. Never reset valued or historical data. An explicit development phrase is required. Tests use a different login, cannot connect to development and do not run the development reset.

## Proposed relationships only

- Future shift tasks can reference shifts, assignments and stable activity IDs.
- Financial periods belong to the business. Revenue, expenses and reserve transactions reference the business and applicable periods. Compensation distributions link immutable period calculations to participation and memberships. Keep ownership allocations distinguishable from labor.
- Traceable adjustments reference affected historical records and their own approval trail. Resolve effective dates before implementation. Never rewrite locked periods.
- Reports derive from versioned period inputs, distributions, time records and adjustments. Research measurements identify business, observation period, method, assumptions, units and provenance. Preserve counterevidence.

These are design notes. None of these future tables exists. Use exact decimal arithmetic or integer minor units with an explicit scale. No authoritative financial arithmetic in binary floating point.

## Migration and recovery

Deploy reviewed SQL using `npm run db:migrate` and `npm run test:db:migrate`. Generate future migrations in a separate disposable design environment with a dedicated Prisma shadow database. The local application roles cannot create databases. Review SQL, including partial indexes and triggers, before application. Do not use schema push or resets on valued data. For a breaking change, document impact, backup and test restore, additive migration and backfill, verification, code switchover, rollback and delayed removal. Financial records need at least seven years of retention. See [security](SECURITY.md).

## Pass 5A communication records

[Migration 6](../apps/api/prisma/migrations/20261222050000_messaging/migration.sql) adds 14 tables without replacing prior application tables or backfilling any messages. Use the guarded migration commands so [inspection grants](PGADMIN.md#inspect-messaging) are refreshed. Default rooms are established on demand. Times are instants. Messaging operations and direct test timestamps use transaction-local UTC after authentication.

| Records | Relationships and integrity |
| --- | --- |
| ChatRoom | Business plus canonical key is unique. A direct key orders both user IDs. Occurrence plus kind permits one discussion and a separate announcement feed. Group keys are null. |
| ChatMember, ChatMemberEvent | One current private relationship per room and account. Entry sequence and exit control visibility. Immutable events record joins, transfers and departures. Active business roles and shift positions determine other audiences dynamically. |
| ChatMessage, ChatRevision | Sequence and room indexes support ordered history. Author and creation indexes narrow search. Replies reference an original. Identity and chronology are protected. Version snapshots preserve edits, removals and reasons. A partial index covers visible shared pins. |
| ChatMention, ChatReaction | Participant references and unique message/user or message/user/emoji keys. Reaction withdrawal changes its active flag. |
| ChatState, ChatSetting | Personal pin, archive, alert mode and read cursor per room. A trigger prevents moving backwards. Business-time quiet hours and announcement preferences apply per account. |
| ChatAnnouncement, ChatReceipt | A single bulletin row per message. Immutable acknowledgment per version and account. Prior receipts remain after a revision. |
| ChatReport, ChatDecision | Protected evidence and explanation, current status and version, append-only decisions and clarification. No private text in ordinary AuditEvent. |
| ChatCommand | Monotonic command sequence, account-scoped request ID, digest and result reference. The replay table contains no submitted text. |

The existing TimeNotice key groups chat activity by recipient and room. Access is checked before delivery and before display. [Retention and private access](MESSAGING_PRIVACY.md) are separate from financial history. Keep the migration and stored messages if rolling the client back to 0.5.0. Stop writes first, preserve a private backup and prefer a forward correction. Do not drop the new records or run a development reset.

## Tasks and historical integrity

The additive [seventh migration](../apps/api/prisma/migrations/20261223060000_tasks/migration.sql) leaves prior tables and values intact. There is no conversion of existing activity text into tasks.

| Relation | Purpose |
| --- | --- |
| TaskTemplate | Library definitions, series, per-person and shift plans with zone, cursor and version |
| Task | One responsibility or occurrence with stable ID, business, optional shift, category, creator, lifecycle, timing, version, review flag and validated definition |
| TaskAssignment | Current and ended responsibilities, claims and transfers with source and time |
| TaskItem | Ordered required and optional items with worker, completion time and note |
| TaskDependency | Explicit predecessor edge with original author and a reasoned waiver or removal |
| TaskRecord | Typed contributions, attribution, assistance, delays, exceptions, handovers, submissions, verification and concerns with original and resolution fields |
| TaskEvent | Immutable chronological actions and restricted revision snapshots for tasks and templates |
| TaskMessage | Stable reference between an authorized post and task |
| TaskSetting | Partner preference for optional task alerts |

An occurrence is a task with a template and ordinal for calendar generation. Rosters use existing membership keys. Shift work, categories and optional activity references preserve context. Partial unique indexes enforce one current assignment per person and task, one active edge per pair and one open handover or verification per kind. PostgreSQL guards capacity, inserted edges, protected history and completed steps. Service versions, command replay rejection and transaction locking protect competing changes. Archived and cancelled records remain available.

Apply with the [Windows upgrade steps](../README.md). If an upgrade fails, stop writes, preserve the database and inspect migration status. The prior application can ignore the additional tables for read-only diagnosis. Avoid older schedule or membership writes that would bypass reconciliation. Correct forward in an isolated copy before resuming. Never drop the new tables to undo an application update. See [inspection guidance](PGADMIN.md).

## Pass 6A migration

[20261224060000_training](../apps/api/prisma/migrations/20261224060000_training/migration.sql) adds four tables and an optional task assignment position. No operational values or prior checksums are rewritten.

| Storage | Purpose |
| --- | --- |
| LearningCategory | Business-specific names and retirement alongside standard categories |
| LearningItem | Stable business identity, kind, optimistic version, pin and archive status |
| LearningRevision | Immutable numbered content, modules, questions, answer definitions, prerequisites, dates, stage, change type, author and explanation |
| LearningRecord | Append-only ordered events with actor, subject, version, parent record, work reference, validity dates and typed detail |
| TaskAssignment.slot | Nullable for legacy work, unique for an occupied task position |

The application validates JSON structures in [the shared schema](../packages/shared/learning.ts) and related records within the business. Enrollment, module, attempt, decision, completion, verification, award, reviewer scope, acknowledgment, improvement, peer activity and authorization history use distinct event kinds. Database checks protect decision independence, single decisions, deduplication keys and immutable history. Work links are polymorphic and checked by application logic. Shift and task definitions persist optional access fields and explicit procedure revision IDs. Task and schedule events preserve restoration choices.

Apply the forward migration with the documented management commands so inspection grants refresh too. Never drop history to downgrade. For recovery, stop writers, restore a verified pre-upgrade backup into an isolated compatible database and reconcile later records before any separately approved replacement.

## Pass 6B additions

[Decisions](../apps/api/prisma/migrations/20261224070000_decisions/migration.sql) adds ten tables and extends the existing room-kind check. [Membership clock](../apps/api/prisma/migrations/20261224071000_membership_clock/migration.sql) records arrivals with a null prior status. There is no rewrite of legacy account timestamps. The migrations assume a single business and no preexisting live ballots.

- Idea holds identity, kind, optimistic version, state and unique room. Immutable IdeaRevision rows snapshot content, reference IDs, estimates and template or category wording. IdeaOption stores changes to stable defaults and custom entries. IdeaPreference stores individual alert settings.
- IdeaEvent ties an actor and sequence to an exact revision. Typed commands write invitations, consent, recommendations, decisions, moderation, plan amendments and outcomes. Management-only rows are filtered out of public projections. IdeaTask preserves generated-step uniqueness and links to actual work. JSON references are checked on write. Core relationships use foreign keys.
- AdvisoryBallot stores immutable wording, choices and schedule, then protected terminal status and counts. A partial index limits active ballots per revision. Elector fixes the roster. Selection references the composite ballot/user key and stores only the latest effective choice and version. EligibilityChange appends membership boundary evidence independently of legacy profile timestamps.
- History protection triggers reject normal destructive operations on revisions, events, links, electorate and eligibility evidence. The [inspection guide](PGADMIN.md) covers aggregate reconciliation.

Apply migrations with the app stopped. Prisma deploy and inspection grants use the local identity guard. Retain a private pre-upgrade backup before operational use. For a failed upgrade stop writes and diagnose migration status. Preserve the database and use a tested private restore or corrective migration. Do not drop protected tables to downgrade or run the previous app against new room kinds.

## Pass 6C · simulation history

The [eleventh migration](../apps/api/prisma/migrations/20261224080000_financial_models/migration.sql) adds Experiment (business, kind, current revision, fixture and archive state) and Edition (immutable unique revision number per experiment, author, time, version, optional source edition, proposal month, publication flag, input and result JSONB). Source references support comparisons. A model contains the rate pair and change assumptions. A year contains fictional person IDs, twelve dated-by-position input sets, optional saved monthly references, retention and reserve assumptions. The matching result contains monthly allocations, reserve movements, individual time and distributions, effective shares and reconciliation. No fictional identity is linked to an operating member.

The original SimulationRevision layout is preserved. Revised input embeds rates and optional model edition and source revision. Existing rows require no backfill. Insert triggers check allocations, model references and version consistency. Application validation additionally checks schema, source access, stable identities, totals and time. Revision locks prevent in-place changes. The new [inspection views](PGADMIN.md) project numeric evidence for local verification.

Run the ordinary migration command. Preserve both tables and all historic revisions during recovery. An older application cannot interpret newly created engine versions. Prefer a compatible forward fix. Do not drop the new history to run an older binary.

## Pass 7 · operational history

[Migration 12](../apps/api/prisma/migrations/20261225070000_ledger/migration.sql) adds two relations without a prior-row rewrite. **FinanceEvent** is ordered, append-only and business-scoped. UUID request uniqueness, references to actor, source and proposal, paired journal legs, date, cents and JSONB attributes preserve the input and effect. Partial indexes protect single claim postings, reversals and series occurrence identities. Built-in accounts and categories are shared constants. Later additions, protection targets and preview references are immutable events. Compute balances from the journal. No mutable balance cache or period close exists.

**FinanceFile** maps a unique event to a random UUID, constrained format and private bytea up to 10 MiB. A later attachment is a fresh event. Neither relation is granted to the local inspection roles. [Inspection views](PGADMIN.md#inspect-pass-7-operational-finances) use explicit columns. The schema owner remains privileged.

For the additive update stop the previous app, preserve a consistent private backup, use the guarded migration runner and build 0.7.0. If it fails stop writes, keep both tables and inspect migration status. Earlier clients ignore financial records. Restrict any older client to isolated read-only diagnosis. Correct forward or reconcile later records against a verified isolated restore before any separately approved replacement. Never remove events to downgrade. See [evidence recovery](FINANCIAL_TRANSPARENCY.md).

## Resource history · migration 20261226070000_resources

One additive ResourceEvent table references Business, User, optional original ResourceEvent, optional item definition and existing FinanceEvent. UUID command identity and ordered sequence separate duplicate retries from simultaneous decisions. An immutable trigger protects update, delete and truncate. Unique indexes protect internal numbers, reversal and count approval. The locked service validates allowed fields and typed business references and computes quantity and allocation effects. JSON contains operational attributes. It is never a journal balance. Projection rules live in [shared resources](../packages/shared/resources.ts).

Preserve a private backup before upgrade. Run the native migration command, verify the [inspection queries](PGADMIN.md) and rebuild before reopening writes. No earlier migration or record needs replacement. If verification fails, stop writes and retain the table, events, migration history and previous records. Restrict prior clients to isolated read-only diagnosis because they cannot emit reconciliation notices. Correct forward or reconcile against a verified isolated restore before any separately authorized replacement. Never delete new history to roll back.
