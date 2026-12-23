# Database design

PostgreSQL is authoritative. [Prisma schema](../apps/api/prisma/schema.prisma) and [initial migration](../apps/api/prisma/migrations/20261222000000_foundation/migration.sql) must be reviewed together. Prisma uses a generated ESM client and the PostgreSQL driver adapter.

| Record | Relationships and invariants |
| --- | --- |
| Business | UUID, name, creation time. Unique checked true singleton flag limits the installation to one business. |
| BusinessSettings | Business UUID primary and foreign key. One settings row created with the business. IANA zone defaults to America/Denver and currency to USD. No editable allocation data. |
| User | UUID, normalized unique email, display name, Argon2id password hash, AccountStatus (ACTIVE or INACTIVE), creation time. |
| Membership | UUID links business to one user. Unique user ID in this release. Role is OWNER, MANAGER or PARTNER. Partial unique index allows at most one OWNER per business. Application creation and mutation rules preserve the owner. |
| Session | UUID, user ID, unique secret digest, creation and absolute expiration instants. User and expiration indexes. Revocation removes session rows. |
| SetupGrant | Singleton ID 1, unique digest and expiry. Empty after successful owner setup. |
| Invitation | UUID, business, inviter, unique normalized email, digest, creation, expiration and acceptance instants. Reissuing rotates the pending code in place. Audit events preserve issue and acceptance history. |
| AuditEvent | UUID, optional business and actor, action, target type and UUID when known, selected JSON changes and occurrence instant. Actor can be absent on failed login. Indexes support business/time and actor lookup. Database trigger rejects updates, deletes and truncation. |

Use UTC instants in PostgreSQL `timestamptz(3)` and ISO 8601 over the API. Convert to the business zone for local dates. Future period records should preserve their zone, calendar bounds, currency and exact inputs. Current settings changes must never reinterpret a closed period. Restrictive foreign keys avoid cascading history loss.

## Environment separation

| Database | Local schema owner | Purpose |
| --- | --- | --- |
| revty_development | revty_dev | Workspace for the owner or optional fictional team. |
| revty_test | revty_tester | Disposable data for automation and test inspection. |
| revty_production | None configured | Name reserved for later. No live connection or automatic setup. |

The generated bootstrap login owns the local databases and marks each with an installation identifier. The checked CLI provisions local roles, revokes public database access, deploys the versioned application migration and installs the local-only inspection views and grants. The development editor trigger is also part of this local provisioning. The application schema has eight tables plus Prisma's migration ledger. The separate inspection schema has no credential-bearing tables.

Resets operate only on the verified target's public and inspection schemas. They remove **all** records in those schemas including audit data, rebuild the schema and restore grants. These are operator-only local development tools. Never reset valued or historical data. An explicit development phrase is required. Tests use a different login, cannot connect to development and do not run the development reset.

## Proposed relationships only

- A business has shifts. Shift assignments join shifts to memberships. Shift tasks belong to shifts and may reference assignments for accountability.
- Time entries belong to a membership and business, optionally an assignment. Corrections reference the original entry, actor, reason and approval. Preserve accepted participation across departure.
- Financial periods belong to the business. Revenue, expenses and reserve transactions reference the business and applicable periods. Compensation distributions link immutable period calculations to participation and memberships. Keep ownership allocations distinguishable from labor.
- Traceable adjustments reference affected historical records and their own approval trail. Resolve effective dates before implementation. Never rewrite locked periods.
- Reports derive from versioned period inputs, distributions, time records and adjustments. Research measurements identify business, observation period, method, assumptions, units and provenance. Preserve counterevidence.

These are design notes. None of these future tables exists. Use exact decimal arithmetic or integer minor units with an explicit scale. No authoritative financial arithmetic in binary floating point.

## Migration and recovery

Deploy reviewed SQL using `npm run db:migrate` and `npm run test:db:migrate`. Generate future migrations in a separate disposable design environment with a dedicated Prisma shadow database. The local application roles cannot create databases. Review SQL, including partial indexes and triggers, before application. Do not use schema push or resets on valued data. For a breaking change, document impact, backup and test restore, additive migration and backfill, verification, code switchover, rollback and delayed removal. Financial records need at least seven years of retention. See [security](SECURITY.md).
