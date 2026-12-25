import { baseAccounts, costs, sales } from '../packages/shared/ledger.js'
const views = {
  FinancialAccounts: `SELECT * FROM (VALUES ${Object.entries(baseAccounts)
    .map(([k, v]) => "('" + k + "','" + v + "')")
    .join(',')}) a(account,purpose)
 UNION ALL SELECT detail->>'name',detail->>'pool' FROM "FinanceEvent" WHERE kind='Account'`,
  FinancialCategories: `SELECT * FROM (VALUES ${[...sales, ...costs].map((k) => "('" + k + "','" + (sales.includes(k) ? 'Revenue' : 'Expense') + "')").join(',')}) a(category,kind)
 UNION ALL SELECT detail->>'name',detail->>'group' FROM "FinanceEvent" WHERE kind='Category'`,
  Journal: `SELECT e.sequence,e.id,e."businessId",e.day,e.at,e.kind,e.category,e."actorId",e."sourceId",e."proposalId",e.debit,e.credit,e.cents,
 EXISTS(SELECT 1 FROM "FinanceEvent" x WHERE x."sourceId"=e.id AND x.kind='Reverse') reversed
 FROM "FinanceEvent" e WHERE e.debit IS NOT NULL`,
  JournalLines: `SELECT id,day,debit account,cents signed_cents FROM inspection."Journal"
 UNION ALL SELECT id,day,credit,-cents FROM inspection."Journal"`,
  LedgerBalances: `SELECT a.account,a.purpose,coalesce(sum(l.signed_cents),0) balance FROM inspection."FinancialAccounts" a LEFT JOIN inspection."JournalLines" l USING(account) GROUP BY 1,2`,
  CashBalances: `SELECT * FROM inspection."LedgerBalances" WHERE purpose IN ('Operating cash','Growth reserve','Protected reserve')`,
  OperatingRevenue: `SELECT * FROM inspection."Journal" WHERE 'Revenue' IN (debit,credit)`,
  OperatingExpenses: `SELECT * FROM inspection."Journal" WHERE 'Expenses' IN (debit,credit)`,
  ReserveActivity: `SELECT * FROM inspection."Journal" WHERE EXISTS (SELECT 1 FROM inspection."FinancialAccounts" a WHERE a.purpose='Growth reserve' AND a.account IN (debit,credit))`,
  Protection: `SELECT j.*, (e.detail->>'prior')::numeric prior_balance,(e.detail->>'revised')::numeric revised_balance FROM inspection."Journal" j JOIN "FinanceEvent" e USING(id) WHERE 'Protected' IN (j.debit,j.credit)`,
  OwnerSupport: `SELECT * FROM inspection."Journal" WHERE 'Capital' IN (debit,credit) OR 'Owner debt' IN (debit,credit) OR id IN (
 SELECT p.id FROM "FinanceEvent" p JOIN "FinanceEvent" claim ON claim.id=p."sourceId" JOIN "Membership" m ON m."userId"=(claim.detail->>'beneficiary')::uuid WHERE m.role='OWNER' AND p.kind='Reimburse')`,
  Commitments: `SELECT e.id,e.day,e.detail->>'due' due,e.detail->>'account' account,e.cents expected,
 coalesce(sum(j.cents),0) settled,e.cents-coalesce(sum(j.cents),0) outstanding FROM "FinanceEvent" e
 LEFT JOIN inspection."Journal" j ON j."sourceId"=e.id AND j.kind='Settle' AND NOT j.reversed
 WHERE e.kind='Plan' AND EXISTS(SELECT 1 FROM "FinanceEvent" a WHERE a.kind='Authorize' AND a."sourceId"=e.id)
 AND NOT EXISTS(SELECT 1 FROM "FinanceEvent" a WHERE a.kind='Cancel' AND a."sourceId"=e.id) GROUP BY e.id`,
  Reimbursements: `SELECT p.id,p.day,p.cents recognized,coalesce(sum(j.cents),0) reimbursed,p.cents-coalesce(sum(j.cents),0) outstanding FROM inspection."Journal" p
 LEFT JOIN inspection."Journal" j ON j."sourceId"=p.id AND j.kind='Reimburse' AND NOT j.reversed WHERE p.credit='Reimbursements' AND NOT p.reversed GROUP BY 1,2,3`,
  Refunds: `SELECT * FROM inspection."Journal" WHERE kind IN ('Customer refund','Supplier refund')`,
  Reversals: `SELECT * FROM inspection."Journal" WHERE kind='Reverse'`,
  LedgerCheck: `SELECT id, count(*) legs,sum(signed_cents) difference FROM inspection."JournalLines" GROUP BY id`,
  PreviewReferences: `SELECT id,day,sequence,detail->>'engine' engine,(detail->>'rateOwner')::int owner_bp,(detail->>'rateGrowth')::int growth_bp FROM "FinanceEvent" WHERE kind='Preview'
 UNION ALL SELECT NULL::uuid,'0001-01-01',0,'monthly-2.0.0',1000,2000`,
}
export function ledgerInspection(viewers: string) {
  return Object.entries(views)
    .map(
      ([name, sql]) =>
        'CREATE OR REPLACE VIEW inspection."' +
        name +
        '" AS ' +
        sql +
        '; GRANT SELECT ON inspection."' +
        name +
        '" TO ' +
        viewers +
        ';',
    )
    .join('\n')
}
