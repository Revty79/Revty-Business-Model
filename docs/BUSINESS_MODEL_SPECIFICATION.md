# Revty Business Model · Governing business specification

This is the authoritative specification for the simulation. Application 0.7.0 preserves [engine 1.0.0](FINANCIAL_ENGINE.md), adds [configurable monthly comparisons](FINANCIAL_MODEL_CONFIGURATION.md) and models [annual surplus](ANNUAL_FINANCIAL_ENGINE.md). There is no employment, payroll, payment or banking service. Production employment and payroll compliance are outside this implementation.

## Owner revision adopted 24 December 2026

Every working partner has equal inherent value. The [foundational principles](FOUNDATIONAL_BUSINESS_PRINCIPLES.md) apply to every role, category, skill, difficulty and length of participation. A new partner with more accepted hours has a larger labor share than an experienced partner with fewer hours. Ownership compensation is the sole established ownership-based addition. All partners share responsibility for competent work. Partners pursue knowledge, request help and may teach voluntarily. Give access to relevant instructions and verification procedures. Credentials establish duty-specific eligibility only. Legitimate training, teaching and meetings use normal review and equal accepted time. No automatic hours, mandatory unpaid training, assessment deductions or incentives.

The [financial revision](FINANCIAL_MODEL_REVISION.md) adopts nonnegative ownership and growth percentages totaling at most 50%, with the worker pool equal to 100% less both shares. The [annual surplus rule](ANNUAL_SURPLUS_DISTRIBUTION.md) allocates eligible remaining funds after commitments and protection by combined annual accepted time with no second ownership deduction. Preserve the governing version for every future period and simulation. Pass 7 also records business activity and provides a collective preview on positive profit. Partners can inspect explicitly published model versions. No operational activation, compensation guarantee or closing is authorized.

## Permanent principles

