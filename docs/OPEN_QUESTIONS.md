# Open questions

These questions record missing decisions. None has an implied default.

## Before implementing the corresponding simulation cases

1. What happens to a positive worker pool if total accepted hours are zero? Does this affect the timing of the other two allocations?
2. How should exact fractional shares be rounded into minor units and any residual units reconciled? How are ties handled within and across the three allocations?
3. What time precision is accepted and how is time assigned when work crosses a business-local month boundary or daylight saving time change?
4. Which recognition date applies to late revenue, refunds, reimbursements, taxes, unpaid invoices, disputed expenses and chargebacks? How do prior losses affect subsequent months, if at all?
5. Which evidence qualifies hours as accepted, who reviews the owner’s time, and how are disputes or late approvals handled?

## Before historical bookkeeping or controlled use

- How are retroactive corrections represented against locked periods? What approvals and effective dates apply?
- Who can authorize reserve uses and how are growth and emergency use distinguished?
- How do currency or time zone changes take effect without reinterpreting existing periods?
- Which financial details require redaction or aggregation? How does a departed partner verify the applicable month while inactive?
- Which outcomes, comparison baselines, measurement intervals, privacy protections and research consent processes will be used?
- What recovery process verifies a locked-out owner? What invitation delivery and revocation rules should apply if an inviter loses authority?
- What recovery objectives, backup custody, retention start dates and longer retention requirements apply? Obtain a separate employment, tax and payroll review before any real-world use.
