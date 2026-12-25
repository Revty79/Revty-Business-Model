# Revty financial engines

Saved revisions retain their original input and result. Engine 1.0.0 remains callable for the historical control. `monthly-2.0.0` uses the [selected configuration](FINANCIAL_MODEL_CONFIGURATION.md), a rounded-up worker minimum of half the positive cents and an exact [target search](FINANCIAL_RECONCILIATION_RULES.md). `annual-1.0.0` applies the revised monthly rules to twelve periods and [distributes year-end surplus](ANNUAL_FINANCIAL_ENGINE.md). Additional engine variants require separate identifiers and approval. No earlier calculation is upgraded in place.

## Original calculation engine 1.0.0

This engine answers a single hypothetical question. For one month of sales, operating costs and working time, how much would each person receive? It never moves money. The owner decides what assumptions to enter. The answers can include losses or zero compensation.

[Rules](../packages/shared/rules.ts) supply the fixed weights. [Calculation code](../packages/shared/finance.ts) validates and calculates without application state, database access, a clock or randomness. The browser uses the same engine as the API. The API accepts inputs and independently computes each saved result.

## Inputs and units

- Each month has a name, a calendar month in YYYY-MM format, optional description and notes, opening reserve, optional opening operating cash, optional target rate, revenue, expenses and people. Cash is a note about the starting position. It never offsets a loss.
- Monetary inputs are nonnegative USD decimal strings with 1–30 digits before the decimal point and up to two after it. Empty optional amounts mean unspecified. Multiply the whole part by 100 and add the right-padded fractional part as integers. For example, `12.3` is 1,230 cents. Signs, currency symbols, commas, powers and excess precision are rejected.
- Use whole minutes. The editor converts hours and additional minutes to `60 × hours + minutes`. Extra minutes must be 0–59. Each person may have 0–59,999,999 total minutes. Each collection is limited to 200 rows. These input limits bound request size. There is no cap on calculated compensation.
- One simulated owner is required. A manager has the same labor weight as everyone else. Names may match. Stable IDs are unique within each collection. Simulated people have no login or membership. Expenses are entered before any distributions.
- The engine uses BigInt for financial operations and exact minute weights. Combined minutes are bounded well within the safe integer range. JSON stores money as integer strings in cents and percentage values as integer strings in basis points (100 basis points = 1%). The currency field is USD regardless of business preferences.

## From revenue to compensation

Let R be total revenue, E be total operating expenses, P be operating profit, D be distributable profit, T be combined minutes and t be one person's minutes. Money is in cents throughout.

| Step | Plain meaning | Exact calculation |
| --- | --- | --- |
| 1–2 | Add the revenue lines and separately add the expense lines. | R = sum of revenue, E = sum of expenses |
| 3 | Keep any loss visible. | P = R − E |
| 4 | Only positive profit can be allocated. | D = max(0, P) |
| 5–7 | Divide D into ownership O, growth and emergency reserve G, and the worker pool W. | Apportion D with weights 10, 20 and 70, respectively, using the cent rule below. |
| 8 | Combine all working time, counting only those who worked in the worker count. | T = sum of t. Count entries with t > 0. |
| 9 | A person's share of working time depends only on minutes. | Exact fraction t / T when T > 0 |
| 10 | Split the worker pool in proportion to time. A sole worker receives all of W. | Apportion W with weights t. The unrounded quota is W × t / T. |
| 11 | Add ownership only for the owner. | Combined amount = labor + (O for the owner, 0 for others) |
| 12 | Verify every cent before returning results. | All three checks below must pass. |

Closing reserve = opening reserve + G. There is no automatic withdrawal, owner contribution, loss allocation, guaranteed minimum, set hourly pay or maximum pay. Neither distributions nor opening balances are operating expenses. No scenario changes any other month.

**Provisional rule for owner review.** When T = 0, calculate O and G normally. Labor is zero for every person. Record W as undistributed worker funds U. Do not transfer it to ownership or reserve, allocate it to workers, or roll it into another month. If T > 0 then U = 0. With no profit all three allocations are zero regardless of time.

## Where the last cent goes

