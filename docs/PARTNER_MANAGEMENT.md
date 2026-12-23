# Managing working partners

Open **Partners** on the sidebar, or **More → Partners** on a smaller screen. Choose a name to see the profile. **Back to directory** returns to the list. Everyone who works has the same weight per accepted minute, including managers and the owner.

## Start a fictional demonstration on Windows

You can try every role without changing your own business. Use the existing project folder. A fresh checkout needs the [initial Windows setup](../README.md#windows-powershell-with-installed-postgresql) first.

```powershell
Set-Location -LiteralPath 'D:\Revty Business Model'
npm.cmd run db:start
npm.cmd run demo
```

1. The demo asks whether to **replace the disposable revty_test database**. Finish any automated tests first. Type `DEMO revty_test` to proceed. Any other response cancels. This does not reset or populate development.
2. Keep this terminal open. For timekeeping examples see [the demo account map](TIMEKEEPING.md#try-summit-studio-on-windows). It prints temporary fictional credentials once. Pick **owner@example.test**, **manager1@example.test** or **partner1@example.test** and use the matching password from the terminal. Protect this output. Passwords change every time you recreate the demo.
3. Open [the local demo](http://127.0.0.1:4397). Confirm the port and **Summit Studio** workspace. Your regular business is on [port 4317](http://127.0.0.1:4317). If TEST_PORT was changed, follow the address printed by the demo.
4. As owner, open Partners. Expect ten registered people, eight active, one inactive, one former, two managers and one pending invitation. The active group comprises one owner, two managers and five regular partners. Open the former partner and try restoration. Open Invitations and try renewing the expired entry. The original demonstration links have no stored usable code. **Replace link** generates a fresh one.
5. As a manager, try opening an active regular partner and changing the position. Open **Recommendations** to review submissions. As **partner1**, inspect your own history, submit a recommendation and withdraw it. Sign out between roles or use separate browser profiles.
6. Stop the demo with Ctrl+C before running tests. The demo holds the test management lock. Tests and the next demonstration replace disposable data. You can run `npm.cmd run db:stop` once both the main app and demo are stopped.

If you see no demo, make sure the private cluster is running, `npm.cmd run test:db:init` has been run on this installation, and `npm.cmd run build` has completed. Do not use development reset or seed commands for this exercise.

## Find a person

- Type part of a name, role or responsibility in the search box. Choose a filter or select a count. Sort by role, name, newest, oldest or status. The registered total excludes invitations. Manager counts include all visible people assigned that role.
- Owners and managers can browse active, inactive and former accounts. Regular partners see the active directory. Invitation counts and lists are limited to roles the viewer can invite. Use **Invitations** for all invitation statuses.
- Select **My history** to see your own timeline. The original join date stays unchanged through inactivity, departure and restoration. Times use the business time zone. Private status reasons are only visible to authorized management.

## Update a profile

Open **My profile** to edit display name, first and last name, skills and biography. These fields are shared with people who can view your profile. Leave private details out of them. An existing account can fill in missing names without changing its login. A contact preference stays private unless you deliberately share it with authorized management. Clear the checkbox and save to stop sharing. Your sign-in email remains private.

The owner can maintain business positions. Managers can maintain them for regular partners. Select the person, edit **Position or responsibility** and choose **Save position**. Positions confer no permissions. The Participation panel links to team hours and explains what is still unavailable.

## Manage roles and access

| Action | Who can do it | Steps |
| --- | --- | --- |
| Grant or remove management | Owner | Open a partner and select **Make manager** or **Remove manager access**. Check the name and confirm. |
| Temporarily suspend | Owner for a manager or regular partner, manager for a regular partner | Choose **Deactivate**, enter an optional private reason and confirm. |
| Return an inactive person | Same scope as suspension | Filter **Inactive**, select a profile and choose **Activate**. They must sign in again. |
| Record a departure | Owner | Choose **Record departure** and confirm. Revty records the time and marks the partner former. |
| Restore a former member | Owner | Filter **Former**, select the person and choose **Restore partner**. Confirm the existing role before restoring. |

There is only one owner. You cannot remove the owner, suspend yourself or elevate yourself. A change in role applies on the next protected request. Suspension or departure ends sessions immediately. Pending invitations issued by a person losing management authority or access are revoked. An authorized manager or owner can issue a new link. No one is automatically suspended for inactivity. No action here deletes an account.

Departure preserves all history. In future monthly closing, people who depart during the month remain eligible for their applicable distribution based on accepted time. A separate authorized process must deliver their statements. [Timekeeping](TIMEKEEPING.md) preserves accepted work and stops open timers for reconciliation on loss of access. Operational financial activity remains unavailable.

## Recommend a person

1. Select **Recommendations**. Enter the prospective partner’s name and the reason. Contact information, skills and additional notes are optional. Submit once.
2. Follow the status in your list. **Withdraw** and confirm while the recommendation is submitted or under review. An unrelated regular partner cannot see it.
3. Owners and managers can choose **Review** or **Edit review** to add confidential notes. **Decline** ends review. **Invite** opens the invitation form with the supplied name and email when available. A non-email contact is shown for reference. Enter an email if needed.
4. The recommendation becomes **Invited** only when a new invitation succeeds. This records that a link was issued. Follow subsequent acceptance, expiry or revocation in **Invitations**. A recommendation creates no account.

See [inviting and joining](PARTNER_ONBOARDING.md) and [pgAdmin inspection](PGADMIN.md#inspect-partner-management).

## Scheduled commitments

Suspension or departure releases outstanding positions, closes affected exchange offers and alerts management. Time already recorded and the original assignment remain traceable. Reinstatement restores access. The person may choose new commitments. Management may [invite a partner](SHIFT_MANAGEMENT.md) after consulting optional availability.
