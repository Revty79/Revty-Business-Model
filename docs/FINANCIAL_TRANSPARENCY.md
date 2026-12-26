# Who can see financial records

All active partners can inspect posted activity, categories, committed amounts, growth and protection, personal owner support, adjustments, sources, preliminary allocations and previously published simulation versions. Pending requests and concerns contribute to aggregate warnings. Access to restricted details is independent of access to the totals. Inactive and former accounts cannot sign in. Keep shared fields safe for everyone. Text filters cannot reliably recognize confidential material.

| Information | Access |
| --- | --- |
| Descriptions, purposes, revenue source aliases, category, amounts and factual correction history | Active team for shared records |
| Unposted claim | Claimant and management after submission |
| Unsubmitted draft | Author |
| Customer and vendor references, private notes, invoices, project, shift and task references, private evidence | Author or related submitter and authorized management |
| Trip details | Traveler and management |
| Private account alias | Owner |
| Confidential concern | Reporter and independent management reviewers |
| Approved shared evidence | Active team while current |

## Supporting documents

Use the file selector on the form or **Attach private evidence** on an existing record. One attachment per event. Add another event for further or replacement documents. Never provide a path, login, identity document, sensitive address or unredacted bank information. A private reference can identify a separately controlled document. No remote document is fetched.

The server validates bounded base64 and JPEG, PNG or simple PDF content. Images are decoded, flattened and re-encoded without metadata. Keep authoritative originals separately if exact bytes matter. Private PDFs are parsed with a time and heap limit, rejecting encrypted files and a range of interactive or embedded features. Some legitimate PDFs will fail. Use a safe image or reference. Files use random IDs and private database storage. Download requires a fresh permission check. The server returns an attachment with a fixed safe name and disables sniffing. There is no inline rendering, malware scanner or certification that files are safe.

Only the owner can **Publish redacted copy**. Prepare a flattened image separately and check the visible pixels. Confirm sharing. A replacement supersedes the prior shared download. **Restrict shared copy** removes team access without deleting history. Previously downloaded copies cannot be recalled. A restricted evidence label explains the gap to others. Replacing a private original does not withdraw a separate approved shared image.

## Recovery and limits

Use a consistent private PostgreSQL backup including FinanceEvent, FinanceFile, source records, membership, configuration, audit and migration history. Back up externally referenced documents under equivalent controls. Encrypt, restrict custody and keep separate copies. Restore into a new isolated instance, verify file counts and bytes against a private manifest, check source links and access denial, then run [reconciliation queries](PGADMIN.md#inspect-pass-7-operational-finances) before relying on recovery. No automatic backup, destructive purge or external delivery is included. Retain financial history for at least seven years. Database operators remain privileged.

## Physical references

Physical records expose the applicable posted amount, account classification and net allocation coverage to the team. Evidence access is still checked in Financials. Sensitive serials, restricted location details and private register notes are omitted from partner responses and inspection views. See [funding review](INVENTORY_FINANCIAL_INTEGRATION.md).
