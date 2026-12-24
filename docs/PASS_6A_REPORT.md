# Revty Business Model 0.6.1 · Pass 6A

24 December 2026 · Native Windows · Local proof of concept

## 1. Implementation summary

Working partners can find instructions, arrange peer learning, complete versioned assessments and inspect responsibility-specific requirements. Management can verify evidence, review coverage and selectively restore work. Existing scheduling, timekeeping, messaging and task workflows remain available. The active financial engine is unchanged.

## 2. Changed files

This pass extends the previously synchronized Pass 6 baseline `ed8838d7652e62a25b803451abb7cfe69efa82f4`. It includes 88 files. The [master plan](MASTER_DEVELOPMENT_PLAN.md), [decision log](DECISION_LOG.md) and [changelog](CHANGELOG.md) retain the earlier remote planning additions.

<details><summary>Release file inventory</summary>

- `AGENTS.md`
- `README.md`
- `apps/api/package.json`
- `apps/api/prisma/migrations/20261224060000_training/migration.sql`
- `apps/api/prisma/schema.prisma`
- `apps/api/src/schedule/actions.ts`
- `apps/api/src/schedule/management.ts`
- `apps/api/src/schedule/store.ts`
- `apps/api/src/seed.ts`
- `apps/api/src/tasks/actions.ts`
- `apps/api/src/tasks/creation.ts`
- `apps/api/src/tasks/handover.ts`
- `apps/api/src/tasks/store.ts`
- `apps/api/src/time/actions.ts`
- `apps/api/src/time/core.ts`
- `apps/api/src/time/routes.ts`
- `apps/api/src/training/actions.ts`
- `apps/api/src/training/assessment.ts`
- `apps/api/src/training/eligibility.ts`
- `apps/api/src/training/fixtures.ts`
- `apps/api/src/training/library.ts`
- `apps/api/src/training/peers.ts`
- `apps/api/src/training/publication.ts`
- `apps/api/src/training/restore.ts`
- `apps/api/src/training/review.ts`
- `apps/web/package.json`
- `apps/web/src/Dashboard.tsx`
- `apps/web/src/main.tsx`
- `apps/web/src/messages/Tools.tsx`
- `apps/web/src/partners/Profile.tsx`
- `apps/web/src/schedule/Calendar.tsx`
- `apps/web/src/schedule/Editor.tsx`
- `apps/web/src/schedule/Management.tsx`
- `apps/web/src/schedule/ShiftClock.tsx`
- `apps/web/src/schedule/base.tsx`
- `apps/web/src/tasks/Detail.tsx`
- `apps/web/src/tasks/Editor.tsx`
- `apps/web/src/tasks/common.tsx`
- `apps/web/src/time/Clock.tsx`
- `apps/web/src/time/Time.tsx`
- `apps/web/src/training/Builder.tsx`
- `apps/web/src/training/Learning.tsx`
- `apps/web/src/training/Management.tsx`
- `apps/web/src/training/Peers.tsx`
- `apps/web/src/training/Training.tsx`
- `apps/web/src/training/Work.tsx`
- `apps/web/src/training/common.tsx`
- `apps/web/src/training/training.css`
- `docs/ANNUAL_SURPLUS_DISTRIBUTION.md`
- `docs/ARCHITECTURE.md`
- `docs/BASELINE_MODEL_REVIEW.md`
- `docs/BUSINESS_MODEL_SPECIFICATION.md`
- `docs/CHANGELOG.md`
- `docs/DATABASE_DESIGN.md`
- `docs/DECISION_LOG.md`
- `docs/FINANCIAL_MODEL_REVISION.md`
- `docs/FOUNDATIONAL_BUSINESS_PRINCIPLES.md`
- `docs/FUTURE_EXPERIMENTAL_INTERVENTIONS.md`
- `docs/KNOWLEDGE_BASE.md`
- `docs/MASTER_DEVELOPMENT_PLAN.md`
- `docs/OPEN_QUESTIONS.md`
- `docs/PARTNER_ONBOARDING.md`
- `docs/PASS_6A_REPORT.md`
- `docs/PGADMIN.md`
- `docs/QUALIFICATIONS.md`
- `docs/SCHEDULING.md`
- `docs/SECURITY.md`
- `docs/SHIFT_ELIGIBILITY.md`
- `docs/SHIFT_MANAGEMENT.md`
- `docs/TASK_MANAGEMENT.md`
- `docs/TASK_RESTORATION.md`
- `docs/TESTING.md`
- `docs/TIMEKEEPING.md`
- `docs/TRAINING_MANAGEMENT.md`
- `infrastructure/manage.ts`
- `package-lock.json`
- `package.json`
- `packages/shared/index.ts`
- `packages/shared/learning.ts`
- `packages/shared/package.json`
- `packages/shared/schedule.ts`
- `packages/shared/tasks.ts`
- `packages/shared/time.ts`
- `tests/api.test.ts`
- `tests/learning-api.ts`
- `tests/learning.test.ts`
- `tests/upgrade.test.ts`
- `tests/workspace.spec.ts`

