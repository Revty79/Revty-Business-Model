# Inventory and Financials

## Record the purchase once

Start with **Financials → Transaction history**. Find the original posted transaction. If there is none, record a pre-existing, contributed, borrowed, leased, personal or awaiting-reconciliation resource without making up a posting. The register shows that no funding has been allocated.

When a real authorized record is needed, open the Financials section at the bottom of Inventory. **Plan** uses Pass 7 commitments. **Expense** and **Asset purchase** open the normal authorized posting forms. Confirm the existing funding and classification rules. The action carries a request identifier through a reload. Before starting another action after an interruption, inspect transaction history. A deliberately new request is separate. Revty never orders from or pays a supplier.

From the physical item choose **Allocate** as owner. Select the existing posting, amount, relationship and applicable service or receipt. Reference one purchase from many resources or allocate several transactions to a single item. Choose an existing receipt to document a partial delivery. The posting's debit account remains unchanged. A receipt reference alone does not allocate cost. The available amount is the net eligible posted amount less signed allocations. A reversed posting has zero capacity. The server checks the amount under the same transaction lock used by Financials.

| Example | Financial result | Physical result |
| --- | --- | --- |
| $5,000 receipt, $100 costs, $1,200 asset, no opening cash | $4,900 profit, $3,700 cash, $1,200 Equipment | Registration and linking leave those figures unchanged |
| Three $1,000 allocations against $3,000 | One $3,000 posting, no capacity left | Three distinct assets |
| $200 returned on $1,200 | $1,000 eligible, $200 excess if fully allocated | Asset remains until an actual physical action |
| Full reversal | Zero eligible | Retain the item and original link for review |

## Corrections

Use **Financials** for an eligible supplier credit or reversal. The original posting and any physical returns remain independent. The owner can record an asset purchase refund without classifying the purchase as an operating expense. A linked correction opens **Issues and Discrepancies → Review funding** and notifies management. For excess funding, **Unlink** the old allocation, then allocate the corrected net amount or the separately posted replacement. Document the outcome with **Reconcile funding** after the excess is cleared. Reversing a credit also triggers review. No disposal, write-off, revenue or gain is inferred.

## Informational funding gap

The existing operating shortage compares cash to committed operating amounts and unpaid reimbursements. The distribution comparison starts with that same free balance. It excludes reserves, provisionally sets aside outstanding owner and external debt principal once, and floors spendable cash at zero. It does not subtract incoming stock, planned requests or the same obligations again.

The owner may explicitly mark an operating-to-growth transfer as funding preliminary growth. Only unreversed marked transfers within the selected range count, capped at the preview's growth share. Unmarked reserve movements provide no evidence of distribution funding. No worker or owner payment execution exists. The indicator is positive combined preliminary allocations less marked funding and spendable cash, floored at zero. For $4,900 against $3,700 the gap is $1,200. An already marked $500 growth transfer reduces both the outstanding need and operating cash by $500.

Passes 8 and 9 still need owner decisions on period boundaries, maturity of obligations, attribution across ranges and distribution authorization. The comparison gives no payment authority. The monthly and annual formulas, simulations and accepted time weights are unchanged.
