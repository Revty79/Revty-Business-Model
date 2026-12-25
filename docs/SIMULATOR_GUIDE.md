# Try a month in the Revty simulator

## Choose a workspace

Use [Financial models](FINANCIAL_MODEL_CONFIGURATION.md) to compare three splits of the same month or try a future proposal. Use [Annual](ANNUAL_FINANCIAL_ENGINE.md) for repeatable periods, opening balances, [protection](RESERVE_RETENTION_SIMULATOR.md), partner statements and yearly comparisons. Open **Monthly → Saved** to revisit original months and choose **Duplicate into revised model** to try configurable rules. An original stays on 1.0.0 when edited in its existing history. Saving a new revision preserves the earlier one.

Sign in as the owner. Select **Simulator** on Home or in the sidebar. On a phone you can also tap **More → Simulator**. Every figure here is hypothetical and in US dollars. You can experiment without changing anyone’s account or moving money.

## Try this first

1. Choose **Load example → Standard profitable month**. Nothing is saved automatically.
2. Look at the large summary. Sales of $50,000 less $20,000 of expenses leave $30,000 of profit. Across 500 hours the average labor earnings are $42 an hour.
3. Tap **Results**. Of the profit, $3,000 goes to ownership, $6,000 goes to reserve and $21,000 is shared for work. The owner worked 160 hours and receives $6,720 for that work. The owner’s total is $9,720.
4. Open **How this was calculated** at the bottom. Follow the figures from the starting amounts through the last cent.
5. Return to **Inputs**. Change sales to `15000` and leave costs alone. The business is now $5,000 short. No one receives compensation or owes money for the loss. The reserve stays intact.
6. Give this experiment a name and select **Save** if you want to keep it. The built-in example stays available.

## Build your own month

- Select **New**. Type a simulation name and choose the month and year. Expand **Business details & balances** for a description, notes, the opening reserve and optional opening operating cash. Cash is recorded for context only. Keep private information and passwords out of these fields.
- Use **Add revenue** for each source of income. Enter a short description and the dollar amount. Type `1250.50` for $1,250.50. Leave out dollar signs, commas and minus signs. Use zero when there is no income.
- Use **Add expense** for each operating cost. Choose a category or **Other**, describe it and enter an amount. The percentage beside it is its share of all expenses. Leave profit distributions out of expenses. Use the trash button to remove a line from this draft.
- Under **Working partners**, use **Add partner**. Give each person a fictional name and a role. Include anyone who worked zero hours if you want to see that result. No accounts or invitations are created.
- Enter whole hours and any extra minutes. For one and a half hours enter **1** hour and **30** minutes. For the same time across the group, expand **Set equal time for everyone**, enter the time per person and choose **Apply to all**.
- Use the copy button to duplicate a person and the trash button to remove one. The owner must stay. To change owners, choose **Owner** for someone else. The two people swap roles. Copying an owner creates an ordinary partner.
- The results change as you type. If a value is incomplete or invalid, correct it to resume calculations. On longer pages a compact summary stays at the top while you edit. **Results** shows the full breakdown.

## Hours beyond a calendar month

Try entering 673 hours in February 2023. You will see a warning beside that person and a count above the results because February has 672 hours that year. Change to February 2024 and it clears because leap day raises the limit to 696. A single extra minute above the limit triggers a warning. Hours across different people can overlap. You can still calculate, save and reopen the scenario.

## Understand the results

**Profitable** means sales exceed operating expenses. **Break-even** means sales just cover costs. **Operating loss** means costs exceed sales. The shortfall shows how much more income is needed to cover them. The margin shows what percentage of revenue is left. An expense percentage above 100% of revenue means costs exceed revenue.

Only positive profit is shared. The original control allocates 10% to ownership, 20% to growth and emergencies and 70% to labor. New months default to these shares. Expand **Monthly allocation** to select a saved model or enter new percentages. The workers receive the remainder and always have at least half. Managers and owners receive the same weight for their time as partners. Ownership is listed separately. The hourly figure includes labor only. It is possible to work a full month and receive zero.

**N/A** means a figure cannot be calculated, for example an hourly rate without hours. In a profitable month with no time, the owner and reserve keep their shares. The worker pool remains separate as **undistributed funds**. It does not roll over. This is a provisional rule for owner review.

**Target earnings** is optional. Try entering `42` in the standard profitable month. The simulator shows the sales needed for that average at the current costs and hours. Changing this field leaves compensation unchanged. More hours or higher expenses can change what it takes to reach that rate. There is no guaranteed pay.

## Keep and compare experiments

| To do this | Use these controls |
| --- | --- |
| Save or rename | Edit **Simulation name** in **Inputs** and choose **Save**. Each save on an existing scenario adds a revision. |
| Open | Select **Saved** and find the name. Choose **Open**. |
| Read an earlier save | Choose its **Revision** number. Earlier revisions are read-only. Choose the highest number to return to the latest save. |
| Keep a variation | Open a saved scenario, make changes and choose **Save as new**. Give the copy its own name. The original stays unchanged. |
| Make a quick copy | Under **Saved**, choose **Duplicate**. A separate copy opens. Rename it as needed. |
| Put one away | Under **Saved**, choose **Archive** and confirm. Choose **Show archived → Restore** to bring it back. |
| Compare | Select **Compare**, then choose two names under **Scenario A** and **Scenario B**. The comparison uses their latest saved revisions. Save any edits you want included first. |

Try **Participation A** and **Participation B** in **Compare**. Both have the same profit. When everyone’s hours double, the same pool now covers 1,000 hours. Each person receives the same dollar amount for twice the time. Average earnings per hour drop from $42 to $21.

Other examples cover break-even, a loss, one working partner, exceptional profit and zero time. Load any example to start a separate draft. **Save before leaving** because unsaved edits are kept in the current screen only. If another tab saved first, use **Save as new** to keep your draft or reopen the latest revision. See [Windows startup](../README.md) and [pgAdmin inspection](PGADMIN.md#find-a-simulator-month).
