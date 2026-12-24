# Advisory voting

In **Ideas & Decisions → Advisory votes**, open the proposal. Review its exact version, explanation, supporting information, choices, business-zone timestamps and discussion. Participation is voluntary. The owner's individual selection has the same weight as every other participant's. No quorum, automatic decision, spending permission or change to compensation follows.

Select one choice and **Record my vote**. Before closing, choose again and **Change my vote**. Only the final valid choice counts. Abstain counts as a vote if offered. Skipping does not. A cached or stale screen may require refreshing.

## Pilot controls

Owners and managers can prepare support/oppose, support/oppose/abstain or 2–12 distinct alternatives. A blank opening means now. A later closing is required. Business-zone input rejects ambiguous or skipped clock times. The server checks its clock again for each submission. The window includes opening and excludes closing.

- A scheduled or open ballot freezes the version. The title, choices, timestamps and version are immutable. No deadline editing exception is available. Cancel with a reason and create a separate ballot. Early closing records a reason and actual end alongside the original deadline. Cancellation retains the history without issuing a tally.
- The transaction lock serializes membership changes, votes and reconciliation. PostgreSQL records arrivals and prior status on change. Memberships present at migration predate live ballots. At opening, reconstruct each membership from the first later change, or current status if unchanged. A null prior status means the person had not joined. This also handles downtime. The periodic sweep, workspace reads and ballot writes check for elapsed windows.
- Only active members in the fixed opening roster may cast or change a selection. Subsequent inactivation blocks access and preserves an earlier choice. Reactivation restores access only for someone in that roster. Composite keys, a row lock, version checks and the ballot window constrain replacement. A retried or stale request cannot double count.
- Closing stores one immutable aggregate. Participation uses eligible people as denominator. Choice percentages use votes cast, including abstentions. Zero denominators display a dash. Nonparticipation equals eligible minus cast. Ties, unanimous results and zero turnout remain observations. See [inspection](PGADMIN.md).

## Confidentiality

The application returns your own effective selection while open. No other participant, including a manager or owner, gets your selection through normal interfaces. General audit logs, notifications and inspection views omit voter-to-choice mappings. The app publishes aggregates only after close. A user's vote and the owner's signed-in decision are independent.

This is application-level confidentiality. It offers no cryptographic anonymity. Technical database administrators and anyone with equivalent access to raw tables or backups can associate voters with choices. Small groups or public disclosures can reveal preferences. Protect local administrator credentials. Do not use shared accounts. Anonymous feedback is a separate planned pass.
