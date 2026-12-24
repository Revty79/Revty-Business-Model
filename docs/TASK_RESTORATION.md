# Reopening a cancelled shift

An owner or manager opens **Schedule → Schedule Management**, locates the future cancelled shift and expands **Reopen shift · Review responsibilities**. Check the prior state, original assignment, completed and outstanding steps, dependencies, handover history, qualification issues and reassignment warnings. Follow the task history for contributions and decisions.

| Choice | Effect |
| --- | --- |
| Reopen shift only | The default. All cancelled responsibilities stay closed. |
| All cancelled with this shift | Restore only work cancelled by this occurrence. Completed, archived and independently cancelled work stays protected. |
| Select individual responsibilities | Select outstanding work. Include an independently cancelled task only with an explicit explanation. |

Choose **Confirm reopening**. If another manager changed the shift or the selected preview became stale, refresh and review it again. The operation uses one serialized transaction with the shift version and task versions. Failures roll back the entire change. A repeated stale submission cannot duplicate tasks, completed steps, handovers, contributions or dependencies.

Restoration reuses each task identity. Existing completion and contribution records stay intact. Closed handovers remain historical. Obstacles closed with cancellation return for review. Dependencies are recomputed. Review unresolved issues, coverage, availability and new claims before assigning work. Even the original partner needs a fresh voluntary shift claim. No previous claim is recreated and no hours are recorded.

The event history records the manager and time, selection, restored and excluded tasks, previous assignments, dependency references and any exceptional reason. Management and active previous assignees receive operational notices. The [inspection guide](PGADMIN.md) explains the summary view.
