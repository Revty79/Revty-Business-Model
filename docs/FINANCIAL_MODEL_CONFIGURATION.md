# Financial models · 0.6.3

An owner can open **Simulator → Financial models** or use the shortcut in Administration. Edit the current monthly inputs first to see the same business under different percentages. The comparison identifies when it uses a fictional example instead.

## Make a private comparison

1. Give the configuration a name. Enter a description and put any owner-only context in **Private notes**.
2. Enter two percentages or use the keyboard-accessible sliders. For example, 15 and 20 leave 65 for working partners. Percentages have up to two decimal places. A total above 50 blocks saving. Correct the entries yourself or choose **Restore 10/20/70**.
3. Review the bar and the original, existing and proposed columns. **Compare three saved configurations** lets you choose independent versions. The first column is the reference. Each change shows the difference in money and, when the reference is positive, that difference divided by the reference. The order has no evaluative meaning.
4. Save the configuration. **Use in monthly editor** applies that specific version. With a historical control or locked month, this action creates a separate revised copy. Review it before recording further revisions.
5. Use **Saved versions** to open a current revision, duplicate one, or switch to history and archives. Each save appends a revision. Archiving only changes library organization. A duplicate starts private. **Save as new configuration** follows the publication checkbox, so check it before saving.

## Visibility and dates

Only the owner manages configurations. **Simulate a future change** records the existing percentages, proposed percentages, future month, explanation and intended notice. The month must follow the current month in the business time zone. Revisit the comparison after editing monthly conditions. No task automatically changes any period, sends notices or activates a setting. Dates describe proposed operating periods. A private experiment can test other assumptions in any fictional period.

Leave the publication checkbox empty to keep a version private. After explicit confirmation, active partners can open **Published financial models** and inspect the published name, explanation, rates, public description, proposal and notice information, author and version. Earlier published versions remain available even after archival or a private follow-up. Never put private information in shared fields. Individual owner simulations, comparison inputs, private notes and annual results stay private.

## Which calculation applies?

| Record | Calculation | How to identify it |
| --- | --- | --- |
| Original month | 1.0.0 | Original fixed 10/20/70 and its own rounding |
| New configurable month | monthly-2.0.0 | Immutable rate pair inside the revision, with edition ID when named |
| Simulated year | annual-1.0.0 | Twelve separate monthly-2.0.0 allocations and a protection assumption |
| Operational settings | Unavailable | No activation mechanism |

For a named edition the server checks the exact rate pair and business. A manual change makes the pair an inline configuration. The period revision itself then identifies it. The server calculates the remainder and rejects supplied worker percentages, unknown properties, invalid precision, negative shares and mismatched references. Duplicate an original to try revised rounding while retaining the saved source. See [reconciliation](FINANCIAL_RECONCILIATION_RULES.md) and [annual simulation](ANNUAL_FINANCIAL_ENGINE.md).