</details>

## 3. Database migrations

[Migration 20261224060000_training](../apps/api/prisma/migrations/20261224060000_training/migration.sql) is the eighth migration. Four learning tables hold categories, item identities, immutable revisions and ordered records. A nullable assignment slot supports specific responsibilities. Constraints and history protections supplement transactional validation. No learning history was fabricated on upgrade. See [database design](DATABASE_DESIGN.md).

## 4. Task restoration verification

The API tests exercised none, all eligible and selected restoration, including concurrent manager submissions. Each race yielded one success and one stale rejection. Tests preserved checks, attribution, closed handovers, dependencies, completed work and accepted time. They rejected missing exceptional explanations and stale previews and identified a revoked requirement. Reopening never recreates claims.

In Summit Studio the owner selected **Pack gallery sleeves**. Its original contribution and one of two steps remained. **Verify gallery list** remained completed. **Check packet labels** stayed cancelled. The inspector recorded one restored and three excluded. See [restoration instructions](TASK_RESTORATION.md).

## 5. Knowledge base

The [library](KNOWLEDGE_BASE.md) supports searchable structured content, standard and custom categories, tags, pins, bookmarks, FAQs, recent activity and partner corrections. The final fictional seed contained 20 published articles, 10 procedures, six courses, three qualifications and a private draft.

## 6. Document revision behavior

Drafts and pending reviews coexist with the effective publication. Published revisions retain their original identity, author, change reason and effective time. Management can compare and restore as a new revision. Acknowledgment identifies an exact version and never conveys legal or financial consent. The restricted test inspector saw two versions of **Verify gallery packets**. A restored task linked to the current seeded instructions. Existing step records do not update when an author changes a procedure.

## 7. Training and assessments

[Peer learning and courses](TRAINING_MANAGEMENT.md) support voluntary topic listings, requests, scheduling by consent, activity records, course assignments with reasons, enrollment, module progress, prerequisite checks, objective grading and independent written or practical decisions. Tests exercised failed attempts, retakes, conflicting prerequisite publications, material revisions, teaching and learning on existing clocks and editable summaries. Neither enrollment nor completion creates working time.

## 8. Qualification eligibility rules

[Qualifications](QUALIFICATIONS.md) require current evidence when explicitly applied. Common and position-specific rules support all, any and optional preferences. Tests covered local-midnight validity, daylight saving changes, overnight work, expiration during work, future renewals and gaps. Revocation and suspension preserve past evidence. Management has no automatic exemption.

## 9. Shift and task integration

The server checks applicable [position conditions](SHIFT_ELIGIBILITY.md) at claim, exchange, assignment, transfer and restricted work actions. Roster changes preserve history and prompt review when supervision fails. Supervised seats do not count toward the independent minimum. The demo verified that a partner with no console authorization completed the specified course, received the internal credential and voluntarily claimed the previously restricted shift. A different role required external evidence. A credential expiring before a commitment produced an affected staffing warning.

## 10. Reviewer permissions

Owners may scope an eligible peer to an item. Management authority alone cannot verify one's own competence. A practical reviewer must meet the applicable qualification. An existing time-review permission provides no training access. Independent verification of original external evidence can establish initial coverage. A sole applicant cannot self-approve. Tests covered unauthorized review, missing checks, successful independent review and separate supervision feedback.

