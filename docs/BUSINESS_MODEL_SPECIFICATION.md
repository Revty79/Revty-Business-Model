# Revty Business Model · Version 1.0 financial specification

This is the authoritative specification for the simulation. Application 0.1.0 documents these rules and displays the fixed split. Computation is deferred to Pass 2. There is no employment, payroll, payment or banking service. Production employment and payroll compliance are outside this implementation.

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

## History and transparency

Closed financial periods remain locked. Historical corrections must remain traceable. Retain financial records for **at least seven years**. Calculations must be reproducible from preserved inputs and rules using exact decimals or integer minor units. Never use binary floating point for authoritative money calculations.

All authenticated roles will eventually see business revenue, expenses, reserve activity, participation, working hours and compensation calculations. Exclude credentials, authentication secrets, banking credentials and unrelated private personal information. Report adverse outcomes alongside favorable ones.

[Open questions](OPEN_QUESTIONS.md) are deliberately unresolved. Do not infer financial rules from implementation defaults or from a graph in the interface.
