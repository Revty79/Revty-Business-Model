BEGIN;
-- A posting has one amount shared by both legs. Workflow events have neither leg.
CREATE TABLE "FinanceEvent" (
 id uuid PRIMARY KEY, request uuid NOT NULL UNIQUE, sequence serial UNIQUE NOT NULL,
 "businessId" uuid NOT NULL REFERENCES "Business"(id) ON DELETE RESTRICT ON UPDATE CASCADE,
 "actorId" uuid NOT NULL REFERENCES "User"(id) ON DELETE RESTRICT ON UPDATE CASCADE,
 "sourceId" uuid REFERENCES "FinanceEvent"(id) ON DELETE RESTRICT ON UPDATE CASCADE,
 "proposalId" uuid REFERENCES "Idea"(id) ON DELETE RESTRICT ON UPDATE CASCADE,
 day text NOT NULL CHECK(day ~ '^[1-9][0-9]{3}-[0-9]{2}-[0-9]{2}$' AND day::date IS NOT NULL),
 at timestamptz(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
 kind text NOT NULL CHECK(length(trim(kind))>0),
 description text NOT NULL CHECK(length(trim(description))>0),
 category text NOT NULL CHECK(length(trim(category))>0),
 cents bigint NOT NULL CHECK(cents>=0), debit text, credit text, detail jsonb NOT NULL CHECK(jsonb_typeof(detail)='object'),
 CHECK("sourceId" IS DISTINCT FROM id),
 CHECK((debit IS NULL AND credit IS NULL) OR
  (debit IS NOT NULL AND credit IS NOT NULL AND debit<>credit AND length(trim(debit))>0 AND length(trim(credit))>0 AND cents>0)),
 CHECK((debit IS NOT NULL) = (kind IN ('Opening','Receipt','Expense','Asset purchase','Receive','Pay','Settle','Post claim','Reimburse',
 'Startup capital','Investment','Owner loan','Borrow','Repay','Convert','Owner expense','Owner growth',
 'Transfer','Protect','Release','Growth','Emergency','Customer refund','Supplier refund','Reverse','Increase cash','Decrease cash')))
);
CREATE INDEX "FinanceEvent_businessId_day_idx" ON "FinanceEvent"("businessId",day);
CREATE INDEX "FinanceEvent_sourceId_idx" ON "FinanceEvent"("sourceId");
CREATE UNIQUE INDEX one_reversal ON "FinanceEvent"("sourceId") WHERE kind='Reverse';
CREATE UNIQUE INDEX one_claim_post ON "FinanceEvent"("sourceId") WHERE kind='Post claim';
CREATE UNIQUE INDEX one_occurrence ON "FinanceEvent"("sourceId",(detail->>'occurrence')) WHERE kind IN ('Pay','Receive','Skip') AND detail ? 'occurrence';
CREATE TABLE "FinanceFile" (
 id uuid PRIMARY KEY, "eventId" uuid UNIQUE NOT NULL REFERENCES "FinanceEvent"(id) ON DELETE RESTRICT ON UPDATE CASCADE,
 format text NOT NULL CHECK(format IN ('jpeg','png','pdf')),
 content bytea NOT NULL CHECK(octet_length(content) BETWEEN 1 AND 10485760)
);
CREATE TRIGGER finance_history BEFORE UPDATE OR DELETE OR TRUNCATE ON "FinanceEvent" FOR EACH STATEMENT EXECUTE FUNCTION protect_simulation_revision();
CREATE TRIGGER evidence_history BEFORE UPDATE OR DELETE OR TRUNCATE ON "FinanceFile" FOR EACH STATEMENT EXECUTE FUNCTION protect_simulation_revision();
COMMIT;