## 11. Privacy protections

The server filters drafts, restricted material, personal browsing, session arrangements and private assessments. Answer definitions remain server-side. Detailed responses, identifiers and private notes are excluded from general notices and inspection. Use shared activity text responsibly. No new document upload or external credential service was introduced. See [security](SECURITY.md).

## 12. Database inspection verification

The local PostgreSQL inspection role read all 12 new summary views on each non-production database. The development editor also had read-only access to these views. Neither role had access to the four underlying learning tables. There were 58 inspection views in total. After the demo, checks confirmed two procedure versions, one complete enrollment, one partial enrollment and a selective reopening. These were direct PostgreSQL checks with the restricted roles. The optional pgAdmin interface was not started or tested visually in this pass. See [pgAdmin](PGADMIN.md).

## 13. Financial regression

Compared the calculation, month, examples, rules and existing financial tests to Pass 6 with no changes. The separate engine command passed all 40 tests, including the existing 10,000 seeded randomized scenarios. The original monthly simulator remains fixed at 10/20/70. Saved simulations and accepted time survived migration. Annual surplus values are a future regression specification only.

## 14. Automated results

| Check | Result |
| --- | --- |
| TypeScript and production build | Passed |
| Vitest | 242 passed across 10 files, including the single randomized run |
| Playwright | 65 passed in Chromium |
| Ordinary cases | 241 plus 65 = 306, preserving the 269 earlier cases |
| Dependency audit | Zero reported vulnerabilities |
| Combined release command | Exit code 0 |

After the combined run, the disposable seed gained an in-progress course example and an explicit specialist task requirement. Type checking, build, isolated seed, database checks and demo journeys were repeated on that final fixture. The ordinary API and browser suites construct their own workspaces. See [testing](TESTING.md).

## 15. Browser results

Publishing, searching and bookmarking passed at 360, 390, 430, 768, 1024 and 1440 pixels. The partner check verified unavailable administration and no promotional training copy. Automated accessibility checks covered the knowledge search at 390 and 1440. Inspected mobile, desktop and dark-mode screenshots. A first separate demo run timed out on an exact form-label selector. Using the named combobox resolved it. The complete demo rerun passed, including the 360-pixel partial learner, 390-pixel claim journey and owner coverage and restoration checks. The local development sign-in page returned 200, displayed 0.6.1 and produced no browser errors.

## 16. Database preservation

Applied the migration to an isolated populated Pass 6 database. Compared original fields across 59 tables, membership history and monthly participation. Examples retained include 10 accounts, 121 audit events, eight simulations and revisions, 82 sessions, 209 clock events, 45 shifts, 59 messages and 38 tasks. The actual local development upgrade preserved all original values and local configuration. No development seed or reset ran.

After upgrade, the disposable fixture contained 51 shifts, 42 tasks, 40 learning items, 41 revisions and 12 learning records. Repeating the seed and declining a demo reset left all 63 test tables unchanged. Comparing development before and after those operations found no differences across 63 tables. The demo lock also refused a competing management action. Production and the home server were untouched.

## 17. Limitations

- Session scheduling supports two people and one proposed time. Discuss changes through Messages, cancel and request another time. There is no calendar synchronization.
- Issuer authenticity, operational necessity, the quality of teaching and safe real-world work require human judgment. The application cannot verify physical activity. A reviewer or supervisor may be unavailable.
- Search and coverage currently use a scoped snapshot suited to a small team. Large-library load, assistive technology beyond automated checks, other browser engines, physical devices, external issuers and production deployment have not been qualified.
- Activity descriptions become part of existing time history. Store sensitive evidence separately. Acknowledgments and past assessments remain evidence of their own versions.
- Fictional local tests cannot establish business viability or prove the absence of behavioral influence.

## 18. Windows startup

