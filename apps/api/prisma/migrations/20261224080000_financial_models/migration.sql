BEGIN;
CREATE TABLE "Experiment" (
 id uuid PRIMARY KEY, "businessId" uuid NOT NULL REFERENCES "Business"(id) ON UPDATE CASCADE ON DELETE RESTRICT,
 kind text NOT NULL CHECK(kind IN ('Model','Annual')), revision integer NOT NULL DEFAULT 1 CHECK(revision>0),
 archived boolean NOT NULL DEFAULT false, fixture boolean NOT NULL DEFAULT false
);
CREATE INDEX "Experiment_businessId_kind_idx" ON "Experiment"("businessId",kind);
CREATE TABLE "Edition" (
 id uuid PRIMARY KEY, "experimentId" uuid NOT NULL REFERENCES "Experiment"(id) ON UPDATE CASCADE ON DELETE RESTRICT,
 number integer NOT NULL CHECK(number>0), "authorId" uuid NOT NULL REFERENCES "User"(id) ON UPDATE CASCADE ON DELETE RESTRICT,
 "createdAt" timestamptz(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, version text NOT NULL, published boolean NOT NULL DEFAULT false,
 effective text CHECK(effective ~ '^[1-9][0-9]{3}-(0[1-9]|1[0-2])$'),
 "sourceId" uuid REFERENCES "Edition"(id) ON UPDATE CASCADE ON DELETE RESTRICT,
 input jsonb NOT NULL, result jsonb NOT NULL,
 CHECK(jsonb_typeof(input)='object' AND jsonb_typeof(result)='object' AND result ? 'version' AND result->>'version'=version)
);
CREATE UNIQUE INDEX "Edition_experimentId_number_key" ON "Edition"("experimentId",number);
CREATE INDEX "Edition_published_createdAt_idx" ON "Edition"(published,"createdAt");
CREATE TRIGGER lock_edition BEFORE UPDATE OR DELETE OR TRUNCATE ON "Edition" FOR EACH STATEMENT EXECUTE FUNCTION protect_simulation_revision();
CREATE TRIGGER lock_experiment BEFORE DELETE OR TRUNCATE ON "Experiment" FOR EACH STATEMENT EXECUTE FUNCTION protect_simulation_revision();
CREATE TRIGGER lock_identity BEFORE UPDATE OF id,kind,"businessId",fixture ON "Experiment" FOR EACH STATEMENT EXECUTE FUNCTION protect_simulation_revision();

-- Snapshots may have inline assumptions or point to an immutable matching
-- model edition. No caller supplies the complementary worker allocation.
CREATE FUNCTION validate_financial_rate(r jsonb,b uuid) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
 IF r IS NULL OR jsonb_typeof(r)<>'object' OR NOT (r ?& ARRAY['owner','growth'])
 OR r-'owner'-'growth'-'model'<>'{}'::jsonb OR jsonb_typeof(r->'owner')<>'number' OR jsonb_typeof(r->'growth')<>'number'
 OR (r->>'owner') !~ '^[0-9]{1,4}$' OR (r->>'growth') !~ '^[0-9]{1,4}$'
 OR (r->>'owner')::integer+(r->>'growth')::integer>5000 THEN
 RAISE EXCEPTION 'Invalid financial allocation';
 END IF;
 IF r ? 'model' AND NOT EXISTS (SELECT 1 FROM "Edition" e JOIN "Experiment" h ON h.id=e."experimentId"
 WHERE h.kind='Model' AND h."businessId"=b AND e.id=(r->>'model')::uuid AND e.input->'rate'=r-'model') THEN
 RAISE EXCEPTION 'Invalid model reference';
 END IF;
END $$;
CREATE FUNCTION check_financial_edition() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE h "Experiment"; m jsonb;
BEGIN
 SELECT * INTO STRICT h FROM "Experiment" WHERE id=NEW."experimentId";
 IF NEW.number<>h.revision OR NEW.input ? 'workers' OR NEW.input ? 'worker' THEN RAISE EXCEPTION 'Invalid financial revision'; END IF;
 IF h.kind='Model' THEN
  PERFORM validate_financial_rate(NEW.input->'rate',h."businessId");
  PERFORM validate_financial_rate(NEW.input->'existing',h."businessId");
  IF NEW.version<>'monthly-2.0.0' OR NEW.published IS DISTINCT FROM (NEW.input->>'published')::boolean
    OR NEW.effective IS DISTINCT FROM NULLIF(NEW.input->>'effective','') OR NEW.input->'rate' ? 'model'
    OR NEW.effective <= to_char(now() AT TIME ZONE (SELECT timezone FROM "BusinessSettings" WHERE "businessId"=h."businessId"),'YYYY-MM')
    THEN RAISE EXCEPTION 'Invalid simulation policy'; END IF;
 ELSE
  IF NEW.version<>'annual-1.0.0' OR NEW.published OR NEW.effective IS NOT NULL OR jsonb_array_length(NEW.input->'months') IS DISTINCT FROM 12
   THEN RAISE EXCEPTION 'Expected twelve private simulation months'; END IF;
  FOR m IN SELECT * FROM jsonb_array_elements(NEW.input->'months') LOOP
   PERFORM validate_financial_rate(m->'rate',h."businessId");
  END LOOP;
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER validate_edition BEFORE INSERT ON "Edition" FOR EACH ROW EXECUTE FUNCTION check_financial_edition();

-- Historical 1.0.0 snapshots are never rewritten or recalculated.
CREATE FUNCTION check_simulation_rate() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF NEW."engineVersion"='monthly-2.0.0' THEN
  PERFORM validate_financial_rate(NEW.input->'allocation',(SELECT "businessId" FROM "Simulation" WHERE id=NEW."simulationId"));
  IF NEW.input->'allocation' IS DISTINCT FROM NEW.results->'allocation' OR NEW.input ? 'workers' THEN RAISE EXCEPTION 'Mismatched allocation'; END IF;
 ELSIF NEW."engineVersion"<>'1.0.0' OR NEW.input ? 'allocation' THEN RAISE EXCEPTION 'Unsupported monthly model'; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER validate_month BEFORE INSERT ON "SimulationRevision" FOR EACH ROW EXECUTE FUNCTION check_simulation_rate();
COMMIT;
