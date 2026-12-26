BEGIN;
-- Initial definitions are roots. Revisions and operations append to the same
-- ordered stream. Amounts in this stream only reference existing funding.
CREATE TABLE "ResourceEvent" (
 id uuid PRIMARY KEY, sequence serial NOT NULL UNIQUE,
 "businessId" uuid NOT NULL REFERENCES "Business"(id) ON UPDATE CASCADE ON DELETE RESTRICT,
 "actorId" uuid NOT NULL REFERENCES "User"(id) ON UPDATE CASCADE ON DELETE RESTRICT,
 "resourceId" uuid REFERENCES "ResourceEvent"(id) ON UPDATE CASCADE ON DELETE RESTRICT,
 "sourceId" uuid REFERENCES "ResourceEvent"(id) ON UPDATE CASCADE ON DELETE RESTRICT,
 "financeId" uuid REFERENCES "FinanceEvent"(id) ON UPDATE CASCADE ON DELETE RESTRICT,
 kind text NOT NULL CHECK(length(kind)>0), at timestamptz(3) NOT NULL,
 purpose text NOT NULL CHECK(length(trim(purpose))>0),
 units bigint NOT NULL DEFAULT 0, cents bigint NOT NULL DEFAULT 0,
 origin uuid, destination uuid, data jsonb NOT NULL CHECK(jsonb_typeof(data)='object'),
 CHECK("resourceId" IS DISTINCT FROM id AND "sourceId" IS DISTINCT FROM id),
 CHECK(origin IS NULL OR destination IS NULL OR origin<>destination),
 CHECK((origin IS NULL AND destination IS NULL) OR units>0),
 CHECK(kind<>'Transfer' OR (origin IS NOT NULL AND destination IS NOT NULL)),
 CHECK(kind NOT IN ('Equipment','Material','Product') OR ("resourceId" IS NULL AND data ?& ARRAY['code','name','place'])),
 CHECK(cents=0 OR ("financeId" IS NOT NULL AND ((kind='Allocate' AND cents>0) OR (kind='Unlink' AND cents<0))))
);
CREATE INDEX "ResourceEvent_businessId_sequence_idx" ON "ResourceEvent"("businessId",sequence);
CREATE INDEX "ResourceEvent_resourceId_idx" ON "ResourceEvent"("resourceId");
CREATE INDEX "ResourceEvent_sourceId_idx" ON "ResourceEvent"("sourceId");
CREATE INDEX "ResourceEvent_financeId_idx" ON "ResourceEvent"("financeId");
CREATE UNIQUE INDEX unique_resource_number ON "ResourceEvent"("businessId", lower(data->>'code')) WHERE kind IN ('Equipment','Material','Product');
CREATE UNIQUE INDEX unique_resource_undo ON "ResourceEvent"("sourceId") WHERE kind='Reverse movement';
CREATE UNIQUE INDEX unique_count_adjustment ON "ResourceEvent"("sourceId") WHERE kind='Approve count';
CREATE TRIGGER resource_history BEFORE UPDATE OR DELETE OR TRUNCATE ON "ResourceEvent"
 FOR EACH STATEMENT EXECUTE FUNCTION protect_simulation_revision();
COMMIT;