From PowerShell in the project folder, run `npm.cmd run local:start`. Use the existing account at [local Revty](http://127.0.0.1:4317). For another Pass 6 installation, follow the [upgrade sequence](../README.md) first. Docker is optional. The normal workspace contains no automatic demonstration records.

## 19. Demonstration

Run `npm.cmd run demo` in another terminal. Only confirm **DEMO revty_test** when ready to replace the disposable test data. Open [Summit Studio](http://127.0.0.1:4397) and use the temporary accounts printed in that terminal. Keep passwords private. Stop the demo with Ctrl+C before running automation. All practice instructions and credentials are fictional.

## 20. Manual evaluation sequence

1. As partner1, open **Training → My Training** and compare the two versions of **Verify gallery packets**. Acknowledge the current version. Search for proofing and bookmark a procedure.
2. Under **Peer learning**, request a session with the listed studio instructor. In a separate browser profile sign in as manager1 to respond. At the agreed time each person can record their own activity on their own work clock.
3. Open **Schedule → Available Shifts → Mock console practice**. Follow **Mock console authorization** to **Equipment familiarization**. Choose **Select Preview and match the code**, submit and return to the shift. Claim voluntarily.
4. As partner2, resume the introductory course and inspect pending verification. As owner, review **Training Management** and **Qualification Management**. Look for **Courier coverage review**, the expired credential and the practical request. Inspect **Supervised gallery workshop** and the recorded **Joint proof review**.
5. Open **Schedule → Schedule Management → Manage shifts** and filter for cancelled shifts. Find **Gallery restart**. Review the preview, select only **Pack gallery sleeves**, confirm and compare the task history, procedure link and dependency list. Check the inspection summary.
6. Verify no new clock session or pay difference arises from assessment or restoration. Compare an unchanged financial reference example.

## 21. Readiness

Pass 6A is ready for owner evaluation. The planned Pass 6B remains separate and has not begun. No release to a remote runtime or financial implementation is authorized by this report.

## Experimental integrity supplement

1. The application preserves voluntary learning, neutral eligibility explanations and operational notices. Ordinary work starts unrestricted.
2. The promotional opportunity dashboard, earning recommendations, rankings, achievements, automatic low-participation assignments and engagement nudges were omitted. Peer learning replaced the proposed opportunity-oriented navigation. Required training needs an operational reason.
3. Historical time, equal accepted hours, voluntary participation, separate ownership and the original exact monthly calculations remain protected.
4. The [baseline review](BASELINE_MODEL_REVIEW.md) classifies current functionality. Live comparisons, attendance displays, first offers, notifications and discretionary assignments may influence behavior.
5. The owner should review those effects and any proposed [future intervention](FUTURE_EXPERIMENTAL_INTERVENTIONS.md) before separate authorization.
6. Real outcomes, retention and long-term sustainability remain unmeasured. Preserve unsuccessful outcomes and contrary evidence.

## Permanent owner revision

- [Foundational principles](FOUNDATIONAL_BUSINESS_PRINCIPLES.md) adopt equal inherent value and identical financial weight for every accepted hour. Teaching and learning share normal approval rules.
- Peer-directed training now includes voluntary skills, bilateral requests, joint sessions, recorded knowledge transfer and narrowly authorized competency confirmation.
- The [financial revision](FINANCIAL_MODEL_REVISION.md) documents the full nonnegative combined 50% limit, derived worker remainder, immutable configuration history and proposed safeguards. The [annual surplus specification](ANNUAL_SURPLUS_DISTRIBUTION.md) preserves the $600,000 example and $60,000 distribution by 8,000 accepted annual hours.
- Pass 6C follows 6B and precedes 7. Passes 7 through 11 now cover configuration, reserve and annual distribution responsibilities. No later pass began.
- The old permanent percentage prohibition is superseded. Its original fixed simulator remains the reproducible control. The integrity supplement overrides conflicting promotional requirements.
- Open decisions include profit-base confirmation, notice and activation, departing partners, zero annual hours, continuity protection and carry-forward. Retention creates no compensation guarantee.
- Later alignment is needed for fixed-split simulator and onboarding copy, dashboards, historical versions and eventual period configuration links. Review existing scheduling limits, productivity displays and reminders for unintended behavioral effects without removing approved functionality by default.
