# Managing voluntary opportunities

Owners and managers can open **Schedule → Schedule Management**. Use **Coverage Overview** for remaining hours on current and future published shifts. The minimum is the desired headcount. Capacity is the maximum simultaneous positions per shift. Shortages count shifts below minimum. Unstaffed positions include every vacancy up to capacity, including commitments that open later. Distribution divides each person’s remaining scheduled hours by the team’s remaining scheduled hours. A dash means the denominator is zero. These figures support discussion only.

## Publish a shift

1. Choose **Create Shift**. Enter a title, business-local start and end, setting, location, categories and responsibilities. For overnight shifts, advance the end date. Mark flexible work if the hours are an opportunity window. The whole window occupies a position.
2. Set minimum and maximum staffing. Include optional instructions, description, equipment and team-visible notes. Never include private information. Leave the opening blank for publication time and the deadline blank for the end. Choose an earlier deadline to close new claims sooner.
3. Check the preview for overlaps, date errors and capacity. Parallel opportunities are allowed. One person cannot hold conflicting commitments.
4. Select **Save draft**, **Save as template** or **Publish shift**. Find unpublished records under **Manage shifts**. Open **Invite partner** on a published shift to suggest an opening. The partner must opt in.
5. To edit, duplicate, cancel or reopen, use the shift card in management. Edits require a future start. Occupied positions cannot be removed or moved in time. Arrange a voluntary release first. Cancellation preserves claims as historical records and never changes time already worked. Reopening a future eligible shift requires fresh claims. Review a duplicate’s dates, category availability and claim window before publication.

## Repeat and copy

Use **Create Recurring Shift** for daily, weekly, selected weekdays, every other week or monthly dates. Set the interval in cycles. Include the starting weekday for selected weekdays. Choose a count, inclusive ending date or ongoing series. Review the listed dates before publishing. A generation window consumes up to 60 calendar candidates. Under **Shift Templates**, expand the series to preview and publish the next window before the current one runs out. This is a manager action. Earlier dates stay in history. Use a saved template for an independent new schedule.

Business-local wall time stays anchored across daylight saving changes. A missing local time skips that candidate and is shown in the preview. Repeated times default to the earlier occurrence. For an individual shift you can choose the later occurrence. Month-end dates clamp to the final calendar day and resume from the original anchor on longer months. A skipped candidate consumes its ordinal. Overnight and cross-month durations use actual elapsed time.

Apply an edit to one occurrence, that occurrence and those following, or the entire eligible future series. A series edit also updates the template used for the next window. Cancelled and started instances stay intact. Changes to already occupied times block the whole edit. In **Shift Templates**, duplicate an eligible day or Monday-based week into drafts by selecting the source date and days forward. This copies up to 60 shifts, without claims.

## Decisions

- **Shift Requests** shows the benefit, proposed details and dated history. Ask for clarification, propose changes for confirmation, approve or reject with an explanation. After approval, publish openly or offer to the requester first.
- **Exchange Requests** preserves both original commitments until a single transaction can complete. A receiver must accept. Document any policy exception. Overlap, loss of access, existing work and stale offers cannot be waived.
- **Partner Availability** is advisory. **Unclaimed Shifts** lists empty shifts. **Staffing Shortages** includes partially staffed shifts below minimum. A release after the start requires review. Access loss releases future and current positions and invalidates related offers.
- **Attendance Review** shows unresolved past commitments. Resolve time first, then document Completed, Partially completed, Missed or Needs review. Use **Include reviewed and completed** to revisit a decision. A later accepted time change can reopen review. See [timekeeping](SHIFT_TIMEKEEPING_INTEGRATION.md).

## Provisional operational defaults

| Setting | Initial value and meaning |
| --- | --- |
| Access | First eligible claim wins. No automatic assignment. |
| Optional limits | All disabled at zero. Future hours use remaining time. Consecutive means directly adjoining shifts. Rest is elapsed hours. Advance and rolling periods use 24-hour days. |
| Rolling claim count | Disabled. If enabled, count shift starts in any period containing the candidate, initially seven days. |
| Initial limit | Disabled. If enabled, count future holdings from shifts published in the trailing window, initially 24 hours. |
| Exchange approval | Off for mutually accepted, valid exchanges. Conflicts or exceptions always require review. |
| Release | At least 24 hours is ordinary notice. Below 24 hours is late. A started shift requires reconciliation. Emergency release remains possible. |
| Clock | 15 minutes early, 15 minutes late, 15 minutes beyond end and a 15-minute closing reminder. |
| In-app updates | New publications, team offers and one-hour reminders enabled. Personal opt-outs are available. |

Use **Scheduling Settings** to adjust these rules. Save once and refresh after a concurrent edit. Changes are audited. No setting affects minute weights or creates a required minimum. Review [permanent principles](BUSINESS_MODEL_SPECIFICATION.md) before changing policy.

## Read the individual label

Use the management attendance list and expand records to see each person's evidence and reviews. A live shift with nobody clocked in can still need coverage. Crossing the late threshold changes the individual label only. The end of an unattended shift triggers **Needs review**. Verify facts before recording a decision such as **Missed**. A chat message cannot record a decision or a time correction. Keep absence reasons in the existing private workflow. Use [shift discussion and announcements](TEAM_MESSAGING.md) for team-safe instructions.

## Add shift responsibilities

Use **Shift responsibilities** while creating an occurrence or a series. Choose custom work or a reusable task template. Select required or optional and one shared result or separate duties per claimant. Add named work after publication from the shift card. Check the completed count and **Task Management → Unassigned** after a roster change. Cancellation preserves completed work and closes outstanding duties. When reopening, [preview responsibilities](TASK_RESTORATION.md), choose none, all eligible or selected duties, and recheck staffing and dependencies. See [task management](TASK_MANAGEMENT.md).
