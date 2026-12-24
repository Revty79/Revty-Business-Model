# Messages in Revty

Choose **Messages** on the sidebar or the speech bubble in the header. On a phone tap a conversation to open the full panel, then the back arrow to return to the inbox. The header badge counts conversations with unread activity, including muted and archived ones. A number on a conversation counts unread messages from others. The unread divider and last read marker appear in history when the corresponding messages are on the current page.

## Find the right audience

| Area | Who can read and act |
| --- | --- |
| General | All active working partners. Share team-safe information and web links. Management can pin and moderate shared messages. |
| Direct | Two active accounts only. **New → Direct**, search by name and select the person. Selecting the pair again opens the same conversation. Either person can pin a message. |
| Groups | **New → Group**, enter a name and optional description, select active partners and choose **Create group**. The creator administers the group. New members see history starting with their addition. |
| Shifts | Current assignees and management. A new claimant can read **earlier coordination for that occurrence**. Discuss only information suitable for future assignees. |
| Announcements | Official posts from management for all active partners, management only, or one assigned shift and management. Choose the Announcements filter to see applicable feeds. |
| Management | Current owner and managers. Promotion brings access to prior coordination. Demotion ends it. Time review permission alone gives no access. |

Read [who can see what](MESSAGING_PRIVACY.md) before posting. Keep attendance explanations, exchange details, concerns and time disputes in their restricted workflows.

## Write and find messages

- Type plain text and emoji. On a desktop press Enter to send or Shift+Enter for another line. On a phone use Return for line breaks and the send arrow to deliver. **@** opens the participant selector. Choose up to five different people. Tap a selected name to remove it.
- **Reply** quotes an accessible excerpt. Select the quote to open the original. **React** adds an emoji and tapping your reaction again removes it. Use **More** for copying, editing, removing, [reporting](MESSAGING_MODERATION.md) or pinning when permitted. Open **Pinned** to jump to one of the ten most recent pinned messages.
- Ordinary and handover drafts stay in memory in this tab as you move between conversations. Reloading or closing the page loses drafts. Check the sending status. After an uncertain delivery, choose **Retry** without changing the draft. The retry reuses the request identifier. Editing the draft creates a new submission. Independently typed identical messages in two tabs are separate requests.
- **Find conversation** matches names. Filter by unread, type or archived. **Search** covers accessible text, announcement titles and conversation names. Narrow by sender, type, conversation and dates in the business time zone. Select a result to jump to that point. **Load older messages** and **Older matches** move back 30 at a time. **Back to latest** returns to the newest page.
- **Mark as read** advances your position through the latest activity shown for that conversation, including newer pages. **Read all** covers all authorized rooms. Read state follows your account. These actions do not acknowledge announcements.

## Manage a conversation

Open the information button beside its title. **Pin conversation** moves it up in your inbox. **Archive for me** hides it in Archived until you restore it. Personal pinning, archiving and muting do not affect other members. A pinned message inside a conversation is shared with eligible readers.

Group administrators can edit the name and description, add or remove members, grant another administrator role or transfer their own. Group control grants no wider business authority. Membership events appear in the thread. Leave from the information panel. If the last administrator leaves or loses account access, the earliest remaining admission, with account ID breaking ties, takes over. If everybody leaves the group becomes dormant.

## Schedule and handovers

Choose **Discuss this shift** on an eligible calendar card, shift detail or the current shift panel. A discussion opens on first use. Find existing ones under **Messages → Shifts**. Check the date, location and participant list, especially for recurring work. Use **@** to prepare a delay, request help or coverage, ask management a question or label a handover. These posts go to the whole shift audience. Use Direct for a private question. A handover records communication only. Use [the scheduling workflow](SCHEDULING.md) to release or exchange work and [the clock](SHIFT_TIMEKEEPING_INTEGRATION.md) to record time or request extensions.

## Official notices and alerts

Management chooses **Publish announcement**, selects an audience and optional occurrence, adds title and text and chooses priority. Expiration uses the business zone. There are options to pin, link to a Revty destination and require acknowledgment. The shift header also links to the specific occurrence. **More → Revise** preserves the prior version. Review **Previous versions** and acknowledge the new version separately if requested. Expired notices stay in history but can no longer be acknowledged. Management can expand **Acknowledgments** to see the current audience. Acknowledgment confirms review only. It grants no consent to work, policy, money movement or payment.

Use **Alerts** for business-time quiet hours, including overnight, and the announcements switch. In conversation information choose All, Mentions and replies or Muted. Mentions mode also allows group additions and priority or acknowledgment notices. Quiet hours suppress matching alerts without a later burst. These settings leave the inbox and timekeeping reminders available. Generic in-app notices group activity by conversation. Restricted review notices remain separate. No external delivery.

## Try Summit Studio on Windows

Stop automated tests and any previous demo first. From the project directory run `npm.cmd run demo`. Confirm **DEMO revty_test** only when the disposable test data can be replaced. Open [the temporary app](http://127.0.0.1:4397). Use the one-time terminal output privately. Use two different browser profiles or one normal and one private window for different accounts. Ordinary tabs share a cookie. Ctrl+C stops the demo. Recreating it replaces the test workspace and credentials.

| Sign in as | Suggested checks |
| --- | --- |
| owner@example.test · Maya | Check General pins, search for Studio update across 34 days, load older history and restore Autumn gallery from Archived. Open Workshop setup, inspect the handover and publish an important announcement requiring acknowledgment. |
| manager1@example.test · Noah | Open the existing direct conversation with Maya. Check the acknowledged visitor notice, review the new one, inspect the moderation queue and open Workshop setup. |
| partner1@example.test · Avery | Send Iris a direct message. Create a group and verify additions. Review and acknowledge the visitor notice. Check your reports. A designated reviewer has no Management thread. |
| partner2@example.test · Iris | Receive Avery’s message without reloading. Open Print workshop crew, change Muted to All, reply, mention, react and report a fictional example. Open Walk-in welcome desk to coordinate. |
| manager2@example.test · Zara | Check the welcome desk, compare the management conversation and review a shared report resolution. Managers cannot browse the private crew group or Avery and Iris’s direct conversation unless eligible. |

See [verification and limits](PASS_5A_REPORT.md). Never use personal messages or real business data in the test workspace.

## Coordinate a task

Use **Discuss this task** to post a linked message in General or the associated shift discussion. A [handover](TASK_HANDOVERS.md) can optionally share remaining work there. Select **Open task** on an authorized post to inspect the current responsibility. Use Tasks to accept, verify or resolve it. A posted or edited message never makes that decision.

## Business discussions

Open a published suggestion or proposal and choose **Open discussion**. One team thread follows the record across revisions. Choose an optional topic before typing or use ordinary replies, mentions and reports. Use **View idea and decisions** to return. Discussion is visible to active partners. Private rooms remain separate. Reactions and comments do not cast votes.
