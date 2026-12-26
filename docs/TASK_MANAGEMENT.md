# Managing work in Revty 0.6.0

Open **Tasks** from the sidebar or **More** on a phone. On a narrow screen, use the task area picker under the heading. On Home, **My Tasks** opens the same workspace. You can check an item or finish ordinary assigned work directly on its card. Changes save to the server. After a conflict or uncertain connection, refresh and check the saved result before retrying.

## Find the next thing to do

- **My Tasks** shows unfinished assignments and requests directed to you. Select Ready, Blocked, Priority or Upcoming to narrow the list. Select again to clear the shortcut.
- **Current Shift** uses a current claimed occurrence or a linked open clock. **Available Tasks** shows voluntary openings, assistance requests and queue handovers. A future or blocked opening may appear before you can claim it.
- **Team Tasks** shows published current work and results. Look in **Blocked Tasks** for obstacles and waiting prerequisites. **Handovers** includes pending offers and previous decisions. **Completed Tasks** includes archived results.
- Search by title, choose a queue, or expand **Filters and alerts**. Today and This week use the business zone and the due date, then the opening date, then creation if neither is set. Due date filters only actual deadlines. Priority, category, status and current shift can narrow the same list.
- Switch between Checklist, Detailed and Board. Open a card title for instructions, related tasks, progress, decisions and history. Board columns group work. Use the labeled actions instead of dragging cards.

An assignment or claim never clocks you in. Follow the [normal time rules](TIMEKEEPING.md) for working time. A task can be documented without an open clock. It creates no session or hours.

## Create a responsibility

Owners and managers can choose **Create task**, type a title, review the category and publish a single available opening. To limit work to a shift, open the occurrence from Schedule and choose **Add task**.

| Choice | Result |
| --- | --- |
| Individual | One named active partner. Choose a claimant for a shift-specific duty. |
| Shared | One result with several contributors. The first selection is primary. Other eligible helpers can record their own work. |
| Shift | The current roster shares one result. Roster changes update unfinished work. |
| Each | Separate individual results for the selected people or for each claimant of a shift, including later claimants. |
| Available | Eligible partners volunteer until capacity fills. The first successful save reserves a place. |
| Ongoing | The responsibility can remain unassigned until management selects a partner. |
| Additional accomplishment | Partners record completed work outside the plan using the separate action at the top of Tasks. |

Use **Instructions, timing and location** for description, location, instructions, completion requirements, management-only notes, suggested finish, estimated minutes and exclusivity. Available from controls when work can start. Due by drives overdue and reminder behavior. Suggestions must fit inside the window. Exclusive work requires both ends and prevents overlapping exclusive commitments for the same person. There is no minimum task count.

Choose Low, Normal, High or Urgent, select required or optional and choose a [verification rule](TASK_ACCOUNTABILITY.md). Open **Checklist** to add up to 60 steps. Use the arrows to reorder before publication. Make optional items optional individually. The check saves the person, time and any note entered **before** checking. Required items gate submission. Progress shows required done and remaining, optional done and the fraction of all items checked. A completed result can have less than 100% of all items checked.

For ordinary tasks use **Save draft** to hold publication. Find it in **Task Management → Drafts**, open its title and expand **Manage responsibility** to edit, publish or retire it. Per-person and calendar batches publish together. Published steps can be extended. Existing published text, order, required flags and completed items are preserved. Edit dependencies separately in the [dependency view](TASK_DEPENDENCIES.md). To move unfinished work, see [handovers](TASK_HANDOVERS.md).

## Templates and repeated work

1. Check **Also save a reusable template** to store a starting specification. On another task use **Start from template**, check dates, people, location, prerequisites and private notes before publishing.
2. For independent calendar work, set **Available from** and **Repeat on a calendar**. Choose Daily, Weekly, Selected weekdays, Every other week or Monthly. The interval multiplies that frequency. Include the anchor weekday in a weekday selection. Set a last date, a count, or clear both for continuing work.
3. Check the preview. Up to 60 dates are processed at once. Use **Task Management → Templates and recurring tasks → Generate next dates** to extend a series. The earliest limit wins. The business calendar is anchored to the original date. January 31 can yield February 28 or 29 and then March 31. Overnight deadlines retain their local day offset. A nonexistent local time skips that occurrence, and a generated ambiguous time uses the earlier instant. Choose unambiguous manual times.
4. **Edit template** affects subsequent generation. Keep the original anchor for an existing series. Overlapping dates are refused. For a different starting point, create another series. To revise generated work, edit a single occurrence, the selected and following untouched future occurrences or all untouched future instances. Batch edits preserve the opening dates and individual prerequisite edges. Completed work and instances with recorded activity stay intact.
5. For duties tied to scheduling, use **Shift responsibilities** in Create Shift. Add up to eight custom or library duties, each required or optional, once per shift or per person. These follow the generated shift occurrences. Shift dates, staffing and responsibility scope replace standalone timing and participants. Recheck prerequisites on the actual occurrences.

## Try Summit Studio on Windows

Run `npm.cmd run demo` after a build with the private PostgreSQL instance running. Confirm **DEMO revty_test** only if replacing that disposable database is acceptable. Leave the terminal open, visit [the demonstration](http://127.0.0.1:4397), check the fictional banner and use temporary account details printed there. Use a second browser profile for another role. Stop with Ctrl+C before tests. The next demo replaces previous demonstration work.

Start with **Aspen · Produce customer order** and its three prerequisites. Resolve the materials delay as the owner, finish **Confirm materials** and return to production. Compare the finished Cedar sequence, review the gallery signs, claim the welcome desk restock as a partner and follow the welcome kit handover. See the [release report](PASS_6_REPORT.md) for the full practice sequence.

## Pass 6A update

Choose a published procedure when creating a task and copy its checks if needed. For narrowly necessary qualifications, see [position eligibility](SHIFT_ELIGIBILITY.md). A cancelled occurrence now supports [optional responsibility restoration](TASK_RESTORATION.md) with fresh claims.

## Proposal implementation

**Propose a change** on published tasks opens an editor with the task linked. Approved plans can generate voluntary drafts once. Review the steps in order, publish each prerequisite first and use existing assignment and claim controls. See [business decisions](BUSINESS_DECISIONS.md). Suggested alternatives check eligible task and shift positions. Reopening requires reassignment when an original partner is inactive.

## Resource needs

Use [Work Requirements](RESOURCE_RESERVATIONS.md) to associate specific items or interchangeable equipment with work. Resource blockages reuse task records and alternatives. Confirm resolution explicitly. No automatic completion or attendance change.
