# Master development plan

Revty Business Model is an independent, mobile-first proof of concept for testing a voluntary, equal-time compensation model. Evaluate sustainability, fairness, productivity and benefit to everyone. Preserve unfavorable evidence and historical integrity. The [permanent principles and financial specification](BUSINESS_MODEL_SPECIFICATION.md) govern every pass.

| Pass | Planned work | Boundary or evidence |
| ---: | --- | --- |
| 1 | Project foundation, authentication and architecture | Version 0.1.0. Prove local installation, secure roles, audit history, responsive shell, database isolation, repeatable fixtures, guarded resets and optional visual database inspection. |
| 2 | Financial calculation engine and interactive business simulator | Reproducible exact arithmetic. Keep simulations separate from historical records. Resolve relevant open questions first. |
| 3 | Partner management and invitations | Extend the existing invitation and status controls. Include prospective partner recommendations and lifecycle review. |
| 4 | Clock in/out and timekeeping | Capture participation, accepted time and traceable corrections. |
| 5 | Shift creation, scheduling and claiming | Support voluntary choice and exchanges. |
| 6 | Shift tasks and accountability | Track duties without authority premiums or automatic discipline. |
| 7 | Revenue, expense and reserve management | Record simulated activity and supporting detail. |
| 8 | Live estimated earnings and financial transparency | Explain estimates and protect private information across roles. |
| 9 | Monthly reconciliation and closing | Preserve inputs, locked results and correction history. |
| 10 | Reporting and Excel exports | Produce verifiable summaries and exports. |
| 11 | Proof-of-concept measurements and traditional compensation comparisons | Document assumptions, outcomes and evidence against the model. |
| 12 | Mobile usability, notifications and PWA installation | Validate device flows and consent. |
| 13 | Security, backup and regression verification | Test recovery in isolation, access controls and locked history. |
| 14 | Home server deployment and controlled testing | Separate authorization required before any Ubuntu, Docker or Caddy changes. |

Only Pass 1 is in this delivery. Passes 2–14 are plans. No public release, financial transfers, payroll, subscriptions or bank integrations are authorized by this plan. Review [open questions](OPEN_QUESTIONS.md), [decisions](DECISION_LOG.md) and [verification](TESTING.md) before starting another pass.

## Database testing through future passes

Keep development in `revty_development` and automation in disposable `revty_test`. Reserve `revty_production` for future documentation and separately authorized provisioning only. Keep the optional [pgAdmin profile](PGADMIN.md) local and disconnected from production. Require explicit confirmation for a development reset.

Build future fictional scenarios in stages using the stable people, relationships, identifiers and clock in [fixtures](../apps/api/src/fixtures.ts). Introduce working histories and time entries in Pass 4, schedules and assignments in Pass 5, revenue transactions, operating expenses and reserve balances in Pass 7, and compensation distributions with closed periods in Pass 9. Exercise profitable and unprofitable simulator months in Pass 2 and extend historical comparisons to multiple years in Pass 11. Each stage needs repeatability and isolation tests before use. These future records do not exist in Pass 1.
