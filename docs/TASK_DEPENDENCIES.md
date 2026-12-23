# Prerequisites and operational delays

Open a task and expand **Dependencies**. On desktop read from the prerequisites on the left through the selected task to the work it enables. On phones read top to bottom. Select a title to inspect that task and use Back to return. A prerequisite lists responsibility, state and any open obstacle category. A check on one step does not finish the prerequisite.

## Set up parallel work

1. Publish Receive order. Create Verify requirements, Confirm materials and Prepare equipment. Select Receive order as a prerequisite for each.
2. Create Produce order. Select all three parallel tasks. They can belong to different people, categories, shifts or months.
3. Add inspection after production, then packaging and delivery. To change an existing task, use **Add prerequisite → Require task**. Check both sides in the dependency view.
4. Complete the branches in any order. Management-reviewed work satisfies a requirement only after acceptance. The last satisfied requirement lifts that wait. Other obstacles, earliest start and handovers still apply.

For recurring work, generate each prerequisite series first. Select those series in the dependent calendar editor. Each generated date needs exactly one corresponding prerequisite per series on that business date. Generate missing dates upstream before extending a dependent series. Missing or ambiguous matches roll back the batch. One-off edges never automatically repeat.

## Fix a changed requirement

| Event | Result and action |
| --- | --- |
| Prerequisite cancelled | The dependency stays outstanding. Require a replacement and remove the obsolete edge, or waive it with a reason. |
| Completed prerequisite reopened | Unfinished downstream work waits again. Completed downstream results keep their history and receive review flags. |
| Upstream work completed again | Management reviews flagged results in order and uses **Confirm reviewed result** with an explanation or reopens the affected work. |
| Removal or waiver | Management records a reason. The edge retains the people, times and decision. The original task keeps its actual state. |

Current requirements are stored as explicit directed links. In one serialized write, the service checks business scope, self-reference, duplicate active links and every branch of the proposed chain. A second visit on the active traversal path rejects a cycle. PostgreSQL also checks inserted links recursively under a transaction lock and enforces a unique active pair. This prevents two simultaneous opposite requests from both succeeding. Readiness propagates through all descendants. A completed but flagged result cannot satisfy the next step until reviewed.

## Record an obstacle

Choose **Report obstacle**, pick the cause, optionally link a required prerequisite, explain the situation and describe any assistance needed. Causes include customer or supplier delays, missing materials or instructions, equipment, staffing, safety and approval. The task may be both overdue and blocked. Separate reports stay open independently. An assignee, reporter or management can explain and resolve an applicable obstacle. Resolving a supplier delay leaves any remaining equipment delay or prerequisite wait in place.

Open **Other work you can do** to switch to another ready assignment, shared task or voluntary opportunity. Use **Available Tasks** for help requests. The blocked task stays assigned. If nothing fits, choose **Tell management no alternative is available**. Management reviews that report in **Concerns**. Keep the existing clock and follow normal rules for breaks and clock-out. No delay creates, deducts or approves a working interval.
