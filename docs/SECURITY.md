# Security and integrity

This is a local proof of concept with separate simulation and recordkeeping areas. No banking, payroll, money movement, third-party authentication or public registration exists.

## Authentication

- The terminal command issues a random 32-byte bootstrap key, valid for 15 minutes. Reissuing replaces it. A transaction checks that no business exists, consumes the grant and creates the owner, settings and audit history. No API issues a bootstrap key. The database constrains singleton creation and owner uniqueness. Protect terminal and database access.
- Management invites regular partners. Only the owner can issue or renew a manager invitation. Login activation always takes the stored role. One email has one invitation record. Only explicit renewal or replacement rotates its 32-byte random code. A fresh link expires after 48 hours. Revocation, acceptance or loss of the issuer’s management access invalidates a pending link.
- The link carries its code in a URL fragment. The signed-out client clears the fragment and sends a POST body to preview. Preview discloses the intended name, message, business and role to the token holder. No invited email or digest is returned. Do not include secrets in messages. A link and matching email do not prove mailbox control. No external delivery occurs.
- Single-use acceptance and explicit current-version review are validated inside the locked workflow. The user, profile, membership, acknowledgment, acceptance, audit and sign-in commit together. Demo and automated test cookies use a distinct name from development.
- Passwords accept 12–128 characters. Argon2id uses a library-generated salt, 64 MiB, three iterations and one lane. Invalid credentials, unknown users and inactive users get the same message. Unknown accounts use a dummy hash. Password changes require the current password and revoke all sessions.
- Session secrets are random 32-byte opaque values. Only SHA-256 digests of session, invitation and setup secrets are stored. The session cookie is host-only, HttpOnly, SameSite Strict and expires after 12 hours. The server enforces the same absolute lifetime. HTTPS uses Secure and the __Host- prefix. Local HTTP is limited to the configured loopback origin. Logout deletes the session. Expired rows are pruned on successful login.
- Fastify enforces exact origin, JSON and a custom request header on mutations. Cross-origin access is not enabled. Helmet sets security headers on the compiled application. API responses use no-store. The default body limit is 16 KiB. Time commands accept up to 128 KiB for bounded lists and scenario saves up to 1 MiB. Login, setup, password change, invitation and acceptance have in-memory throttling of 10 requests per minute per IP per route. Limits reset on restart. No forwarded IP is trusted.

## Authority

| Capability | OWNER | MANAGER | PARTNER |
| --- | --- | --- | --- |
| Read own profile, change display name or password, read active roster | Yes | Yes | Yes |
| Invite a partner, see inactive members | Yes | Yes | No |
| Activate or deactivate a regular partner | Yes | Yes | No |
| Activate or deactivate a manager | Yes | No | No |
| Issue a manager invitation | Yes | No | No |
| Maintain business positions | All | Regular partners | No |
| Record departure or restore a former partner | Yes | No | No |
| Edit own personal profile and submit or withdraw own open recommendation | Yes | Yes | Yes |
| Review recommendations and convert open ones | Yes | Regular invitations only | No |
| Read membership history | All | Self and regular partners | Self |
| Grant or revoke manager authority | Yes | No | No |
| Administration page and business settings | Yes | No | No |
| Read, compare and manage hypothetical scenarios | Yes | No | No |
| Change ownership, own status or foundational percentages | No | No | No |

The server reloads session, membership and account status. Deactivation or departure deletes all sessions in the same transaction. Role changes take effect on the next protected request. A manager cannot target another manager or the owner. The roster excludes email and credentials. Business settings accept name, supported currency and time zone only. Future financial transparency must exclude credentials, secrets and unrelated private personal details.

## Timekeeping safeguards

An active member can operate only their own live timer. Live actions reject client timestamps. Manual bounds are validated separately. Current membership, session ownership, review eligibility, expected versions and conflicts are checked inside serialized transactions. Deactivation or departure ends an open session at the server time and requires reconciliation.

Only qualifying managers or the owner can initiate changes for others. Active designated regular reviewers can review owner time only. A reviewer cannot independently approve their own request or time. The sole exception is a justified, confirmed owner override on the owner’s own request about their own time when no eligible reviewer exists. The eligibility query runs during the locked write. Loss of an eligible manager or designation is auditable. Override history and justification are shared with the team.

