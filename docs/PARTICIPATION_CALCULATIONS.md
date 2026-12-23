# Understanding participation

Open **Time → Overview** for your month or **Time → Team activity** for everyone. Use the month picker or arrows. The date at the clock follows your business. The week is Monday through Sunday. Today and this week always refer to the current clock. Monthly cards and accepted sessions follow the selected month.

## Confirmed

The server records instants with millisecond precision. For each person, intersect each accepted session with the business-local month, subtract only the portions of its pauses inside that intersection, and sum the remaining elapsed milliseconds. Round the individual sum **once** to the nearest minute, with exactly 30 seconds rounding up. For example, two separate sessions of 15 seconds each produce one accepted minute together. Do not round each event, split or session separately.

Divide that person’s accepted whole minutes by the sum of those same individual whole-minute totals. Multiply by 100 for display. Future financial input must use exactly these same minutes. No operational financial calculation happens here.

## Projected

Add eligible elapsed work from the person’s current session to their accepted minutes, expressed in the same units. Do this for **every** member of the team. Divide by that combined amount. Use precise elapsed work including any partial minute. Pausing freezes its contribution. A timer requiring reconciliation stops contributing to projections until reviewed. The full record remains available.

With 100 accepted hours out of 500, your confirmed share is 20%. With an additional four live hours and no other active sessions, the projection is 104 divided by 504, about 20.63%. Unapproved manual entries, draft summaries, rejected or voided records and proposed changes contribute nothing extra. A proposed decrease leaves the original amount in place. When a correction is accepted, the effective interval replaces the old one and affected months are calculated again.

A dash indicates a zero team denominator. Display percentages round to two decimal places independently. They can appear to total slightly more or less than 100%. Rounded percentages never become inputs.

## Calendar and history

- The initial business zone is America/Denver. Local midnight boundaries use that zone’s actual offsets. A December 31 session from 10 PM to January 1 at 2 AM normally gives two hours to each month. A pause from 11:30 PM to 1 AM reduces those amounts to 90 and 60 minutes.
- A spring clock jump skips an hour. Autumn repeats an hour. The form rejects nonexistent business times and asks which occurrence you mean if a time repeats. Changing a device zone does not move the work. The clock uses elapsed instants, including across zone offsets.
- Range totals show elapsed work before monthly rounding. Active, accepted and pending sessions are distinct. Each pending record contributes its unique work only. Conflicting intervals are reported separately. Disputed duration identifies part of existing time and is never added again. Excluded pauses are displayed separately. A working day has positive accepted work in that business-local date. Average time divides the month’s unrounded accepted work by its number of working days.
- Departed and inactive members remain in the months they worked. Authority, category and number of activities have no effect on a minute’s weight. The current business zone governs these open reports. There are no locked financial months in this pass.
- The [hypothetical simulator](SIMULATOR_GUIDE.md) uses its own fictional inputs and nominal 24-hour days for stress-test warnings. It never receives these sessions.

## Pending overlap example

For each person, clip to the report window and split at every start, stop and pause edge. Effective work takes precedence. Pending work follows in start and stable ID order. Count each working slice once and report the union of conflicts separately. A paused slice has no work for that entry. It counts as excluded when nobody is working in that person’s records. The approval constraint still protects entire clock intervals, including pauses.

With 8–9 accepted and 8:30–10 pending, 8:30–9 conflicts. The full 90-minute submission stays on file. Only 9–10 adds pending work. Nothing is automatically accepted. A proposed change to accepted time remains separate from the effective record until decided.

[Scheduled hours](SCHEDULING.md) do not enter either participation denominator. Live projection follows recorded sessions. Unanswered provisional shift-end markers exclude those running timers from projection until reconciled.
