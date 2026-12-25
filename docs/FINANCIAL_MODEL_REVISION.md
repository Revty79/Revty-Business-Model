# Financial model revision

Owner decision of 24 December 2026. Governing principles apply now. Pass 6C implements [simulation controls](FINANCIAL_MODEL_CONFIGURATION.md) only. Operational activation requires separate authorization.

## Adopted allocation rules

The original fixed 10% ownership, 20% growth and emergency reserve, 70% working partner split remains the default and reproducible control. Locking the split in the original simulator isolated the business model for comparison and prevented settings drift between scenarios. Keep engine 1.0.0 and its saved inputs and results intact.

The revised model permits the full mathematical range of nonnegative ownership and growth percentages whose sum is at most 50%. Derive the working partner percentage as **100% − ownership − growth**. Workers collectively receive at least 50%. The three allocations must reconcile to exactly 100%. Neither input has any additional individual cap. Growth may be zero. No independent worker input is permitted. Individual labor shares remain proportional to accepted time.

| Ownership | Growth | Workers | Result |
| ---: | ---: | ---: | --- |
| 10% | 20% | 70% | Valid reference |
| 20% | 20% | 60% | Valid |
| 25% | 25% | 50% | Valid |
| 40% | 10% | 50% | Valid |
| 50% | 0% | 50% | Valid |
| 0% | 50% | 50% | Valid |
| 0% | 0% | 100% | Valid |
| 30% | 30% | 40% | Reject |
| 45% | 10% | 45% | Reject |
| 50% | 50% | 0% | Reject |

Continue to apply the allocation to **positive distributable profit after legitimate operating expenses**. Keep the signed result, including any loss, visible. Confirm this interpretation with the owner before operational implementation. It does not authorize present transfers, a minimum wage guarantee or automatic reserve withdrawals.

## Historical requirements

Each accounting period must reference its exact governing configuration. Every future simulation must identify the configuration used. Distinguish the original fixed model, revised configurable model, [annual surplus model](ANNUAL_SURPLUS_DISTRIBUTION.md) and each owner-authorized experimental variation. Preserve immutable inputs, definitions, versions, results, effective periods and reproducible arithmetic. Changing a future setting cannot rewrite a saved experiment or a closed result.

Compare matched inputs side by side. Retain unsuccessful scenarios and changes in reserve sustainability, ownership concentration, participation and retention alongside successes. Distinguish decisions about percentages, owner discretion and reserve use. No automatic tuning of participant behavior or silent replacement of the control group is permitted.

## Proposed implementation safeguards

Pass 6C uses owner-only configuration authority, server validation and database constraints where practical. Calculate the worker percentage automatically and make the definitions and effective dates visible to all partners. Require a change explanation, a preview of compensation effects, versioned audit history and advance notification before affected working periods. Prohibit retroactivity, preserve permanent historical configurations and make prior calculations independently reproducible.

The exact notice period, activation steps, percentage precision, transition boundaries and treatment of corrections across configurations require owner decisions. The mathematical constraints and historical protections above are already adopted. The simulator uses 0.01 percentage point increments and [provisional rounding](FINANCIAL_RECONCILIATION_RULES.md). A future date records a proposal only. No notices are sent.