The team sees accepted summaries, completed activity text, effective hours and approved adjustments. Keep personal information out of shared fields. Pause notes and activity notes stay with the worker. Concern details are limited to the reporter, affected worker and authorized reviewers. Notification reads are scoped by recipient. The [inspection views](PGADMIN.md#inspect-timekeeping) omit private explanations and notes. No location tracking, external notifications, productivity scoring or automatic discipline occurs.

## Audit and operational limits

Successful state changes and their audit entries commit together. Credential failures create LOGIN_FAILED events without submitted email or password. Unknown users have no target UUID. Malformed or throttled requests are rejected before verification. Store only relevant IDs, changes and timestamps. No audit editing or deletion API exists. The database trigger also blocks update, delete and truncate statements. Database administrators retain privileged control. Keep secrets out of logs, Git, screenshots and tickets.

The bootstrap login owns the local databases. Development and test use separate non-superuser logins with schema ownership and no cross-environment connection grants. The development management commands require an exact loopback URL, generated installation marker, expected database name, role and database owner. Resets affect only public and inspection schemas. Development reset requires typed confirmation. No production profile exists. See [testing](TESTING.md) for guard coverage.

The application checks the live owner and business on every simulation request. Only inputs can be submitted for calculation. Saved revisions are append-only. Audit entries identify the action and scenario without copying user notes or results. Local database inspection permissions allow reading those snapshots, including notes. Use fictional names and keep sensitive information out of free text.

The optional pgAdmin service publishes only on 127.0.0.1. The inspection role sees selected tables and redacted views. The editor has those reads in development plus business-name updates recorded by a database trigger. No database account password is embedded in the imported server definitions. Keep the local configuration private, including all inspection credentials. Before hosting, separate migrator and restricted runtime privileges, restrict database ingress, require HTTPS, evaluate proxy-aware rate limits, establish safe account recovery and verify invite delivery and revocation policy. Never reuse a development database or seed credentials for hosting.

Private profile contact preferences require opt-in and the authority to manage that person. Email remains restricted to the signed-in account. Management can see prospective invitation addresses until acceptance. Regular partners see active profiles only. Recommendation authors can see their own submissions. Internal review notes are restricted to management. Management status reasons are stored separately. No free-text contact fields, invitation links, tokens, passwords or management reasons belong in membership audit changes. Operational roles cannot rewrite existing audit events or acknowledgments through the app.

Future financial records must remain available for **at least seven years**. Preserve original inputs, accepted participation, decisions, versioned calculations and correction links. Plan encrypted scheduled backups, separate off-device copies, protected key custody, access logging, monitoring and regular isolated restore drills. Verify record counts, relationship integrity, audit continuity and exact recomputation. A persistent volume and a successful restart do not establish backup recovery. No automated backup or recovery service is installed.

## Implementation references

- [OWASP password storage guidance](https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html) informed password hashing.
- [OWASP session management](https://cheatsheetseries.owasp.org/cheatsheets/Session_Management_Cheat_Sheet.html) informed opaque cookies and server-side expiry.
- [OWASP cross-site request forgery prevention](https://cheatsheetseries.owasp.org/cheatsheets/Cross-Site_Request_Forgery_Prevention_Cheat_Sheet.html) informed custom headers and origin checks.

## Schedule boundaries

Only authenticated active partners can use the schedule. Commands derive the actor from the server session under a write lock. Versions, server time, capacity, claim windows, membership and existing assignments are checked again before acceptance. Offers and invitations cannot assign someone. A manager reviewing an exception cannot bypass overlap or receiver consent. A reviewer designation grants no scheduling authority.

Shift descriptions, instructions, equipment and shift notes are team-visible. Keep personal details out. Release explanations, availability, proposal text and attendance decisions are restricted to the subject and management. Direct offers are limited to participants and management. Shared audit metadata and inspection views omit private explanations. Raw schedule records, internal snapshots and credentials have no inspection grant. Keep database owner credentials private. Reconcile the currently open clock and release future positions when access ends. Existing approval rules continue to protect accepted hours.

## Messaging and reporting

Review [the privacy model](MESSAGING_PRIVACY.md) and [moderation limits](MESSAGING_MODERATION.md). The existing authenticated session, origin and request checks apply. Both messaging endpoints validate the acting account. Strict schemas, role and room checks and message-to-room checks prevent using a copied identifier to bypass admission. IDs alone grant nothing. Access is recalculated for the recipient before persistent alerts display. React renders text, with explicit links only for HTTP and HTTPS URLs without credentials. Links open separately without an opener or referrer. Revty does not retrieve remote previews. Opening external web links can still disclose information to their destination.

Messages default to 4,000 UTF-16 code units. The optional local `CHAT_MESSAGE_LIMIT` accepts 100 through 12,000. Restart after configuration changes. Reads have a 4 KiB body limit and mutations 64 KiB. The local rate limits are 900 reads and 450 write requests per minute per IP and 100 new successful commands per account in a rolling minute. Duplicate requests are checked before the account limit. These thresholds are development defaults. General request logging is disabled. Never record message bodies, search queries or report explanations in logs, screenshots, bug reports or broad inspection tools. API responses use no-store. Privileged infrastructure access, backup privacy, physical device behavior and network deployment require separate review.

## Task access in 0.6.0

The authenticated business membership and role govern every task read and command. The server checks the viewer, version, command identity, allowed transition and affected users. Only active business members see published operational work. Owners and managers control templates, assignment, dependencies, waivers, verification and lifecycle. Independent verification excludes the submitter even for the owner. A time reviewer receives no task administration power.

Drafts, retired drafts, management notes and template definitions stay with management. Concerns and explanations of no alternative work are limited to the author and management. Team task descriptions, ordinary contributions, obstacle details, handovers, verification and operational exceptions are visible to active team members. Keep sensitive information out of these fields and out of task titles. Time activity notes remain subject to existing access rules. Restricted snapshots never enter general audit summaries or inspection views.

Sharing a task rechecks shift or General conversation access. Reading a post requires chat admission. Opening its link requires task visibility. Neither grants the other. A task reference or notification cannot restore prior access. Task tables are unavailable to inspection and editor roles. Ten read-only projections exclude draft content, free-form notes, disputes, message text and credentials. Treat identifiable operational metadata as sensitive.

## Training access

Use business-scoped server authorization for all learning, verification, schedule and task actions. Active partners see published team material and their own history. Management sees operational review records, restricted materials and outstanding evidence. The owner's reviewer grant applies to an individual item and requires current qualifications. A teaching offer, time-review authority or status as a supervisor alone does not grant management access.

Ordinary projections exclude private credential references of others, confidential reviewer notes and answer keys. A delegated peer receives pending responses only within authorized scope. External evidence requires independent management verification. Keep personal identifiers out of feedback, public material, messages, shared time descriptions and task notes. Do not upload credentials. Operational notices avoid answers, private references and scores. Skill listings are voluntary. Joint session records are scoped to the participants in the application. Database operators remain privileged.

Check [inspection restrictions](PGADMIN.md) and the [training guide](TRAINING_MANAGEMENT.md). These controls govern local records. They do not validate an issuer, enforce off-platform behavior, certify legal compliance or implement retention policy for real evidence.

## Idea and ballot boundary

[Ballot policy](ADVISORY_VOTING.md) uses authenticated, server-timed and serialized writes. A strict selection contains ballot ID, exact revision, choice index and prior own version. It accepts no arbitrary voter ID, weight or client cast timestamp. An authenticated request key prevents replay. Prior valid votes survive later loss of access. Only the owner records final business decisions. Management, training review and time review are separate authorities.

Never expose Selection, Elector, EligibilityChange, private report text, management notes or unsubmitted revisions through general APIs or inspection grants. Votes do not generate identifying notices or general audit payloads. Privileged operations, raw backups and small groups limit confidentiality. No claim of anonymity is made. Do not paste private material into shared fields. Canonical team rooms inherit membership and message reporting rules. Reporting an idea preserves evidence for review and does not silently delete an opinion.

## Pass 6C visibility

An authenticated active partner sees only the explicitly published model projection. Owners can preview that same projection. Public fields include proposed rates, previous percentages, dates, name, author, public description, change explanation and notice. Private drafts, internal links to unpublished models, private notes, monthly scenarios and simulated annual earnings remain owner-only. Assume earlier shared versions remain readable after archival.

The server checks authority and business on reads and writes, enforces future proposal months, recomputes results, rejects extra rate fields and audits changes. A stale writer must reload. Fixture and historical revisions remain immutable. Local inspection accounts are privileged observers of fictional finances, independent of web permissions. Keep inspection access private. Never put personal or confidential data in simulated names or free text.

## Financial recordkeeping

The server applies the active session, current role, business scope, mutation headers, submitted viewer, linked-event checks, bounded inputs and serialized write rules to [financial actions](FINANCIAL_APPROVALS.md). Owners control accounts, preview references, owner funding, reserves and journal corrections. Managers handle ordinary company activity, independent claim review, reimbursements and commitments. Partners inspect shared records and submit claims, trips and questions. Time and training reviewers gain no financial authority.

Use [the visibility matrix and recovery procedure](FINANCIAL_TRANSPARENCY.md). Private originals reside in PostgreSQL. An authenticated download rechecks authorization by random file ID. One private image or restricted PDF per event. Set REVTY_RECEIPT_MB to a whole 1–10 MiB per file, default 5. The route allows base64 transport overhead and limits write requests. Keep evidence and secrets out of Git, logs, audit changes and public fields. Restricted draft, trip and question events provide their own immutable history. Inspection roles cannot read raw event or file tables. Aggregate warnings and small groups can still allow inference. No public deployment or third-party transfer is authorized.

## Inventory

Inventory uses the existing active session and server role checks. Private fields stay out of inspection projections, audits and partner-facing records. Use only aliases in shared names and explanations. No uploaded evidence is copied from Financials. Read [custody and permissions](EQUIPMENT_MANAGEMENT.md).
