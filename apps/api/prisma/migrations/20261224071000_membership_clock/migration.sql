BEGIN;
-- A null prior status is the absence of a membership. Pre-migration memberships
-- predate every possible live ballot. Do not reinterpret legacy joinedAt values.
ALTER TABLE "EligibilityChange" ALTER COLUMN "before" DROP NOT NULL;
CREATE FUNCTION remember_arrival() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 INSERT INTO "EligibilityChange" ("userId","before",at) VALUES (NEW."userId",NULL,clock_timestamp());
 RETURN NEW;
END $$;
CREATE TRIGGER membership_arrival AFTER INSERT ON "Membership"
 FOR EACH ROW EXECUTE FUNCTION remember_arrival();
COMMIT;
