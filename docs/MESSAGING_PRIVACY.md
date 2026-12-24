# Messaging privacy and retention

## What private means

Revty applies permissions on the server. Messages are stored as readable text in PostgreSQL. **There is no end-to-end encryption.** The development server uses local HTTP on loopback. A privileged machine administrator, database owner, backup operator or someone with a participant’s unlocked browser can potentially read content. Avoid sensitive personal or financial details. Keep the service local. The inspection roles have metadata access as described in [pgAdmin](PGADMIN.md). Relationship IDs and timing are themselves sensitive.

| Change | Result in the app |
| --- | --- |
| Inactive, former or expired session | No authenticated message access. A reactivated account needs a fresh session. Existing records are preserved. |
| Direct participant inactive | Both sides lose the conversation until both are eligible again. The same pair then retains its history. |
| Group removal, departure or suspension | The group disappears. Rejoining requires a new addition. Earlier bodies, pins, search matches and reply excerpts stay outside the new admission window. |
| Shift claim or extra position | Access includes earlier coordination and shift notices for that specific occurrence. Other occurrences in a series have their own permissions. |
| Release or completed exchange | Assignment access ends immediately unless another qualifying position or management authority remains. A pending offer alone changes nothing. |
| Shift completes or is cancelled | Eligible completed assignments retain access. Participants on a cancelled occurrence can consult history. New discussion posts and ordinary edits are disabled there. Reopening requires a new claim. |
| Promotion or demotion | Current management can review earlier management coordination and official management announcements. Previous management authority alone gives no access. |
| Message report | Independent management reviewers can see the submitted evidence and report details. They do not gain membership. See [moderation](MESSAGING_MODERATION.md). |

Every request checks the live session and applicable scope, including previous URLs, retries, unread counts, search, quoted text and notices. Current conversation previews are confined to Messages. Notifications do not include message text, names or report explanations. The general audit stores action identifiers and actors. Only your own ordinary read position is shown. Explicit announcement receipts are a separate management feature.

An already delivered page may remain visible until refresh or the next successful poll. Disconnecting cannot retract content already received. There is no offline message store. An account change clears component state and tab drafts when detected. Sign out and close shared browser windows. Copies, clipboard contents, screenshots and downloads remain under the recipient’s control.

## Interim retention policy

Authors can edit ordinary posts for 30 minutes from server creation time and remove their own ordinary messages later. Removal hides the text, clears the pin, suppresses search and previews and leaves a placeholder. Existing replies lose the excerpt. The stored message, prior versions, original author and time, report evidence and audit references remain. Management removal of shared content requires an explanation. Announcement revisions retain prior text and version-specific acknowledgment records.

There is **no automatic purge**. The financial retention rule does not set a lifetime for private chat. Archive and mute are personal settings. Before real use, decide retention periods by category, backup expiry, access to historical evidence, deletion and preservation requests, and independent escalation. See [open questions](OPEN_QUESTIONS.md). There is no surveillance, public read tracking or link between messaging activity and time or earnings.

## Task references

A task link does not grant admission to a shift room or a private conversation. Chat access and task visibility are checked separately. Only the explicitly shared message or remaining-work text goes to the discussion. Task descriptions and ordinary handover details are team-visible. Keep restricted information in the appropriate private channel. See [task accountability](TASK_ACCOUNTABILITY.md).

## Idea rooms

A published idea's canonical discussion is team-visible. Referencing an idea never changes a private conversation's audience. Do not copy private information into team fields. Discussion reports follow existing messaging policy. Separate business-content reports and management notes are kept outside the shared register. [Voting confidentiality](ADVISORY_VOTING.md) applies only to the ballot workflow.