First give each destination its whole cents. Give remaining pennies, one per destination, to those with the largest fractional parts. With an exact tie, the first stable identifier in ascending ASCII order wins. The allocation IDs are `owner`, `reserve`, `workers`. People use their own case-sensitive IDs. Renaming or reordering people leaves IDs intact. A duplicated person receives a fresh ID. Role never breaks a labor tie.

Technically, for amount A, weight w and positive total weight S, start at `floor(A × w / S)` and retain `(A × w) mod S`. Sort by descending remainder and then ascending identifier using direct code-unit comparison. Distribute `A − sum(floors)` single cents in that order. Apply the method separately to D and then W. The second split always starts from the reconciled pool. A zero weight earns zero.

For a profit of five cents, the exact ownership, reserve and worker quotas are 0.5, 1 and 3.5 cents. After whole cents there is one left. The owner and workers tie, so `owner` wins. The result is 1, 1 and 3 cents. Two equal workers with IDs `a` and `b` then receive 2 and 1 cents. Equal time may differ by a cent.

The engine rejects any failure of these identities.

1. O + G + W = D
2. Sum of all labor + U = W
3. Sum of combined compensation + G + U = D

## Reading the indicators

A zero denominator returns null, displayed as **N/A**. An actual zero with a valid denominator displays as zero. Deductions never use a displayed percentage. Round informational ratios to the nearest cent per hour or basis point, with exact halves away from zero. For signed numerator n and positive denominator d use `sign(n) × floor((2 × abs(n) + d) / (2 × d))`. Chart lengths are visual aids. The accompanying values supply the numerical results.

| Indicator | Calculation and interpretation |
| --- | --- |
| Margin | 100 × P / R percent. The part of sales left after costs, possibly negative. |
| Expenses as a share of sales | 100 × E / R percent. Can exceed 100%. |
| Expense line share | 100 × line amount / E percent. Measures each cost against total expenses. |
| Participation | 100 × t / T percent. Uses minutes, even for very small shares that display as 0.00%. |
| Revenue, expenses or profit per hour | Multiply R, E or P by 60 and divide by T. Profit per hour may be negative. |
| Labor earnings per hour | 60 × (W − U) / T. Average labor earnings for an hour across everyone. |
| Individual labor earnings per hour | 60 × assigned labor cents / t. Excludes ownership. Cent allocation may make individual rates differ slightly. |
| Break-even revenue | E. The amount needed to cover operating costs. |
| Shortfall | max(0, E − R). The additional revenue needed to reach break-even. |

## Optional target

Enter an average labor rate to find the least monthly revenue at or above break-even that funds it at the current time and costs. The rate changes no payments. With a blank target or no time the answer is N/A. An explicit zero target with time returns break-even.

For rate q in cents per hour, the required pool is `K = ceil(q × T / 60)`. For K > 0 find the first profit cent p at which the **reconciled** worker allocation reaches K. Return E + p. The usual continuous estimate is E + K / 0.70, but a fractional-cent split can affect the actual threshold.

Each complete 100-cent block adds exactly 70 worker cents because the remainders repeat. For a partial block of 0–99 cents the worker quota rounded by apportionment is at most 70 cents. Start at `100 × floor((K − 1) / 70)` and test whole cents through the next full dollar using the same split. This covers the first feasible value without assuming that an approximate displayed rate is exact.

For 500 hours, $20,000 of expenses and a $42 target the required pool is $21,000 and required revenue is $50,000. Keeping sales and costs fixed and doubling hours reduces the average to $21. A target never guarantees earnings.

## Calendar advisory in application 0.3.0

The independent [calendar helper](../packages/shared/month.ts) counts days using the UTC calendar and multiplies by 24 nominal hours. Each participant warns only when their own minutes exceed that count times 60. This ignores daylight saving changes, sums no other person's time and mutates no inputs, stored results or engine rules. The web client derives warnings for saved and new scenarios.

## Reproduction

A saved revision includes the validated input with stable IDs, full results and engine version. Opening it reads those stored results. Preserve prior engine versions and tests when changing rules. Compare by value, since PostgreSQL JSONB may reorder object keys. See [the tests](TESTING.md) and [examples](../packages/shared/examples.ts).
