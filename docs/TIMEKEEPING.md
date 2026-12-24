# Using the time clock

## Start and stop work

1. Sign in. On **Home** or **Time**, look for **Clocked out** and the business clock. Check the [shift clock](SHIFT_TIMEKEEPING_INTEGRATION.md). Choose **Clock In for Shift** for scheduled work or **Clock In** to record unscheduled work. Wait for **Working**. No category or assignment is required.
2. Keep one timer for all activities. Open **Activity checklist**, choose a category and enter an accomplishment. Leave **Completed** checked for finished work, or clear it for an item you will check off later. Use **Edit** or **Remove** to correct the list before submission. Add unplanned work the same way. Supporting notes are private.
3. Training, meetings, business travel, administration and ordinary reasonable breaks count. To exclude a personal interruption, optionally add a short private note, then choose **Pause Work**. No personal details are required. Wait for **Paused**. Choose **Resume Work** when you return. You can pause several times.
4. Choose **Clock Out**, or **End Session** while paused. Wait for the stopped time. Your timer has stopped before the summary opens. Completed activities form an editable starting summary. Check the wording, add anything missed and choose **Submit summary**. **Accepted summaries and completed activities are team-visible.**
5. If you need more time, select **Save draft**. Open Home or **Time → History**, expand a **Summary required** record and finish it later. Unsubmitted typing can be lost on navigation. The recorded start, pauses and stop persist. You can clock in again for a separate session.

An ordinary scheduled session can be accepted automatically after summary. For new unscheduled work, supply an explanation at submission and wait for review. Historical sessions retain the original rules. Conditions such as an overlap, an unresolved concern, unusual duration or forced stop require review. Never record the same period again to replace a pending submission.

## Check the timer

- The time display follows the server. Closing a tab, changing devices, signing out or restarting the phone does not clock you out. Reconnect and open Revty to see the recorded state. A running session continues during a connection failure.
- If an action fails, reconnect, choose **Refresh status** and check the clock and history before retrying. Check for a stopped session before sending another clock-out. Revty has no offline queue. Use the manual or correction workflow if the action never reached the server.
- The default reminders apply at 8, 12, 16 and 24 working hours per session, excluding pauses. At 12 hours choose **I’m still working** if appropriate. At 16 hours a review is needed. At 24 hours the entry needs reconciliation. The recorded time remains intact. Stop a forgotten timer and correct the end time. Never submit invented activities.
- Owners can adjust the four increasing thresholds under **Administration → Working time reminders**. Owners and managers can create, rename, archive and restore custom categories under **Time → Settings**. Built-in categories can be archived and restored. Earlier activity labels remain unchanged.

## Enter missed work

Choose **Time → Manual time**. Use your own name or, if authorized, select the person who worked. Enter both dates and times in the displayed business zone. Advance the date for overnight work. Add pauses in order and enter their start and end dates. Open **Activities & categories** to add accomplishments, check the summary and explain why the clock was missed. Check the calculated duration, then **Submit for review**. Wait for independent approval. You will see these hours in confirmed participation only after acceptance.

## Find records and messages

- **Time → Overview** shows days worked, monthly percentages, combined time, recent accomplishments and open items. Select previous months using the arrows.
- **History** lists your sessions. Choose a range or **All dates** and a review status. Expand the record for the entire session, clock history, decisions and requests. See [reviews and corrections](TIME_REVIEW_AND_CORRECTIONS.md).
- **Team activity** shows current statuses and accepted totals. Expand a person, then a session to inspect its summary and adjustments. Use the month picker for prior months. Read [participation calculations](PARTICIPATION_CALCULATIONS.md).
- Open the bell for unread messages and history. Select **Open session** where available. Choose **Mark as read** or **Mark all as read**. Following a link checks current access.

## Try Summit Studio on Windows

Start the private database and use a dedicated PowerShell window in the project folder.

```powershell
Set-Location -LiteralPath 'D:\Revty Business Model'
npm.cmd run db:start
npm.cmd run demo
```

This replaces **only the disposable revty_test data**. Enter `DEMO revty_test` if ready. Leave the terminal open. Use the temporary password printed next to the account. Open [the demo on port 4397](http://127.0.0.1:4397) and check the fictional banner. Your regular business remains on [port 4317](http://127.0.0.1:4317). Sign out between accounts or use separate browser profiles. Two ordinary tabs share a login.

| Demo account | Try this |
| --- | --- |
| owner@example.test · Maya | Inspect the running timer. In Review center, examine a manual entry, a management correction, a long session and a concern. Check earlier overrides under Team activity. |
| manager1@example.test · Noah | Inspect a second running timer, approved correction history and owner review. The correction this manager submitted needs someone else’s decision. |
| manager2@example.test · Zara | Review another manager’s changes and look up a rejected correction under History → All dates. |
| partner1@example.test · Avery | Resume the paused timer. This regular partner is a designated reviewer. Review the owner’s pending manual entry here or as a manager. Only the first decision applies. |
| partner2@example.test · Iris | See pending manual time and a private concern. Add supporting information and check the notification history. |
| partner3@example.test · Rafa | Inspect a long session and management-proposed adjustment. |
| partner4@example.test · Kai | Stop a forgotten timer, then request the correct end time and explain the change. |
| partner5@example.test · June | Complete a missing summary. Start a second session and try the checklist. |

Try [voluntary shifts and attendance](SCHEDULING.md#try-the-fictional-team) in the same demonstration. The former and inactive example accounts cannot sign in. Use **Team activity** in a previous month to inspect the former partner’s time. Use **All dates** in History if the example is in the preceding month. To test the conditional override in this disposable workspace, sign in as owner and submit a manual entry for a free period. Remove the designation and temporarily deactivate both managers. This also stops any affected running clocks. Reopen the pending owner request and review the override confirmation. Restore the managers or recreate the demo when finished.

Use Ctrl+C to stop the demo before running automated tests. Each new demonstration re-creates the fictional records and replaces temporary credentials. See [setup](../README.md), [testing](TESTING.md) and [pgAdmin](PGADMIN.md#inspect-timekeeping).

## Responsibilities on the existing clock

Home shows [current tasks](TASK_MANAGEMENT.md). The same clock continues while a partner changes tasks, reports an obstacle or helps someone else. A completed item, contribution, submission or additional accomplishment can add a completed activity to the open session. Clock-out stops timing before the editable recap. The recap shows recorded contributions and applicable unfinished work. Add a reason, save a draft or prepare a [handover](TASK_HANDOVERS.md). Existing review, unscheduled work and correction rules still apply. Incomplete work never prevents clock-out.

## Teaching and learning

Use the same clock, approval, summary and correction paths for legitimate training as for other work. [Peer sessions and course activities](TRAINING_MANAGEMENT.md) append descriptions to an existing session. Reading, agreements, results, qualification status and task restoration create no time. Record actual time even if restricted work requires a separate review.