- Every person's working time carries equal value.
- Responsibilities and authority do not increase the value of an individual working hour.
- Working partners participate voluntarily.
- Working partners choose available shifts. There is no required minimum. All roles claim voluntarily under the same working-time principles. Scheduling alone grants no confirmed participation. [Provisional operating rules](SHIFT_MANAGEMENT.md#provisional-operational-defaults) are adjustable and carry no automatic financial consequences.
- Financial transparency is fundamental.
- Ownership and labor compensation are independent.
- The business owner retains complete ownership.
- Working partners participate directly in business success.
- There is no artificial compensation ceiling.
- Business sustainability takes priority over expansion.
- Historical financial integrity must be protected.
- Financial calculations must be independently verifiable.
- The application must collect evidence objectively, including evidence that challenges the business model.

## Adopted time and accountability principle

Every accepted hour carries equal financial value regardless of the work performed, the position held or the authority granted.

Every working partner is responsible for making a reasonable and productive contribution during their recorded working time.

Activities and accomplishments are documented to support accountability, transparency and operational improvement. They do not independently determine compensation.

Owners have the same timekeeping obligations as every working partner. Managers receive no premium. Training, meetings, administrative duties, business-related travel and ordinary reasonable breaks count as working time. Personal interruptions may be paused. Separate sessions on the same day are allowed. Departure preserves historical accepted time. No productivity multiplier, task-based pay, individual rate, automatic deduction or discipline applies.

The [timekeeping process](TIMEKEEPING.md) accepts valid, completed ordinary sessions. Manual time, flagged sessions, changes and voids follow the [independent review policy](TIME_REVIEW_AND_CORRECTIONS.md). A concern alone never reduces participation. Only the narrow, publicly recorded owner exception applies when an owner has no eligible independent reviewer for their own submission about their own time.

Use actual elapsed time and the business calendar. Sum unrounded accepted durations per person per month, then round to the nearest minute with ties upward. Confirmed percentages and future financial inputs use the same whole-minute totals. [Live projections](PARTICIPATION_CALCULATIONS.md) include eligible active work separately. No operational money is calculated here.

## Original monthly simulator order of operations

Collect monthly revenue. Deduct operating expenses first, including materials, operational expenses, travel and other legitimate business expenses. Allocate **positive remaining distributable profit** using the rates recorded for the simulated period. Engine 1.0.0 and the default reference use these percentages.

| Allocation | Share |
| --- | ---: |
| Business ownership | 10% |
| Growth and emergency reserve | 20% |
| Working partner compensation pool | 70% |

These values remain fixed in engine 1.0.0 to preserve reproducibility. The restriction on future configurable models has been superseded. Ownership participation is independent of working compensation. The owner retains complete ownership.

For a positive total of accepted hours in the applicable month, calculate each person's simulated compensation as

```text
(individual accepted working hours / total accepted working hours)
    × working partner compensation pool
```

A sole participating worker receives the entire worker allocation. The owner's accepted working hours carry equal value. Managers receive no additional compensation for authority. Training, meetings, administrative duties, travel and ordinary working activities carry equal time value. Departing partners retain their accepted participation for the applicable month.

There is no predetermined hourly rate in the simulation, no guaranteed minimum compensation in Version 1.0 and no maximum compensation. Compensation cannot be negative. There is no personal financial liability assigned to workers and no distribution of operating losses. Zero distributable profit produces zero simulated compensation.

## Pass 2 calculation decisions

For simulations, the entered whole minutes stand in for accepted time. Simulated people are independent of membership. Revenue less operating expenses gives the signed operating result. Keep losses visible. Distributable profit is the greater of that result and zero. Never deduct the distributions as operating expenses, assume an owner contribution or withdraw reserve automatically. Opening cash supplies context only.

Allocate cents by largest remainder both across the three shares and among workers using the exact minute weights. Break ties by ascending stable identifier. Sum ownership and labor for the owner's total. Show the hourly labor rate separately using only labor. A target rate changes only the required revenue estimate.

**Provisional pending owner review.** If nobody works in a profitable month, keep the normal ownership and reserve shares and identify the entire worker share as undistributed. It stays separate, with no rollover. Dollar amounts can still reconcile while hourly rates and participation percentages are undefined. See the [formulas](FINANCIAL_ENGINE.md) for details.

## Partner lifecycle and informational review

Every role has identical labor weight. Acknowledgment records review of the current simulation model and explanation. It does not grant authority, change compensation or waive rights. A calendar-hour warning on a hypothetical person uses 24 hours for each day of the chosen month. It never caps time or changes the mathematics.

Suspension, departure and restoration preserve accepted working time and prior history. In a future close, a person departing mid-month remains eligible for their applicable simulated distribution for accepted work. Future statements must be deliverable through an authorized process even when the original login is disabled. No operational close or delivery is implemented.

## History and transparency

Closed financial periods remain locked. Historical corrections must remain traceable. Retain financial records for **at least seven years**. Calculations must be reproducible from preserved inputs and rules using exact decimals or integer minor units. Never use binary floating point for authoritative money calculations.

All authenticated roles will eventually see business revenue, expenses, reserve activity, participation, working hours and compensation calculations. Exclude credentials, authentication secrets, banking credentials and unrelated private personal information. This includes owner distributions, combined and individual hours, participation percentages, individual calculations and business financial history. It excludes the owner’s private hypothetical library. Report adverse outcomes alongside favorable ones.

[Open questions](OPEN_QUESTIONS.md) are deliberately unresolved. Do not infer financial rules from implementation defaults or from a graph in the interface.

## Internal coordination

Messages, handovers, presence of a scheduled shift, read positions, acknowledgments, moderation decisions and provisional attendance labels have no financial weight. Only the timekeeping workflow can establish accepted working time. Discussion never transfers a position or consents to a pay change. Simulation inputs and compensation mathematics are unchanged.

## Permanent principle for tasks

Task management exists to establish clear responsibilities,
document accomplishments, coordinate collective efforts and
identify opportunities for improvement.

Task records must never automatically alter compensation,
accepted working time or financial participation.

Every accepted working hour carries equal financial value. Neither title nor task difficulty changes that value. Helping, additional accomplishments, delays, incomplete duties and the partner’s explanation belong in the operational record. No task creates time, deductions, pay grades or productivity multipliers. The [review process](TASK_ACCOUNTABILITY.md) is separate from time corrections.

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

## Partner advice and authority

All active working partners may originate improvements, collaborate, discuss and offer voluntary advice. The opening roster gives each person one equal effective selection, regardless of role or participation. Ownership records an explained [independent decision](BUSINESS_DECISIONS.md). Advice confers no financial interest, compensation, spending power or priority. A model proposal can be recorded but has no configuration effect. The original simulator and [configurable revision](FINANCIAL_MODEL_REVISION.md) retain their existing boundaries.

## Pass 7 financial inputs

Separate posted operating revenue and recognized expenses from expectations, commitments, capital, loan proceeds, reserve designations and reimbursement settlements. Apply the aggregate illustrative split to positive net operating profit only. Keep operating losses visible and private simulations separate. [Provisional recognition](REVENUE_AND_EXPENSES.md), [review authority](FINANCIAL_APPROVALS.md) and [reserves](CASH_AND_RESERVES.md) do not change inherent equality or silently settle the [open decisions](OPEN_QUESTIONS.md).
