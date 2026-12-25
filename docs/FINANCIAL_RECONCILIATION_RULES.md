# Financial reconciliation rules

## Allocation to cents

Amounts enter as nonnegative decimal dollars with at most two fractional digits. Use integer cents and integer basis points (100 per percentage point). Labor is weighted by whole accepted minutes. Percentages shown to two decimal places are descriptive. Calculations always use the underlying ratios.

Monthly signed result equals revenue less expenses. Only a positive result is divided. The owner and growth shares must each be nonnegative and together cannot exceed 5,000 basis points. Labor receives 10,000 less those shares.

Assign whole cents by flooring each exact quota. Give residual cents to the largest fractional remainders, breaking ties in ascending identifier order. Bucket identifiers are owner, reserve and workers. Under monthly-2.0.0, if workers would get less than half, move the lowest-priority awarded nonlabor residual cent to workers. A tie removes the later award first. Thus workers receive at least the ceiling of half the positive cents. At 25/25/50 a single cent goes to labor. This odd-cent interpretation is provisional. Engine 1.0.0 retains its original awards.

Use the same largest-remainder rule independently among participants for monthly labor and annual surplus, breaking ties by stable participant ID. Money allocated to a pool equals distributed plus undistributed. No time means no division. Monthly funds stay separate from reserves. With zero annual minutes, eligible surplus remains pending. No implicit rollover or reassignment applies.

For an hourly target convert rate times total minutes divided by 60 to required whole cents, rounding up. For a positive requirement R and worker basis points W, the first possible profit is floor((R − 1) × 10000 / W) + 1. Test actual rounded worker amounts in order through ceil(R × 10000 / W). Add expenses to the first passing profit. This handles fractional-cent reversals without assuming monotonic rounding. For zero target, break-even suffices. With no time there is no rate.

## Annual checks

- Annual net equals revenue less operating expenses. Positive monthly profits equal net plus absolute operating losses. Losses remain unfunded. No retrospective offset, owner contribution or cash draw is inferred.
- Positive profits equal ownership plus growth contributions plus the entire monthly worker pool.
- Available opening funds plus releases, contributions and adjustments in equal funded growth, emergencies, settlements, adjustments out, additional protection, paid surplus and closing nonprotected reserves.
- Outstanding obligations equal commitments less cancellations and actual payments. Closing nonprotected funds consist of funded holds, pending surplus and free closing funds. Unpaid obligations are counted once.
- Prior protection less releases plus new protection equals protected closing funds. Eligible surplus equals paid surplus plus pending surplus. Each participant's combined total equals monthly labor plus annual surplus plus ownership.
- Report unresolved losses, unfilled plans, commitment gaps and protection gaps separately and in total. Arithmetic agreement alone cannot establish adequate funding.

## Effective shares

For a positive net year the denominator is the sum of **positive monthly profits**. Omit shares when net is zero or negative. Attribute each funded movement first to available opening resources, releases and adjustments in, then to current contributions. This is a provisional reporting convention. Report actual surplus from both sources in dollars.

Divide each of the following current-profit uses by that denominator. Ownership is the original monthly owner allocations. Labor includes monthly payments and only the current-funded part of paid surplus. Reinvestment is funded growth spending from current contributions. Retained reserves include current contributions still held and current-funded new protection. Other uses include current-funded emergencies, settlements and adjustments out. Undistributed monthly funds have their own share. The six underlying amounts exhaust positive profits exactly. Display rounding can make percentages add to slightly more or less than 100%. Growth contributions are a funding source and never an additional final use.

Monthly and annual participation denominators are combined accepted minutes for the period. Margin uses sales. Comparison changes divide dollar differences by the positive first-column value. An undefined ratio has no percentage. See the [annual implementation](../packages/shared/annual.ts) and [inspection guide](PGADMIN.md).
