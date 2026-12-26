# Browse Revty with pgAdmin 4

pgAdmin is optional. Use it for local development only. The normal application and test runner work without it. The Compose profile connects to the Compose PostgreSQL volume. A native PostgreSQL cluster uses different storage.

### Using the installed Windows pgAdmin with the native cluster

Start the native database and initialize both environments as described in the [README](../README.md). Run `npm run pgadmin:servers`. Open pgAdmin 4 from the Windows Start menu. In **Tools → Import/Export Servers**, choose **Import**, select `.local/pgadmin-servers.json` in this project, review the three Revty entries and finish. Leave any option to remove existing server definitions **off**. The generated file uses 127.0.0.1 and DB_PORT, with no passwords. Use the database password fields below. A local desktop installation has its own sign-in or master password. The web login and port 5050 below apply to Compose.

## Start and sign in

1. Follow the [Compose setup](../README.md#docker-compose-alternative) through database initialization and client generation. For demonstration data, use `npm run db:seed` before creating an owner and `npm run test:db:seed` on an empty test database. A real local owner and the fictional development seed are alternatives.
2. Run `docker compose --profile inspection up -d pgadmin` from the project folder. The first launch may take a minute. Check `docker compose --profile inspection logs pgadmin` if it does not open.
3. Visit [http://localhost:5050](http://localhost:5050). Sign in with **PGADMIN_DEFAULT_EMAIL** and **PGADMIN_DEFAULT_PASSWORD** from your private `.env`. This is the pgAdmin application login. Keep it separate from the Revty owner account.
4. In **Object Explorer** expand **Revty local**. Double-click the connection you want. Enter the indicated database password from `.env` when asked. No production server is registered.

| Connection label | Database login | Password field | Access |
| --- | --- | --- | --- |
| Development \| READ ONLY \| revty_development | revty_inspect | INSPECT_PASSWORD | Read selected development data |
| Test \| READ ONLY \| revty_test | revty_inspect | INSPECT_PASSWORD | Read selected disposable test data |
| Development \| EDIT BUSINESS NAME \| revty_development | revty_editor | EDITOR_PASSWORD | Read selected data and update the development business name |

The pgAdmin login is initialized on first launch. Configuration and preferences persist in `pgadmin-data`. Server definitions load on first launch. Changing the initial password variables will not rotate stored accounts. Do not register the cluster administrator. Keep the port mapping on 127.0.0.1. To change only the port, edit PGADMIN_PORT and rerun the profile start command.

## Find and inspect records

- Expand the connection, then **Databases**. Check the exact database name and the connection label before every change. For an independent check, right-click the database, choose **Query Tool** and run `SELECT current_database(), current_user;` with the play button or F5.
- Open **Schemas → public → Tables**. Right-click **Business**, then **View/Edit Data → All Rows**. Try **Membership**, **BusinessSettings** and **AuditEvent** too. For relationships, expand a table's **Constraints** and select a foreign key, or open **Dependencies** and **Dependents**.
- For readable names and roles expand **Schemas → inspection → Views** and open **Partners**. Use **Invitations** for invitation status and timestamps. These views omit passwords, email addresses and token digests. Raw user, session, setup and invitation data is restricted. A permission error on those tables is expected.
- Use the grid's filter control to narrow results. In Query Tool you can run the following read-only search. Replace `Maya` with part of a name, or remove the WHERE line to list everyone.

```sql
SELECT current_database() AS database, current_user AS viewer, name, role, status
FROM inspection."Partners"
WHERE name ILIKE '%Maya%'
ORDER BY role, name;
```

- To export, open the desired table's **All Rows** grid, check any filters and row limits, and select **Download as CSV** in the results toolbar. Store exports privately outside Git. A filtered result contains only the returned rows.

## Inspect partner management

1. Keep existing server definitions. Start the private database with `npm.cmd run db:start`. Open the installed pgAdmin 4. Choose **Test | READ ONLY | revty_test** for fictional data, or **Development | READ ONLY | revty_development** for your workspace. Verify the label and use Query Tool to run `SELECT current_database(), current_user;`. The read-only user is **revty_inspect**.
2. Right-click the database and choose **Refresh** after an upgrade or demo reset. Expand **Schemas → inspection → Views**. Right-click a view and choose **View/Edit Data → All Rows**. The read-only role cannot change the rows.
3. Open **Partners** to see names, roles, dates, titles and current statuses. Copy a partner’s **id**. Open **MembershipHistory** and filter **userId** by that ID. The history includes time, actor, action and relevant transitions. A shared event can appear in multiple people’s histories. Filter by **userId** before counting events for one person.
4. Open **Invitations** for role, inviter ID, expiry, acceptance, revocation and calculated status. Open **Recommendations** for the recommending user ID, status, dates and invitation ID. Match **invitationId** to **Invitations.id**. Contact details, messages, notes and tokens stay hidden.
5. Open **Acknowledgments**. Match **userId**. The **onboardedAt** column indicates completed onboarding. **acknowledgedAt**, **modelVersion** and **explanationVersion** describe an actual review. Blank dates mean there is no record. An existing account can voluntarily acknowledge without onboarding again.
6. To check counts, open Query Tool for your selected database and run the query. A fresh [demo](PARTNER_MANAGEMENT.md#start-a-fictional-demonstration-on-windows) gives eight active, one inactive and one former. Refresh the grid after changing someone’s status in Revty.

```sql
SELECT current_database() AS environment, status, count(*) AS people
FROM inspection."Partners"
GROUP BY status ORDER BY status;
```

Keep edits inside Revty. There is no direct access through these inspection logins to raw profiles, recommendation details, management reasons, acknowledgments, accounts, setup keys, invitation tokens or sessions. Close grid transactions before recreating a disposable demo.

## Find a simulator month

Keep existing Windows server definitions. Start the native database with `npm.cmd run db:start` and open the installed pgAdmin 4. For a workspace upgraded from Pass 1, apply pending migrations with the [local commands](../README.md#local-management-commands) once. Refresh the database tree. No import is needed for existing connections.

1. Open **Development | READ ONLY | revty_development** to see your own saved simulations, or **Test | READ ONLY | revty_test** to see disposable cases. Check `SELECT current_database(), current_user;` in Query Tool. The login should be **revty_inspect**.
2. Under **Schemas → public → Tables**, right-click **Simulation** and choose **View/Edit Data → All Rows**. Find the scenario name and copy its **id**. Empty results are expected until you save a month. Loading an example alone creates no row.
3. Open **SimulationRevision** the same way. Match **simulationId** to the ID you copied. Each **number** identifies one save. Read **engineVersion**, **input** (including notes) and **results**. Archived months are still visible.
4. Under **Schemas → inspection → Views**, open **SimulatedParticipants**, **SimulatedRevenue**, **SimulatedExpenses** and **SimulatedDistributions**. Match both **simulationId** and **number**. Input amounts are dollars, time is minutes and distribution amounts are cents. Divide participation basis points by 100 for a percentage. A blank percentage means no working time.
5. To see the current revision in dollars, open Query Tool on the selected database and run the query below. Refresh the grid after saving a new revision. Use the owner’s simulator to make changes. Both inspection logins have read-only access to scenario data.

```sql
SELECT current_database() AS environment, s.name AS scenario, d.number,
       d.name AS participant, d.role, d.minutes,
       d.labor_cents / 100 AS labor_usd, d.ownership_cents / 100 AS ownership_usd,
       d.combined_cents / 100 AS total_usd
FROM public."Simulation" s
JOIN inspection."SimulatedDistributions" d
  ON d."simulationId" = s.id AND d.number = s.revision
ORDER BY s.name, d.id;
```

A fresh test seed includes eight scenarios. [Testing instructions](TESTING.md) describe restoring them in the disposable database. Keep real credentials and private details out of simulation notes.

## Edit a development record

1. Use the connection marked **EDIT BUSINESS NAME**. Confirm `revty_development` and `revty_editor` with the query above.
2. Open **public → Tables → Business → View/Edit Data → All Rows**. Double-click the **name** cell. Enter a meaningful business name of 1–80 characters. Use **Save Data Changes** to commit or cancel the edit before saving.
3. Refresh the grid, then reload Revty. A name change made with the editor creates a SETTINGS_CHANGED event with the database role. Use Revty for membership and security changes. The editor cannot change those records or connect to the test database.

## Refresh and stop

Close open data tabs and finish or roll back edits before running a reset. After a test run, reset or seed, right-click the database and select **Refresh**. Reopen **All Rows** or rerun the query. If cached objects are stale, disconnect and reconnect. A reset recreates the schema empty. Run the appropriate seed command to see the fictional scenario again.

Use `docker compose --profile inspection stop pgadmin` to stop just pgAdmin. The application keeps running. For additional help see the [container settings](https://www.pgadmin.org/docs/pgadmin4/latest/container_deployment.html), [server definitions](https://www.pgadmin.org/docs/pgadmin4/latest/import_export_servers.html) and [data grid guide](https://www.pgadmin.org/docs/pgadmin4/latest/editgrid.html).

## Inspect timekeeping

1. Open pgAdmin after starting the local database. For Summit Studio select **Test | READ ONLY | revty_test**. For your regular workspace use **Development | READ ONLY | revty_development**. Open Query Tool and run `SELECT current_database(), current_user;`. Confirm the intended environment and `revty_inspect`.
2. Right-click the database and choose **Refresh**. Expand **Schemas → inspection → Views**. Right-click **WorkingSessions** and choose **View/Edit Data → All Rows**. Check the name, status, method, effective start, end, work summary and accepted seconds. Empty end means the clock is still open. Times may display in pgAdmin’s selected zone.
3. Copy a session **id**. Open **ClockHistory**, **PauseHistory** and **CompletedActivities** and filter **sessionId** to that value. Look up a category using **WorkCategories**. A historical activity retains its original label.
4. Open **TimeCorrections** and **ApprovalHistory**. Match the correction **id** to **requestId** to see the adjustment, submission and review decisions. **TimeConcerns** shows status without private allegations. **TimeReviewers** and **OwnerOverrides** show designations and independent-review exceptions. Use the authorized app workflow for explanations or actions.
5. Open **MonthlyParticipation** to see accepted seconds, rounded minutes and confirmed percentages by local month. Compare with **Time → Team activity**. For example, use this read-only query.

```sql
SELECT current_database() AS environment, month, name, seconds,
       "acceptedMinutes", round("confirmedPercent", 2) AS percent
FROM inspection."MonthlyParticipation"
ORDER BY month DESC, name;
```

The monthly view lists contributors with accepted intervals, including former members. It excludes forecasts and proposed changes. None of these views permits edits through either inspection login. Close grids and refresh the database after recreating the test demo.

## Inspect scheduling

1. Connect to **revty_test** with the local inspection account for Summit Studio. Verify the database name with `SELECT current_database();` before inspecting. Development can legitimately have no positions. Use the [scheduling demo](SCHEDULING.md#try-the-fictional-team) for examples.
2. Expand **Schemas → inspection → Views**. After migrating, right-click **Views → Refresh**. After a disposable reset, reconnect, refresh the tree and open a new grid.
3. Right-click **ShiftSchedule → View/Edit Data → All Rows**. Sort by start. Compare **PublishedShifts**, **AvailablePositions** and **RecurringShifts**. AvailablePositions shows open windows with unfilled slots. Personal eligibility still depends on the app.
4. Inspect **Assignments** by shift ID. Compare **ExchangeHistory** and **AdditionalShifts**. Look up a shift or assignment ID under **ScheduleHistory** for recorded actions. The event list omits private snapshots.
5. Open **Attendance** and **ShiftTime** for differences between planned hours and linked sessions. Raw seconds can include open or overlapping submissions. Use **MonthlyParticipation** for confirmed minutes. Unlinked Pass 4 sessions remain in **WorkingSessions**.

In **Query Tool**, run the following read-only comparison.

```sql
SELECT name, title, state, resolution,
       round("scheduledSeconds" / 3600, 2) AS scheduled_hours,
       round("rawSeconds" / 3600, 2) AS recorded_hours,
       round("acceptedSeconds" / 3600, 2) AS accepted_hours
FROM inspection."Attendance"
ORDER BY name, title;
```

These views are read-only even for the development editor. Use the app to manage positions or correct time so consent, concurrency checks, audit history and review remain intact.

## Inspect messaging

1. For fictional data, start the [test demo](TEAM_MESSAGING.md#try-summit-studio-on-windows). Open **TEST / revty_test** with **revty_inspect**. Verify the database label and use `SELECT current_database(), current_user` before inspecting. Avoid open transactions during resets.
2. Expand **Schemas → inspection → Views**. Right-click Views and choose **Refresh** after an upgrade. Use **View/Edit Data → All Rows** on a view. These views are read-only for both inspection and development editor logins.
3. Open **ConversationCounts** for types and totals. **ConversationMetadata** shows room identifier, type, shift ID, creation, message totals, first and last message timestamps and removals. Match the shift ID with **ShiftSchedule**. **ConversationMembership** shows explicit private room and account relationships, admin flag and whether the relationship is open. Business and shift audiences are computed separately. An open row does not by itself grant access.
4. Use **AnnouncementCounts** for current version receipt counts, **ModerationCounts** for case statuses and **MessageNotifications** for grouped read/unread notification counts and latest activity. A notification marked read is neither proof of message review nor acknowledgment.
5. The fresh fictional fixture has six conversation types, nine rooms, 59 posts, a bulletin with one receipt and two reports. Refresh after trying another acknowledgment or report. Test bodies in the app with the intended role. Treat metadata as sensitive. Do not grant access to raw chat tables.

```sql
SELECT kind, count(*) AS rooms, sum(messages) AS posts
FROM inspection."ConversationMetadata"
GROUP BY kind ORDER BY kind;
```

## Inspect responsibilities in 0.6.0

1. Start the local database. Use [Summit Studio](TASK_MANAGEMENT.md#try-summit-studio-on-windows) for examples. Connect to **Test | READ ONLY | revty_test** as **revty_inspect**. In Query Tool, run `SELECT current_database(), current_user` and check both values. Use **Development | READ ONLY | revty_development** only for your own workspace. A newly upgraded workspace can have empty task views.
2. Expand **Schemas → inspection → Views**. Right-click **Views → Refresh**. On **TaskList**, choose **View/Edit Data → All Rows**. Find an Aspen title and copy its id. Title and category are labels. Use the id to distinguish recurring work.
3. **TaskAssignments** shows source, name and assignment dates. A blank end indicates a retained assignment. **ShiftTasks** links an occurrence to its shift id. **TaskChecklist** counts required, completed required and completed optional items for tasks with steps. **TaskContributors** separates contributions from attribution requests and decisions.
4. **TaskDependencies** shows each dependent id and priorId, prerequisite title and progress, link state and decision time. Use the query below. **TaskObstacles** shows manual delay categories. **TaskHandovers** and **TaskVerification** show offers, reviews and exceptions. **TaskCompletion** groups completion and overdue counts by category.
5. After resolving a blocker in the app, refresh the result grid or rerun the query. Close Query Tool transactions before a test reset. Reconnect to TEST after a reset and refresh Views. Both inspection and development editor logins have read-only access to these views. Use the application for changes. No raw task tables, private notes or chat bodies are granted.

```sql
SELECT title, prerequisite, progress, requirement
FROM inspection."TaskDependencies"
WHERE title LIKE 'Aspen%Produce%'
ORDER BY prerequisite;
```

## Inspect training and restoration in 0.6.1

Use the localhost connection labelled for **revty_test** to examine fictional records. Expand **Schemas → inspection → Views** and refresh. Right-click a view and choose **View/Edit Data → All Rows**. The twelve additions are read-only, including for the development editor.

| Views | What to check |
| --- | --- |
| KnowledgeCategories, PublishedVersions, ProcedureLinks | Categories, version numbers and pinned task or shift instructions |
| CourseModules, LearningPrerequisites, EnrollmentProgress | Module order, question counts, requirements and participation totals |
| QualificationDefinitions, QualificationValidity, UpcomingExpirations | Definition type, latest recorded status and upcoming ends within 60 days |
| ShiftRequirements, TaskRequirements | Required, alternative and preferred identifiers and configured position counts |
| TaskRestorations | Shift, time, choice, restored and excluded counts |

Open Query Tool on the intended database and verify it before inspecting.

```sql
SELECT current_database(), current_user;
SELECT title, number, change FROM inspection."PublishedVersions" ORDER BY title, number;
SELECT * FROM inspection."TaskRestorations" ORDER BY at DESC;
```

Try a course and a reopening in the demo, then refresh the query. Some views start empty until that activity occurs. Recorded summaries are separate from the live eligibility decision, which also checks dates, prerequisites, slots and supervisors. Raw revisions, answers, credential references and private notes remain inaccessible to both inspection roles. Do not export private evidence.

## Inspect ideas and decisions in 0.6.2

Connect locally with the inspection account. Confirm the label in the browser tree and run `SELECT current_database(), current_user;` before inspecting records. For the fictional walkthrough select **revty_test**. Expand **Schemas → inspection → Views**, refresh after migrations or demo restart, and choose **View/Edit Data → All Rows**. These views are read-only for both ordinary inspection and development editing accounts.

| View | What to examine |
| --- | --- |
| Suggestions | Published suggestion versions, categories, authors and submission dates |
| ProposalVersions | Revision IDs, template labels, titles and dates |
| Contributions | Team events with actor, version, state and date |
| BallotStatus | Proposal version, ballot, schedule, end and status |
| EligibilityCounts | Number on each captured roster |
| BallotResults | One row per closed choice, votes, cast, absent and eligible |
| OwnerDecisions | Decision history by version and owner |
| ImplementationProgress | Linked published tasks and status |
| HistoricalOutcomes | Report events by version, state, actor and date |

Use **Query Tool** to check aggregates without opening individual records. Each closed ballot should return true in both check columns. Choice counts include explicit abstentions. A zero-turnout ballot has zero cast and all eligible people absent.

```sql
SELECT r.id, max(r.title) AS ballot,
       sum(r.votes) = max(r.cast_count) AS cast_reconciles,
       max(r.cast_count) + max(r.nonparticipation) = max(e.eligible)
         AND max(r.eligible) = max(e.eligible) AS roster_reconciles
FROM inspection."BallotResults" r
JOIN inspection."EligibilityCounts" e USING (id)
GROUP BY r.id;
```

This verifies internal arithmetic against the separately counted roster. It cannot independently reconstruct ballots from restricted selections. A privileged test check also compared grouped counts for every closed choice, returning only mismatches. Do not grant raw tables to reproduce that check. No private notes, private messages, draft text, individual voting choices or voter lists belong in these views. Use the application for explanations and manual narratives.

## Check simulated finances in 0.6.3

Use the local **TEST** inspection connection after opening Summit Studio. Check `SELECT current_database(), current_user` first. The database should say `revty_test`. Right-click **Schemas → inspection → Views** and refresh. Open a view with **View/Edit Data → All Rows**. Results are read-only. Reopen the data grid after a reset. The development connection has only the scenarios created there.

| View | What to check |
| --- | --- |
| ModelVersions, DistributionPercentages | Immutable model IDs, revision, date, publication, owner, reserve and derived worker shares |
| MonthlyAllocations | Standalone months and all twelve annual periods, exact version and model reference, profits and pools |
| AnnualScenarios | Edition ID, name, year, revision and source |
| AnnualParticipation, SurplusDistributions | Fictional IDs, accepted minutes, ownership, labor and individual surplus |
| ReserveMovements | Starting balance, commitments, paid expenses, unpaid plans and end balance |
| RetentionCalculations | Method, prior protection, released amount, average, target and new protection |
| UndistributedFunds, FinancialReconciliation | Held amounts, pending surplus, totals and shortfalls |

Money is stored in cents. Divide by 100 for USD. Participation is in basis points. DistributionPercentages already shows percent. Use the Query Tool with the inspection login. The first two checks should return no rows.

```sql
SELECT id, period FROM inspection."MonthlyAllocations"
WHERE owner + reserve + pool <> distributable OR distributed + undistributed <> pool;

SELECT id, month FROM inspection."ReserveMovements"
WHERE "start" + reserve + added <> "end" + growth + emergency + removed + settlement;

SELECT a.id, a.number, p.name, p.minutes / 60.0 AS hours,
       p.ownership / 100 AS ownership_usd, p.surplus / 100 AS surplus_usd
FROM inspection."AnnualParticipation" p JOIN inspection."AnnualScenarios" a USING (id)
WHERE a.name LIKE 'Adopted%' ORDER BY a.id, p.participant;
```

The original example totals 8,000 hours, $60,000 ownership and $60,000 surplus. Filter by one edition ID if copies share the name. The same ID links annual statements to the annual monthly rows. Avoid sharing exports. Private annotations and credentials are excluded.

## Inspect Pass 7 operational finances

Connect with **revty_inspect** to the local test database after starting the demo. Refresh **Schemas → inspection → Views**. The same projections are read-only for development inspection and editor logins. Fresh development can legitimately show no journal. The 17 new views bring the total to 94. No permission is granted on FinanceEvent or FinanceFile. Keep inspection credentials private.

| Views | What to examine |
| --- | --- |
| FinancialAccounts, FinancialCategories | Built-ins and additions |
| Journal, JournalLines, LedgerBalances, LedgerCheck | Source UUID, date, actor, debit/credit legs, signed totals and per-event differences |
| CashBalances, OperatingRevenue, OperatingExpenses | Cash purposes and the two profit accounts |
| ReserveActivity, Protection | Movements and before/after protection |
| Commitments, Reimbursements | Original, settled and outstanding |
| OwnerSupport, Refunds, Reversals | Funding and linked corrective movements |
| PreviewReferences | Default and subsequent illustrative rate pairs in basis points |

Run these in Query Tool. Values are cents. A credit is negative on the signed lines. Do not filter out originals when also including their reversals. An empty account has no monthly line. Amounts in the demonstration are fictional.

```sql
SELECT current_database(), current_user;

-- Expect no rows.
SELECT id, count(*) AS legs, sum(signed_cents) AS difference
FROM inspection."JournalLines"
GROUP BY id HAVING count(*) <> 2 OR sum(signed_cents) <> 0;

-- Independently reconstruct account totals. Expect no differences.
WITH totals AS (
 SELECT account, sum(signed_cents) AS balance
 FROM inspection."JournalLines" GROUP BY account
)
SELECT * FROM totals t FULL JOIN inspection."LedgerBalances" b USING (account)
WHERE coalesce(t.balance,0) <> coalesce(b.balance,0);

-- Expect zero. Each internal transfer must stay inside cash.
SELECT coalesce(sum(CASE WHEN j.debit=a.account THEN j.cents ELSE -j.cents END),0) AS difference
FROM inspection."Journal" j JOIN inspection."CashBalances" a
ON a.account IN (j.debit,j.credit)
WHERE j.kind IN ('Transfer','Protect','Release');

-- Monthly cash-basis profit. Reversals and refunds carry their actual signs.
SELECT left(day,7) AS month,
 -sum(signed_cents) FILTER (WHERE account='Revenue') AS sales,
 sum(signed_cents) FILTER (WHERE account='Expenses') AS costs,
 -sum(signed_cents) AS profit
FROM inspection."JournalLines" WHERE account IN ('Revenue','Expenses')
GROUP BY 1 ORDER BY 1;

SELECT * FROM inspection."CashBalances" ORDER BY account;
SELECT * FROM inspection."Commitments" WHERE outstanding>0;
SELECT * FROM inspection."Reimbursements" WHERE outstanding>0;
SELECT * FROM inspection."Protection" WHERE
 revised_balance-prior_balance <> CASE WHEN debit='Protected' THEN cents ELSE -cents END;
SELECT coalesce((SELECT sum(outstanding) FROM inspection."Reimbursements"),0)
 + (SELECT balance FROM inspection."LedgerBalances" WHERE account='Reimbursements')
 AS reimbursement_difference;
SELECT * FROM inspection."PreviewReferences" ORDER BY day,sequence;
```

Verify cash against underlying actual records as well. A mathematical zero cannot establish document authenticity or availability of funds. No inspection view discloses confidential allegations, personal receipt contents, bank references or file paths.

## Pass 7A · resources

The guarded migration command refreshes 14 more read-only views for a total of 108. The private ResourceEvent table remains inaccessible to inspection logins. Inspect **EquipmentInventory**, **EquipmentCustody**, **CheckoutHistory**, **AcquisitionReferences**, **MaintenanceHistory**, **ResourceReservations** and **StockCountAdjustments** alongside the views below. Quantities are exact base units. Check expiry before using the unreserved amount. **ResourceShortages** gives recorded requirements, reported blockages and stock evidence. Use the workspace for date-specific equipment conflicts, assigned reservations and alternative coverage.

Run these checks as the inspection login. The first and third queries should return no rows. The middle query shows one net funding amount per purchase. The fictional press intentionally shows a negative remaining amount and a review flag.

```sql
WITH legs AS (
 SELECT id, origin place, -quantity delta FROM inspection."InventoryMovements" WHERE kind='Transfer'
 UNION ALL
 SELECT id, destination, quantity FROM inspection."InventoryMovements" WHERE kind='Transfer'
)
SELECT id FROM legs GROUP BY id
HAVING count(DISTINCT place)<>2 OR sum(delta)<>0;

SELECT p.id, original, eligible, allocated, remaining, review,
       count(a.id) AS allocation_events
FROM inspection."PurchaseReconciliation" p
JOIN inspection."PurchaseAllocations" a ON a."financeId"=p.id
GROUP BY p.id, original, eligible, allocated, remaining, review;

SELECT id FROM inspection."InventoryQuantities"
WHERE on_hand<reserved+restricted OR available<0;
```

A linked event must never be a second journal posting. Check for identity collisions, broken references and unbalanced entries. Verify that reversals and count approvals still have original events. Finally inspect available, reserved and restricted amounts per location.

```sql
SELECT a.id FROM inspection."AcquisitionReferences" a
LEFT JOIN inspection."Journal" j ON j.id=a."financeId"
WHERE j.id IS NULL OR EXISTS (SELECT FROM inspection."Journal" p WHERE p.id=a.id);
SELECT * FROM inspection."LedgerCheck" WHERE legs<>2 OR difference<>0;
SELECT r.id FROM inspection."ResourceHistory" r
LEFT JOIN inspection."ResourceHistory" s ON s.id=r."sourceId"
WHERE r.kind IN ('Reverse movement','Approve count','Unlink')
AND (s.id IS NULL OR s.sequence>=r.sequence);
SELECT code, location_label, on_hand, reserved, restricted, unreserved, expired
FROM inspection."LocationBalances"
WHERE on_hand<>0 ORDER BY code,location_label;
```

A database query can check linkage and uniqueness, but cannot establish whether two independently described purchases refer to the same external invoice. Compare supplier evidence before posting.
