# Revty Business Model · Version 1.0 financial specification

This is the authoritative specification for the simulation. Application 0.3.0 implements these rules in [engine 1.0.0](FINANCIAL_ENGINE.md) for independent hypothetical months. There is no employment, payroll, payment or banking service. Production employment and payroll compliance are outside this implementation.

## Permanent principles

- Every person's working time carries equal value.
- Responsibilities and authority do not increase the value of an individual working hour.
- Working partners participate voluntarily.
- Working partners choose available shifts.
- Financial transparency is fundamental.
- Ownership and labor compensation are independent.
- The business owner retains complete ownership.
- Working partners participate directly in business success.
- There is no artificial compensation ceiling.
- Business sustainability takes priority over expansion.
- Historical financial integrity must be protected.
- Financial calculations must be independently verifiable.
- The application must collect evidence objectively, including evidence that challenges the business model.

## Monthly order of operations

Collect monthly revenue. Deduct operating expenses first, including materials, operational expenses, travel and other legitimate business expenses. Allocate **positive remaining distributable profit** using the following fixed percentages.

| Allocation | Share |
| --- | ---: |
| Business ownership | 10% |
| Growth and emergency reserve | 20% |
| Working partner compensation pool | 70% |

No administrator may change the percentages. Keep them out of editable settings and configuration. Ownership participation is independent of working compensation. The owner retains complete ownership.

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
