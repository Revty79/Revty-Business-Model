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
| 6A | Knowledge base, peer learning, qualifications and eligibility | Version 0.6.1. See the [report](PASS_6A_REPORT.md) and [baseline review](BASELINE_MODEL_REVIEW.md). |
| 6B | Partner suggestions, business proposals and advisory voting | Version 0.6.2. See the [report](PASS_6B_REPORT.md), [voting controls](ADVISORY_VOTING.md) and [decision workflow](BUSINESS_DECISIONS.md). |
| 6C | Financial Model Configuration and Annual Surplus Distribution Engine | Version 0.6.3. See [verification](PASS_6C_REPORT.md), [configurations](FINANCIAL_MODEL_CONFIGURATION.md) and [annual calculations](ANNUAL_FINANCIAL_ENGINE.md). Support the full nonnegative ownership and growth range with a combined 50% cap. Derive workers as the remainder with a 50% floor. Preserve versioned configurations, history, audits and the original default. Add simulator controls, side-by-side comparisons, annual accepted-time and surplus simulations, hypothetical reserve retention scenarios and exact arithmetic regression tests. See the [financial revision](FINANCIAL_MODEL_REVISION.md) and [annual example](ANNUAL_SURPLUS_DISTRIBUTION.md). |
| 7 | Operational business finances | Version 0.7.0. [Ledger, cash flows, funding, expenses, evidence, reserves and aggregate allocation previews](OPERATIONAL_FINANCES.md). See [verification](PASS_7_REPORT.md). |
| 7A | Equipment inventory | Version 0.7.1. [Equipment](EQUIPMENT_MANAGEMENT.md), [inventory](INVENTORY_MANAGEMENT.md), [reservations](RESOURCE_RESERVATIONS.md), [maintenance](MAINTENANCE_MANAGEMENT.md) and [purchase links](INVENTORY_FINANCIAL_INTEGRATION.md). See [verification](PASS_7A_REPORT.md). |
| 8 | Live estimated earnings and financial transparency | Show current configuration, effective percentages, estimated individual monthly participation, estimated annual surplus participation and transparent reserve balances. Protect private information. |
| 8A | Participation forecasting | Planned. Compare proposed participation and assumptions separately from actual hours. |
| 9 | Monthly and annual reconciliation | Close monthly and annual periods. Reconcile reserves, retain protection, preserve historical participant eligibility, distribute surplus once, prevent duplicate distributions and preserve locked results, inputs and corrections. |
| 10 | Reporting and Excel exports | Provide verifiable annual participation and surplus statements, configuration history, reserve spending and retention reports, ownership distribution history and full annual compensation breakdowns. |
| 11 | Research and traditional compensation comparisons | Compare ownership and growth shares, reserve sustainability, annual distribution effects, ownership concentration and discretion, participation and retention. Preserve original-model comparisons, assumptions and unfavorable evidence. |
| 11A | Business opportunity simulator and financial sustainability forecast | Planned. Compare startup requirements and earnings scenarios, track cash, stress and funding gaps across months. |
| 11B | Anonymous feedback | Planned. Review privacy, reidentification risks and small-group disclosure first. |
| 12 | Mobile usability, notifications and PWA installation | Validate device flows and consent. |
| 13 | Security, backup and regression verification | Test recovery in isolation, access controls and locked history. |
| 14 | Home server deployment and controlled testing | Separate authorization required before any Ubuntu, Docker or Caddy changes. |

Passes 1–7A including 5A and 6A–6C are implemented. This table lists all 22 milestones. The additional planning table below preserves the original proposals. Its 10/20/70 references describe the original control. [Equality](FOUNDATIONAL_BUSINESS_PRINCIPLES.md) governs every configuration. See [Pass 5](PASS_5_REPORT.md) and the [scheduling guide](SCHEDULING.md). See [Pass 4](PASS_4_REPORT.md), [timekeeping](TIMEKEEPING.md), [review rules](TIME_REVIEW_AND_CORRECTIONS.md) and [participation](PARTICIPATION_CALCULATIONS.md). See [Pass 3](PASS_3_REPORT.md) and the [partner guide](PARTNER_MANAGEMENT.md). See the [Pass 2 report](PASS_2_REPORT.md) and [owner guide](SIMULATOR_GUIDE.md). Milestones 8 through 14 are plans and each requires separate authorization. No public release, financial transfers, payroll, subscriptions or bank integrations are authorized by this plan. Review [open questions](OPEN_QUESTIONS.md), [decisions](DECISION_LOG.md) and [verification](TESTING.md) before starting another pass.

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

Build future fictional scenarios in stages using the stable people, relationships, identifiers and clock in [fixtures](../apps/api/src/fixtures.ts). Use the guarded test demo for the fictional team and keep registered users separate from saved simulator participants. Use [the test-only working histories](../apps/api/src/time/fixtures.ts) from Pass 4. Use the [test schedule](../apps/api/src/schedule/fixtures.ts) from Pass 5. Continue the [messaging examples](../apps/api/src/messages/fixtures.ts) from Pass 5A and [task workflows](../apps/api/src/tasks/fixtures.ts) from Pass 6 in the same disposable test environment. Pass 6A adds [fictional learning and restoration cases](../apps/api/src/training/fixtures.ts) only in that isolated environment. [Pass 7 fixtures](../apps/api/src/ledger/fixtures.ts) add recorded fictional revenue, expenses and reserves. [Pass 7A fixtures](../apps/api/src/inventory/fixtures.ts) connect financial records to equipment and supplies. Leave compensation distributions with closed periods to Pass 9. Keep the Pass 2 hypothetical profitable, break-even, loss and zero-time cases independent from operational activity. Extend historical comparisons to multiple years in Pass 11. Each stage needs repeatability and isolation tests before use. The simulator creates no time entries, real participants or ledger balances.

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
