# Time review and corrections

## Ask for a change

1. Open **Time → History**. Pick a date range, expand the session and choose **Request correction or void**. Authorized management can also open a session through **Team activity** or **Review center**.
2. Check the original dates, pauses and duration. Update the proposed times, pauses and work summary. Explain the change. If the whole entry is invalid, choose the void checkbox instead.
3. Confirm the proposed duration and adjustment. A nine-hour record corrected to eight hours and 15 minutes shows a reduction of 45 minutes. Select **Submit for review**.
4. The existing accepted record stays in place until approval. A new proposal can supersede an earlier one. Open the record for the request, decision and previous versions. A void preserves the history.

## Review a request

Open **Time → Review center**, select a partner, date range, type or status and expand one record. Use **All dates** and **Open items** to find older requests. Check the recorded and proposed times, pauses, summaries, requester, explanation and adjustment. Check previous reviews and any private concerns you are authorized to see.

- **Accept** applies the change atomically. Overlapping effective sessions cannot be accepted. Ask for corrected times or reject the conflicting request.
- **Reject** requires a written explanation. A rejected reduction leaves accepted time intact.
- **Request clarification** requires a question. The requester opens the notification, adds information and selects **Send clarification**. Recheck the updated record before deciding. A stale decision is refused.
- **Summary required** means the clock is stopped. The partner can finish the summary. For a forgotten clock-out, correct the end time and explain it. If the recorded end really is correct, provide the reconciliation explanation when submitting. A management reviewer can propose the corrected record when the worker has lost access.
- An active timer that has reached a review threshold remains visible. The worker stops it normally. Suspension or departure stops the timer and flags it for reconciliation. Neither route guesses a stop time at the threshold.

## Who can decide

| Submission | Independent reviewer |
| --- | --- |
| Regular partner’s own time | Manager or owner |
| Manager’s own time | Another manager or owner |
| Manager proposes a change for a regular partner | Another manager or owner |
| Owner proposes a change for someone else | A manager whose own time is unaffected |
| Owner’s own submission | Manager or designated time reviewer |

A requester or affected partner cannot independently decide. If nobody qualifies for a change to another person’s time, the request waits. No bulk approvals exist. Managers can initiate changes for regular partners and themselves. Reviewing another manager’s or owner’s time gives no authority over their role.

## Designating a reviewer

As owner open **Administration → Time reviewers** or **Time → Settings**. Check the eligibility list. Find an active regular partner and select **Assign reviewer**, then confirm. Use **Remove reviewer** to revoke it. The person remains a regular partner. They can review owner submissions, request clarification or reject with an explanation. Assignment and removal are audited and notified. Changing that partner’s role or disabling their access ends the designation.

## Owner override

Only an owner acting on their own submission for their own time can use **Use owner override**. It appears only if no active eligible manager or designated reviewer exists. Being offline never disqualifies someone. Enter a public justification and confirm the dialog. The server rechecks eligibility under the same transaction lock used for membership and reviewer changes. There is no bypass setting.

Every active member receives a notification. Open **Time → Team activity → View owner override history** to see the original and adjusted durations, justification, identity, timestamp and most recent relevant reviewer loss where applicable. Keep confidential information out of this public justification.

## Raise or resolve a concern

From **Team activity** expand an accepted record, or open your own time record. Select **Flag time or dispute a decision**, choose a concern, explain it and submit. Identify the decision or correction in the explanation when applicable. Only the reporter, affected member and authorized reviewers see the discussion. Leave unrelated personal details out.

An independent reviewer can choose **Start review**. Participants can add **Additional information**. If a change is needed, submit a separate correction or void, have it independently reviewed, then refer to its outcome in the resolution. Select **Resolve concern** with an explanation. Closing a concern alone changes no hours. The session keeps the dated discussion and any reviewed adjustment together.

## Scheduling exceptions

Filter **Review center** for unscheduled work, early or late arrival, extended shifts, extension requests, earlier departure or reconciliation. Check linked shift details, provisional markers, the original clock events and any proposed correction. A clock conflict blocks the entire proposed acceptance, even if the overlap occupies only a few minutes. Resolve it without discarding the valid portion. See [overlap calculations](PARTICIPATION_CALCULATIONS.md) and [shift-end responses](SHIFT_TIMEKEEPING_INTEGRATION.md). Resolve attendance separately after deciding time.
