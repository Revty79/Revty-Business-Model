# Annual surplus distribution

Adopted baseline revision of 24 December 2026. The [annual simulator](ANNUAL_FINANCIAL_ENGINE.md) implements this regression fixture in 0.6.3. Operational closing remains deferred.

## Adopted rule

At the business year end determine the eligible growth and emergency reserve still available. Reconcile legitimate expenditures already paid and outstanding commitments exactly once. Retain the established protected amount for future wage coverage and continuity. The remaining eligible surplus has a floor of zero and no artificial maximum.

For a positive denominator, each distribution equals **eligible annual surplus × individual accepted annual working time ÷ combined accepted annual working time**. Sum time over the entire applicable year. Neither prior earnings nor an average of monthly participation percentages enters the calculation. Keep exact arithmetic through allocation and reconcile minor units to the distributable total. Preserve every applicable historical participation record, including those of departing partners.

There is no second ownership deduction. The owner shares solely through accepted time. Teaching and learning count equally. No management premium, seniority or performance weighting, discretionary individual bonus, negative distribution or individual cap applies.

Separate available growth funds, protected reserves, committed expenditures, eligible annual surplus, previously retained funds and previously distributed surplus. Preserve the source amounts and closing references. Reopening or retrying must never pay the same amount twice. A prior retained balance cannot automatically be treated as new eligible growth.

## Permanent regression example

On $600,000 of annual distributable profit, the default model allocates $60,000 to ownership, $120,000 to growth and emergency reserves and $420,000 in monthly worker distributions. Reserve spending of $30,000 leaves $90,000. With no other outstanding commitments in this example, retaining $30,000 leaves **$60,000** distributable.

| Participant | Accepted hours | Annual share | Surplus |
| --- | ---: | ---: | ---: |
| Owner | 1,200 | 15% | $9,000 |
| Partner A | 2,000 | 25% | $15,000 |
| Partner B | 1,800 | 22.5% | $13,500 |
| Partner C | 1,600 | 20% | $12,000 |
| Partner D | 1,400 | 17.5% | $10,500 |
| **Total** | **8,000** | **100%** | **$60,000** |

For example, the owner's annual surplus is $60,000 × 1,200 ÷ 8,000 = $9,000. This payment is independent of the original ownership allocation. The [annual tests](../tests/annual.test.ts) enforce these amounts.

## Proposed default and open questions

A departing partner would retain earned annual participation, subject to final owner confirmation. Historical time must survive departure regardless of the eventual eligibility decision.

No retention formula has been selected. Evaluate a fixed retained amount, a percentage of available reserve, historical average monthly worker distributions, a configurable number of months of historical compensation coverage and anticipated future operating requirements. Retention and compensation guarantees are separate policy decisions. The proof of concept still has no guaranteed minimum simulated compensation.

For simulation, keep zero-time surplus pending and count each departing person’s prior accepted minutes. Compare [six methods](RESERVE_RETENTION_SIMULATOR.md). Before operational use resolve zero-time disposition, fiscal boundaries, carry-forward eligibility and release of previously protected reserves, reconciliation of late adjustments, precision for annual accepted time and residual cent allocation. Do not infer these policies from the monthly simulator.
