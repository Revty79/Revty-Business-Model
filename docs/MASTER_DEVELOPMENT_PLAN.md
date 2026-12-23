# Master development plan

Revty Business Model is an independent, mobile-first proof of concept for testing a voluntary, equal-time compensation model. Evaluate sustainability, fairness, productivity and benefit to everyone. Preserve unfavorable evidence and historical integrity. The [permanent principles and financial specification](BUSINESS_MODEL_SPECIFICATION.md) govern every pass.

| Pass | Planned work | Boundary or evidence |
| ---: | --- | --- |
| 1 | Project foundation, authentication and architecture | Version 0.1.0. Prove local installation, secure roles, audit history, responsive shell, database isolation, repeatable fixtures, guarded resets and optional visual database inspection. |
| 2 | Financial calculation engine and interactive business simulator | Version 0.2.0. Exact calculations, eight examples, owner-only scenario revisions and comparisons, inspection and 10,000 seeded cases. Review the provisional zero-time treatment. |
| 3 | Partner management and invitations | Version 0.3.0. Profiles, directory, scoped membership history, recommendations, private links, onboarding and departure. Includes calendar-hour simulator warnings. |
| 4 | Clock in/out and timekeeping | Version 0.4.0. Home clock, pauses, activities, accepted and projected time, independent reviews, disputes, team transparency and notifications. |
| 5 | Shift creation, scheduling and claiming | Version 0.5.0. Voluntary shifts, templates, recurrence, claims, exchanges, additional opportunities, coverage, attendance and time review. |
| 5A | Team messaging and attendance refinement | Version 0.5.1. Personal attendance, scoped discussions, announcements, reporting, delivery and inspection. See the [completion report](PASS_5A_REPORT.md) and [guide](TEAM_MESSAGING.md). |
| 6 | Tasks, responsibilities, dependencies and accountability | Version 0.6.0. Voluntary claims, shift duties, verification, operational delays and handovers. See [task management](TASK_MANAGEMENT.md) and the [completion report](PASS_6_REPORT.md). |
| 7 | Revenue, expense and reserve management | Record simulated activity and supporting detail. |
| 8 | Live estimated earnings and financial transparency | Explain estimates and protect private information across roles. |
| 9 | Monthly reconciliation and closing | Preserve inputs, locked results and correction history. |
| 10 | Reporting and Excel exports | Produce verifiable summaries and exports. |
| 11 | Proof-of-concept measurements and traditional compensation comparisons | Document assumptions, outcomes and evidence against the model. |
| 12 | Mobile usability, notifications and PWA installation | Validate device flows and consent. |
| 13 | Security, backup and regression verification | Test recovery in isolation, access controls and locked history. |
| 14 | Home server deployment and controlled testing | Separate authorization required before any Ubuntu, Docker or Caddy changes. |

Passes 1–6 including 5A are implemented. The additional planning table below preserves the original proposals. See [Pass 5](PASS_5_REPORT.md) and the [scheduling guide](SCHEDULING.md). See [Pass 4](PASS_4_REPORT.md), [timekeeping](TIMEKEEPING.md), [review rules](TIME_REVIEW_AND_CORRECTIONS.md) and [participation](PARTICIPATION_CALCULATIONS.md). See [Pass 3](PASS_3_REPORT.md) and the [partner guide](PARTNER_MANAGEMENT.md). See the [Pass 2 report](PASS_2_REPORT.md) and [owner guide](SIMULATOR_GUIDE.md). Pass 6A and the remaining milestones through 14 are plans and each requires separate authorization. No public release, financial transfers, payroll, subscriptions or bank integrations are authorized by this plan. Review [open questions](OPEN_QUESTIONS.md), [decisions](DECISION_LOG.md) and [verification](TESTING.md) before starting another pass.

## Additional features approved for planning · 2026-12-22

Keep Pass 4 focused on timekeeping. The milestones below are proposed delivery points for the ten additions. Review each with the owner before implementation. Lettered milestones can be tested separately without renumbering the core passes.

| Milestone | Feature | What to demonstrate in the fictional workspace |
| --- | --- | --- |
| 5A | Team messaging | Coordinate a shift in a team conversation without sharing phone numbers. Verify membership access and mute controls. |
| 6A | Business knowledge base | Publish a procedure or training guide, link it to a task and retrieve an earlier version. Partners can search current guidance. |
| 6B | Partner suggestion box | Submit a named improvement idea and follow its status through a management response. |
| 6B | Business proposals | Turn a suggestion or new opportunity into a proposal with estimated cost, effort, benefit and risks. Record the owner's decision and rationale. |
| 6B | Advisory voting | Invite partners to vote once per proposal, close the poll and show the tally alongside the owner's final decision. Votes cannot authorize spending or alter ownership. |
| 7A | Equipment inventory | Track purchases, condition, assignments, returns and maintenance. Link to an existing expense without counting the purchase twice. |
| 8A | Participation forecasting | Preview a proposed shift using explicit assumptions for team hours and revenue. Show changes to personal and team shares separately from accepted time and live estimates. |
| 11A | Business opportunity simulator | Compare candidate businesses using startup costs, monthly expenses, expected sales and staffing. Show break-even sales and projected partner earnings under the same 10/20/70 rules. |
| 11A | Financial sustainability forecast | Project operating cash and reserves separately across multiple months. Show the first unfunded month under baseline and stress scenarios, including the effect of owner funding. Never assume automatic reserve access. |
| 11B | Anonymous feedback | Collect voluntary feedback separately from named suggestions. Test for identifying metadata, timing and small-group disclosure. Explain anonymity limits before submission and withhold unsafe results. |

Test the whole workflow with fictional data. A partner should be able to propose an opportunity, gather advisory votes and compare financial scenarios without changing any operational balances. Label forecasts and observed results separately in reports. Include the additions in mobile checks in Pass 12 and access, privacy, backup and recovery tests in Pass 13 before controlled use.

## Database testing through future passes

Keep development in `revty_development` and automation in disposable `revty_test`. Reserve `revty_production` for future documentation and separately authorized provisioning only. Keep the optional [pgAdmin profile](PGADMIN.md) local and disconnected from production. Require explicit confirmation for a development reset.

Build future fictional scenarios in stages using the stable people, relationships, identifiers and clock in [fixtures](../apps/api/src/fixtures.ts). Use the guarded test demo for the fictional team and keep registered users separate from saved simulator participants. Use [the test-only working histories](../apps/api/src/time/fixtures.ts) from Pass 4. Use the [test schedule](../apps/api/src/schedule/fixtures.ts) from Pass 5. Continue the [messaging examples](../apps/api/src/messages/fixtures.ts) from Pass 5A and [task workflows](../apps/api/src/tasks/fixtures.ts) from Pass 6 in the same disposable test environment. Introduce revenue transactions, operating expenses and reserve balances in Pass 7, and compensation distributions with closed periods in Pass 9. Keep the Pass 2 hypothetical profitable, break-even, loss and zero-time cases independent from operational activity. Extend historical comparisons to multiple years in Pass 11. Each stage needs repeatability and isolation tests before use. The simulator creates no time entries, real participants or ledger balances.
