# Materials, supplies and products

## Start and reconcile

Under **Management Settings** create locations, categories and optional custom units. Choose **Materials and Supplies** or **Products**, add a permanent number, base unit and decimal precision from zero to six. Use a separate number per tracked batch or expiry. Store SKU, barcode and batch as labels. Set optional reorder threshold and target. The category can change without losing prior references. Use **Opening inventory** once at each location or enter a real receipt.

Quantities are base-unit millionths. The server rejects precision loss, unsupported units and negative inputs. Use **Convert unit** to state the exact base quantity per alternate unit for this item. For a case of twelve, enter 12. Approval of compatibility is a manual operational decision. Define a new item for a materially different package size.

| Operation | Effect |
| --- | --- |
| Transfer | One event has both locations. Moving 30 from balances of 100 and 50 leaves 70 and 80. |
| Restrict stock or Release stock | Hold damaged or disputed units or release an existing restriction. Neither action changes physical stock. |
| Consumption, task use, fulfillment, supplier return, waste, damage, spoilage or missing | Remove actual stock with a purpose. For expired goods management can document removals. |
| Purchase receipt, delivery, customer return or extra stock | Add actual stock. Use the order's delivery action once for an ordered receipt. |
| Reverse movement | Append the opposite physical movement after checking current availability. The original stays readable. No automatic financial correction. |

On hand minus active reservations and restrictions gives unreserved stock. Expired lots cannot be issued. Incoming deliveries remain separate. Overview lists low balances, pending receipts, open shortages, repair and funding exceptions. **Work Requirements** compares each need with stock and incoming quantities. Requirements describe demand, while approvals commit capacity. Avoid summing alternatives or overlapping templates as if every listed option were ordered. Reconcile stock before retiring a location. Move all items and update active references first.

## Request supplies

Choose **Purchase Requests → Purchase request** or start from an item. Enter the need, quantity, unit, location, cost estimate and relevant date, vendor, task, shift or approved proposal. Drafts are private. Submit, then inspect the request history. Management can request clarification, defer, decline or approve. Clarification is supplied through a resubmission explanation. Decision records preserve the original request. Cancel and replace if the item or quantity changes.

Use **Order** after ordering outside Revty. An approved Pass 7 commitment may be selected. Receive partial deliveries against their original request. Register a newly supplied asset before confirming its individual receipt. Generic requests without an item association remain in the request list until matched. No automatic orders, payments or receipts.

## Physical counts

1. Management chooses **Stock Counts → Begin count**, location and optional category. Each asset and stock line retains its initial balance. Save individual readings and resume later. For one asset use 1 for present and 0 for absent.
2. A reading captures the live recorded balance, participant, time, movement cutoff and variance. For example, 94 against 100 gives −6. The original count snapshot remains visible. Refresh and recount if the form or submitted reading is stale.
3. The counter submits. A different manager or owner can request a recount or approve. Approval posts only the verified variance, once. Resolve conflicting restrictions and reservations first. An asset mismatch requires investigation instead of silently ending custody. Any monetary consequence requires the separate authorized [financial workflow](INVENTORY_FINANCIAL_INTEGRATION.md).

See [pgAdmin checks](PGADMIN.md) for independent reconciliation.
