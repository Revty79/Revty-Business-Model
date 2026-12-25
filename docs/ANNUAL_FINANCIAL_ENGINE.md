# Annual financial simulation · annual-1.0.0

A simulation is a hypothetical USD calendar year. January through December is provisional. All twelve periods are explicit, including months with zero activity. The engine reads no clock, membership, qualifications or actual timekeeping data. The owner supplies fictional participants and accepted whole minutes. For a future authorized integration, reuse the [monthly accepted-minute totals](PARTICIPATION_CALCULATIONS.md) after monthly aggregation and rounding. Sum those integers once across the year. Operational precision and correction policy remain open.

## Walk through the adopted year

Open **Simulator → Annual** and select the **Adopted example**. The example puts $75,000 of revenue and $25,000 of costs into each month. The $50,000 monthly profit provides $5,000 for ownership, $10,000 for reserves and $35,000 for workers. The five participants work 100 hours, 166 hours 40 minutes, 150 hours, 133 hours 20 minutes and 116 hours 40 minutes per month.

1. Open June. Check the $30,000 growth purchase. Its funds come from reserves. Recording the same purchase in expenses would charge it twice.
2. Open **Protection**. The $120,000 contributed over the year leaves $90,000 after the purchase. The $30,000 target leaves $60,000 for surplus.
3. Open **Summary**. Inspect the source and destination of each amount. Expand each partner's name for the monthly breakdown. Ownership remains $60,000. The owner's 1,200 of 8,000 hours earn a $9,000 surplus share. [All five expected amounts](ANNUAL_SURPLUS_DISTRIBUTION.md) are enforced in [regression tests](../tests/annual.test.ts).
4. Save a year. Choose **Duplicate year** and change one input, for example the protection target. In **Compare years**, choose the baseline, the draft and another saved revision. Use **Copy inputs** to vary a different assumption. A change summary compares each column to the first. Review the exact inputs of a saved revision using **Saved years**.

## Build a year

**New year** starts with one owner. Set the name and year, then expand **Opening balances and assumptions**. Keep protected resources separate from available opening growth funds. Operating cash is informational. Use notes to document the source of any assumptions.

Use **Periods** to edit a month. Monthly buttons show signed results. Names and roles apply across this fictional year. Add people once. Record zero before joining and after departing. A participant with time cannot be removed. **Copy previous month** replaces the whole period including one-time activity after confirmation. For repeated conditions use the through-month selector and repeat revenue, expenses and time, or repeat only the configuration. Both leave other months' reserve activity intact.

**Import saved monthly inputs** copies an exact revision's revenue and expense totals, rate pair and minutes. The original stays in the monthly library. This is a fresh monthly-2.0.0 calculation. The confirmation identifies the annual owner who will receive the source owner's time. Other participants match by stable ID. Conflicts require identity review. People missing from the import get zero in that month. New people start at zero elsewhere. Opening balances, reserve plans, monthly line descriptions, targets and notes do not transfer. A monthly total must fit a single annual input field.

The editor retains drafts between periods and sections. Save before leaving the workspace. Edit a current name and save to rename. Each save preserves earlier inputs and outputs. **Save as new year** starts a separate history. Use the saved list to archive or restore. Examples and old revisions are read-only until copied.

## Earning time

Monthly labor follows each person's share of that month's minutes. Count all annual accepted minutes, including training, teaching, loss months, time before departure and time after a late start. Divide a person's annual minutes by all people's annual minutes to obtain their annual share. Never average monthly shares. This inclusive treatment of former participants is provisional.

Distribute eligible surplus by these shares with no further ownership deduction. Monthly labor plus paid surplus gives total labor. Add ownership separately to get combined income. Hourly rates divide labor cents by accepted minutes and multiply by 60. They exclude ownership and are undefined without time. An empty monthly pool and an undistributed pool are different outcomes. See [retention methods](RESERVE_RETENTION_SIMULATOR.md) and [financial identities](FINANCIAL_RECONCILIATION_RULES.md).
