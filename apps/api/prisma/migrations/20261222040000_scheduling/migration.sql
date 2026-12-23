BEGIN;
-- CreateTable
CREATE TABLE "Shift" (
    "id" UUID NOT NULL,
    "creatorId" UUID NOT NULL,
    "priorityId" UUID,
    "seriesId" UUID,
    "ordinal" INTEGER,
    "version" INTEGER NOT NULL DEFAULT 1,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "publishedAt" TIMESTAMPTZ(3),
    "state" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "details" JSONB NOT NULL,
    "start" TIMESTAMPTZ(3) NOT NULL,
    "end" TIMESTAMPTZ(3) NOT NULL,
    "opens" TIMESTAMPTZ(3),
    "deadline" TIMESTAMPTZ(3),
    "minimum" INTEGER NOT NULL,
    "capacity" INTEGER NOT NULL,

    CONSTRAINT "Shift_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ShiftSeries" (
    "id" UUID NOT NULL,
    "rule" JSONB NOT NULL,
    "anchor" JSONB NOT NULL,
    "zone" TEXT NOT NULL,
    "cursor" INTEGER NOT NULL,

    CONSTRAINT "ShiftSeries_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ShiftTemplate" (
    "id" UUID NOT NULL,
    "creatorId" UUID NOT NULL,
    "data" JSONB NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ShiftTemplate_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ShiftAssignment" (
    "id" UUID NOT NULL,
    "shiftId" UUID NOT NULL,
    "memberId" UUID NOT NULL,
    "slot" INTEGER NOT NULL,
    "start" TIMESTAMPTZ(3) NOT NULL,
    "end" TIMESTAMPTZ(3) NOT NULL,
    "claimedAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "state" TEXT NOT NULL DEFAULT 'Claimed',
    "closedAt" TIMESTAMPTZ(3),
    "noticeMs" BIGINT,
    "late" BOOLEAN NOT NULL DEFAULT false,
    "explanation" TEXT NOT NULL DEFAULT '',
    "remaining" INTEGER,
    "resolution" TEXT NOT NULL DEFAULT '',
    "decision" TEXT NOT NULL DEFAULT '',
    "version" INTEGER NOT NULL DEFAULT 1,

    CONSTRAINT "ShiftAssignment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ShiftExchange" (
    "id" UUID NOT NULL,
    "offeredId" UUID NOT NULL,
    "swapId" UUID,
    "receiverId" UUID,
    "state" TEXT NOT NULL DEFAULT 'Offered',
    "issue" TEXT NOT NULL DEFAULT '',
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "decidedAt" TIMESTAMPTZ(3),

    CONSTRAINT "ShiftExchange_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ShiftProposal" (
    "id" UUID NOT NULL,
    "memberId" UUID NOT NULL,
    "shiftId" UUID,
    "data" JSONB NOT NULL,
    "benefit" TEXT NOT NULL,
    "state" TEXT NOT NULL DEFAULT 'Pending',
    "response" TEXT NOT NULL DEFAULT '',
    "version" INTEGER NOT NULL DEFAULT 1,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ShiftProposal_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SchedulePolicy" (
    "businessId" UUID NOT NULL,
    "settings" JSONB NOT NULL,
    "version" INTEGER NOT NULL DEFAULT 1,

    CONSTRAINT "SchedulePolicy_pkey" PRIMARY KEY ("businessId")
);

-- CreateTable
CREATE TABLE "PartnerAvailability" (
    "memberId" UUID NOT NULL,
    "data" JSONB NOT NULL,

    CONSTRAINT "PartnerAvailability_pkey" PRIMARY KEY ("memberId")
);

-- CreateTable
CREATE TABLE "ShiftWork" (
    "sessionId" UUID NOT NULL,
    "assignmentId" UUID,
    "variance" TEXT NOT NULL DEFAULT '',
    "marker" TIMESTAMPTZ(3),
    "continuedAt" TIMESTAMPTZ(3),
    "extension" TEXT NOT NULL DEFAULT '',
    "reportedEnd" TIMESTAMPTZ(3),

    CONSTRAINT "ShiftWork_pkey" PRIMARY KEY ("sessionId")
);

-- CreateTable
CREATE TABLE "ScheduleEvent" (
    "id" UUID NOT NULL,
    "actorId" UUID NOT NULL,
    "at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "action" TEXT NOT NULL,
    "targetId" UUID NOT NULL,
    "snapshot" JSONB NOT NULL,

    CONSTRAINT "ScheduleEvent_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Shift_state_start_idx" ON "Shift"("state", "start");

-- CreateIndex
CREATE UNIQUE INDEX "Shift_seriesId_ordinal_key" ON "Shift"("seriesId", "ordinal");

-- CreateIndex
CREATE INDEX "ShiftAssignment_memberId_start_idx" ON "ShiftAssignment"("memberId", "start");

-- CreateIndex
CREATE UNIQUE INDEX "ShiftProposal_shiftId_key" ON "ShiftProposal"("shiftId");

-- CreateIndex
CREATE INDEX "ShiftWork_assignmentId_idx" ON "ShiftWork"("assignmentId");

-- CreateIndex
CREATE INDEX "ScheduleEvent_targetId_at_idx" ON "ScheduleEvent"("targetId", "at");

-- AddForeignKey
ALTER TABLE "Shift" ADD CONSTRAINT "Shift_creatorId_fkey" FOREIGN KEY ("creatorId") REFERENCES "Membership"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Shift" ADD CONSTRAINT "Shift_priorityId_fkey" FOREIGN KEY ("priorityId") REFERENCES "Membership"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Shift" ADD CONSTRAINT "Shift_seriesId_fkey" FOREIGN KEY ("seriesId") REFERENCES "ShiftSeries"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ShiftTemplate" ADD CONSTRAINT "ShiftTemplate_creatorId_fkey" FOREIGN KEY ("creatorId") REFERENCES "Membership"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ShiftAssignment" ADD CONSTRAINT "ShiftAssignment_shiftId_fkey" FOREIGN KEY ("shiftId") REFERENCES "Shift"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ShiftAssignment" ADD CONSTRAINT "ShiftAssignment_memberId_fkey" FOREIGN KEY ("memberId") REFERENCES "Membership"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ShiftExchange" ADD CONSTRAINT "ShiftExchange_offeredId_fkey" FOREIGN KEY ("offeredId") REFERENCES "ShiftAssignment"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ShiftExchange" ADD CONSTRAINT "ShiftExchange_swapId_fkey" FOREIGN KEY ("swapId") REFERENCES "ShiftAssignment"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ShiftExchange" ADD CONSTRAINT "ShiftExchange_receiverId_fkey" FOREIGN KEY ("receiverId") REFERENCES "Membership"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ShiftProposal" ADD CONSTRAINT "ShiftProposal_memberId_fkey" FOREIGN KEY ("memberId") REFERENCES "Membership"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ShiftProposal" ADD CONSTRAINT "ShiftProposal_shiftId_fkey" FOREIGN KEY ("shiftId") REFERENCES "Shift"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SchedulePolicy" ADD CONSTRAINT "SchedulePolicy_businessId_fkey" FOREIGN KEY ("businessId") REFERENCES "Business"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PartnerAvailability" ADD CONSTRAINT "PartnerAvailability_memberId_fkey" FOREIGN KEY ("memberId") REFERENCES "Membership"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ShiftWork" ADD CONSTRAINT "ShiftWork_sessionId_fkey" FOREIGN KEY ("sessionId") REFERENCES "WorkSession"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ShiftWork" ADD CONSTRAINT "ShiftWork_assignmentId_fkey" FOREIGN KEY ("assignmentId") REFERENCES "ShiftAssignment"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ScheduleEvent" ADD CONSTRAINT "ScheduleEvent_actorId_fkey" FOREIGN KEY ("actorId") REFERENCES "Membership"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "Shift" ADD CONSTRAINT shift_window CHECK (
  "end" > start AND capacity BETWEEN 1 AND 500 AND minimum BETWEEN 0 AND capacity
  AND state IN ('Draft','Published','Cancelled')
  AND (opens IS NULL OR opens < "end") AND (deadline IS NULL OR deadline <= "end")
  AND (opens IS NULL OR deadline IS NULL OR opens < deadline)
  AND (("seriesId" IS NULL) = (ordinal IS NULL)));
ALTER TABLE "ShiftAssignment" ADD CONSTRAINT assignment_state CHECK (
  "end" > start AND slot > 0 AND state IN ('Claimed','Cancelled','Exchanged','Released')
  AND ((state='Claimed') = ("closedAt" IS NULL)));
CREATE UNIQUE INDEX occupied_slot ON "ShiftAssignment" ("shiftId", slot) WHERE state='Claimed';
ALTER TABLE "ShiftAssignment" ADD CONSTRAINT separate_assignments EXCLUDE USING gist
  ("memberId" WITH =, tstzrange(start,"end",'[)') WITH &&) WHERE (state='Claimed') DEFERRABLE INITIALLY DEFERRED;
CREATE UNIQUE INDEX active_offer ON "ShiftExchange" ("offeredId") WHERE state IN ('Offered','Review');

-- Check final state after a whole series edit or exchange, including capacity reductions.
CREATE FUNCTION check_shift_positions() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE target uuid;
BEGIN
  IF TG_TABLE_NAME='Shift' THEN target:=NEW.id; ELSE target:=NEW."shiftId"; END IF;
  PERFORM 1 FROM "Shift" WHERE id=target FOR UPDATE;
  IF EXISTS (SELECT 1 FROM "ShiftAssignment" a JOIN "Shift" s ON a."shiftId"=s.id
    WHERE s.id=target AND a.state='Claimed' AND
      (a.slot>s.capacity OR s.state<>'Published' OR a.start<>s.start OR a."end"<>s."end")) THEN
    RAISE EXCEPTION 'Invalid active position';
  END IF;
  RETURN NULL;
END $$;
CREATE CONSTRAINT TRIGGER check_shift AFTER UPDATE ON "Shift"
  DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION check_shift_positions();
CREATE CONSTRAINT TRIGGER check_position AFTER INSERT OR UPDATE ON "ShiftAssignment"
  DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION check_shift_positions();
CREATE TRIGGER preserve_schedule BEFORE DELETE OR TRUNCATE ON "Shift" FOR EACH STATEMENT EXECUTE FUNCTION protect_audit_history();
CREATE TRIGGER preserve_schedule BEFORE DELETE OR TRUNCATE ON "ShiftSeries" FOR EACH STATEMENT EXECUTE FUNCTION protect_audit_history();
CREATE TRIGGER preserve_schedule BEFORE UPDATE OR DELETE OR TRUNCATE ON "ShiftTemplate" FOR EACH STATEMENT EXECUTE FUNCTION protect_audit_history();
CREATE TRIGGER preserve_schedule BEFORE DELETE OR TRUNCATE ON "ShiftAssignment" FOR EACH STATEMENT EXECUTE FUNCTION protect_audit_history();
CREATE TRIGGER preserve_schedule BEFORE DELETE OR TRUNCATE ON "ShiftExchange" FOR EACH STATEMENT EXECUTE FUNCTION protect_audit_history();
CREATE TRIGGER preserve_schedule BEFORE DELETE OR TRUNCATE ON "ShiftProposal" FOR EACH STATEMENT EXECUTE FUNCTION protect_audit_history();
CREATE TRIGGER preserve_schedule BEFORE DELETE OR TRUNCATE ON "SchedulePolicy" FOR EACH STATEMENT EXECUTE FUNCTION protect_audit_history();
CREATE TRIGGER preserve_schedule BEFORE DELETE OR TRUNCATE ON "PartnerAvailability" FOR EACH STATEMENT EXECUTE FUNCTION protect_audit_history();
CREATE TRIGGER preserve_schedule BEFORE DELETE OR TRUNCATE ON "ShiftWork" FOR EACH STATEMENT EXECUTE FUNCTION protect_audit_history();
CREATE TRIGGER preserve_schedule BEFORE UPDATE OR DELETE OR TRUNCATE ON "ScheduleEvent" FOR EACH STATEMENT EXECUTE FUNCTION protect_audit_history();
COMMIT;
