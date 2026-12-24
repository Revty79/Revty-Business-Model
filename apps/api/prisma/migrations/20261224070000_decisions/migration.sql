BEGIN;
-- CreateTable
CREATE TABLE "Idea" (
    "id" UUID NOT NULL,
    "businessId" UUID NOT NULL,
    "authorId" UUID NOT NULL,
    "kind" TEXT NOT NULL,
    "state" TEXT NOT NULL,
    "version" INTEGER NOT NULL DEFAULT 1,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "submittedAt" TIMESTAMPTZ(3),
    "roomId" UUID,

    CONSTRAINT "Idea_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "IdeaRevision" (
    "id" UUID NOT NULL,
    "ideaId" UUID NOT NULL,
    "number" INTEGER NOT NULL,
    "authorId" UUID NOT NULL,
    "at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "published" BOOLEAN NOT NULL,
    "reason" TEXT NOT NULL,
    "data" JSONB NOT NULL,

    CONSTRAINT "IdeaRevision_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "IdeaEvent" (
    "id" UUID NOT NULL,
    "sequence" SERIAL NOT NULL,
    "ideaId" UUID NOT NULL,
    "actorId" UUID NOT NULL,
    "number" INTEGER NOT NULL,
    "kind" TEXT NOT NULL,
    "state" TEXT NOT NULL,
    "at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "text" TEXT NOT NULL DEFAULT '',
    "scope" TEXT NOT NULL DEFAULT 'Team',
    "data" JSONB NOT NULL DEFAULT '{}',

    CONSTRAINT "IdeaEvent_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "IdeaOption" (
    "id" UUID NOT NULL,
    "businessId" UUID NOT NULL,
    "kind" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "archived" BOOLEAN NOT NULL DEFAULT false,
    "version" INTEGER NOT NULL DEFAULT 1,
    "data" JSONB NOT NULL,

    CONSTRAINT "IdeaOption_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "IdeaPreference" (
    "userId" UUID NOT NULL,
    "enabled" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "IdeaPreference_pkey" PRIMARY KEY ("userId")
);

-- CreateTable
CREATE TABLE "IdeaTask" (
    "ideaId" UUID NOT NULL,
    "taskId" UUID NOT NULL,
    "generation" TEXT,
    "number" INTEGER NOT NULL,

    CONSTRAINT "IdeaTask_pkey" PRIMARY KEY ("ideaId","taskId")
);

-- CreateTable
CREATE TABLE "AdvisoryBallot" (
    "id" UUID NOT NULL,
    "revisionId" UUID NOT NULL,
    "actorId" UUID NOT NULL,
    "title" TEXT NOT NULL,
    "explanation" TEXT NOT NULL,
    "supporting" TEXT NOT NULL,
    "choices" TEXT[],
    "format" TEXT NOT NULL,
    "opens" TIMESTAMPTZ(3) NOT NULL,
    "closes" TIMESTAMPTZ(3) NOT NULL,
    "state" TEXT NOT NULL,
    "ended" TIMESTAMPTZ(3),
    "result" JSONB,

    CONSTRAINT "AdvisoryBallot_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Elector" (
    "ballotId" UUID NOT NULL,
    "userId" UUID NOT NULL,

    CONSTRAINT "Elector_pkey" PRIMARY KEY ("ballotId","userId")
);

-- CreateTable
CREATE TABLE "Selection" (
    "ballotId" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "choice" INTEGER NOT NULL,
    "version" INTEGER NOT NULL DEFAULT 1,
    "at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "Selection_pkey" PRIMARY KEY ("ballotId","userId")
);

-- CreateTable
CREATE TABLE "EligibilityChange" (
    "id" SERIAL NOT NULL,
    "userId" UUID NOT NULL,
    "before" "AccountStatus" NOT NULL,
    "at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "EligibilityChange_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Idea_roomId_key" ON "Idea"("roomId");

-- CreateIndex
CREATE INDEX "Idea_businessId_state_idx" ON "Idea"("businessId", "state");

-- CreateIndex
CREATE UNIQUE INDEX "IdeaRevision_ideaId_number_key" ON "IdeaRevision"("ideaId", "number");

-- CreateIndex
CREATE UNIQUE INDEX "IdeaEvent_sequence_key" ON "IdeaEvent"("sequence");

-- CreateIndex
CREATE INDEX "IdeaEvent_ideaId_sequence_idx" ON "IdeaEvent"("ideaId", "sequence");

-- CreateIndex
CREATE UNIQUE INDEX "IdeaOption_businessId_kind_name_key" ON "IdeaOption"("businessId", "kind", "name");

-- CreateIndex
CREATE UNIQUE INDEX "IdeaTask_ideaId_generation_key" ON "IdeaTask"("ideaId", "generation");

-- CreateIndex
CREATE INDEX "AdvisoryBallot_state_opens_closes_idx" ON "AdvisoryBallot"("state", "opens", "closes");

-- CreateIndex
CREATE INDEX "EligibilityChange_userId_at_idx" ON "EligibilityChange"("userId", "at");

-- AddForeignKey
ALTER TABLE "Idea" ADD CONSTRAINT "Idea_businessId_fkey" FOREIGN KEY ("businessId") REFERENCES "Business"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Idea" ADD CONSTRAINT "Idea_authorId_fkey" FOREIGN KEY ("authorId") REFERENCES "Membership"("userId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Idea" ADD CONSTRAINT "Idea_roomId_fkey" FOREIGN KEY ("roomId") REFERENCES "ChatRoom"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "IdeaRevision" ADD CONSTRAINT "IdeaRevision_ideaId_fkey" FOREIGN KEY ("ideaId") REFERENCES "Idea"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "IdeaRevision" ADD CONSTRAINT "IdeaRevision_authorId_fkey" FOREIGN KEY ("authorId") REFERENCES "Membership"("userId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "IdeaEvent" ADD CONSTRAINT "IdeaEvent_ideaId_fkey" FOREIGN KEY ("ideaId") REFERENCES "Idea"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "IdeaEvent" ADD CONSTRAINT "IdeaEvent_actorId_fkey" FOREIGN KEY ("actorId") REFERENCES "Membership"("userId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "IdeaOption" ADD CONSTRAINT "IdeaOption_businessId_fkey" FOREIGN KEY ("businessId") REFERENCES "Business"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "IdeaPreference" ADD CONSTRAINT "IdeaPreference_userId_fkey" FOREIGN KEY ("userId") REFERENCES "Membership"("userId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "IdeaTask" ADD CONSTRAINT "IdeaTask_ideaId_fkey" FOREIGN KEY ("ideaId") REFERENCES "Idea"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "IdeaTask" ADD CONSTRAINT "IdeaTask_taskId_fkey" FOREIGN KEY ("taskId") REFERENCES "Task"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AdvisoryBallot" ADD CONSTRAINT "AdvisoryBallot_revisionId_fkey" FOREIGN KEY ("revisionId") REFERENCES "IdeaRevision"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AdvisoryBallot" ADD CONSTRAINT "AdvisoryBallot_actorId_fkey" FOREIGN KEY ("actorId") REFERENCES "Membership"("userId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Elector" ADD CONSTRAINT "Elector_ballotId_fkey" FOREIGN KEY ("ballotId") REFERENCES "AdvisoryBallot"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Elector" ADD CONSTRAINT "Elector_userId_fkey" FOREIGN KEY ("userId") REFERENCES "Membership"("userId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Selection" ADD CONSTRAINT "Selection_ballotId_userId_fkey" FOREIGN KEY ("ballotId", "userId") REFERENCES "Elector"("ballotId", "userId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EligibilityChange" ADD CONSTRAINT "EligibilityChange_userId_fkey" FOREIGN KEY ("userId") REFERENCES "Membership"("userId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Keep the existing chat invariants and allow one canonical team discussion per submission.
ALTER TABLE "ChatRoom" DROP CONSTRAINT chat_kind, ADD CONSTRAINT chat_kind CHECK (
 kind IN ('General','Direct','Group','Shift','Management','Announcements','Idea')
 AND ((kind = 'Group') = (canonical IS NULL))
 AND ("shiftId" IS NULL OR kind IN ('Shift','Announcements'))
 AND (kind <> 'Shift' OR "shiftId" IS NOT NULL)
 AND (kind <> 'General' OR canonical='general')
 AND (kind <> 'Idea' OR canonical LIKE 'idea/%')
 AND (kind <> 'Management' OR canonical='management'));
ALTER TABLE "Idea" ADD CONSTRAINT submission CHECK (
 kind IN ('Suggestion','Proposal') AND version>0
 AND (("submittedAt" IS NULL)=(state='Draft')) AND (("roomId" IS NULL)=(state='Draft')));
ALTER TABLE "IdeaRevision" ADD CONSTRAINT valid_idea CHECK (number>0 AND jsonb_typeof(data)='object' AND (NOT published OR length(trim(data->>'title'))>0));
ALTER TABLE "IdeaEvent" ADD CONSTRAINT event_version FOREIGN KEY ("ideaId",number) REFERENCES "IdeaRevision" ("ideaId",number),
 ADD CONSTRAINT event_privacy CHECK (scope IN ('Team','Management','Draft'));
ALTER TABLE "IdeaTask" ADD CONSTRAINT approved_version FOREIGN KEY ("ideaId",number) REFERENCES "IdeaRevision" ("ideaId",number);
ALTER TABLE "AdvisoryBallot" ADD CONSTRAINT ballot_window CHECK (
 opens<closes AND cardinality(choices) BETWEEN 2 AND 12 AND state IN ('Scheduled','Open','Closed','Cancelled')
 AND ((state='Closed')=(result IS NOT NULL)) AND ((state IN ('Closed','Cancelled'))=(ended IS NOT NULL)));
CREATE UNIQUE INDEX active_ballot ON "AdvisoryBallot" ("revisionId") WHERE state IN ('Scheduled','Open');
ALTER TABLE "Selection" ADD CONSTRAINT effective_choice CHECK (choice>=0 AND version>0);

-- Capture status history for scheduled openings even if no browser or worker was running.
CREATE FUNCTION remember_eligibility() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF EXISTS (SELECT 1 FROM "Membership" WHERE "userId"=NEW.id) THEN
  INSERT INTO "EligibilityChange" ("userId","before",at) VALUES (NEW.id,OLD.status,clock_timestamp());
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER eligibility_history AFTER UPDATE OF status ON "User"
 FOR EACH ROW WHEN (OLD.status IS DISTINCT FROM NEW.status) EXECUTE FUNCTION remember_eligibility();

CREATE FUNCTION check_selection() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE b "AdvisoryBallot";
BEGIN
 SELECT * INTO b FROM "AdvisoryBallot" WHERE id=NEW."ballotId" FOR UPDATE;
 IF b.state<>'Open' OR NEW.at<b.opens OR NEW.at>=b.closes OR NEW.choice>=cardinality(b.choices)
 OR (TG_OP='UPDATE' AND (NEW.version<>OLD.version+1 OR NEW.at<OLD.at)) THEN
  RAISE EXCEPTION 'Invalid ballot selection';
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER selection_window BEFORE INSERT OR UPDATE ON "Selection" FOR EACH ROW EXECUTE FUNCTION check_selection();
CREATE TRIGGER selection_identity BEFORE UPDATE OF "ballotId","userId" ON "Selection" FOR EACH STATEMENT EXECUTE FUNCTION protect_audit_history();
CREATE TRIGGER ballot_wording BEFORE UPDATE OF "revisionId","actorId",title,explanation,supporting,format,choices,opens,closes ON "AdvisoryBallot" FOR EACH STATEMENT EXECUTE FUNCTION protect_audit_history();
CREATE TRIGGER seal_ballot BEFORE UPDATE ON "AdvisoryBallot" FOR EACH ROW WHEN (OLD.state IN ('Closed','Cancelled')) EXECUTE FUNCTION protect_audit_history();
CREATE TRIGGER idea_identity BEFORE UPDATE OF "businessId","authorId",kind,"createdAt" ON "Idea" FOR EACH STATEMENT EXECUTE FUNCTION protect_audit_history();
CREATE TRIGGER protect_history BEFORE DELETE OR TRUNCATE ON "Idea" FOR EACH STATEMENT EXECUTE FUNCTION protect_audit_history();
CREATE TRIGGER protect_history BEFORE UPDATE OR DELETE OR TRUNCATE ON "IdeaRevision" FOR EACH STATEMENT EXECUTE FUNCTION protect_audit_history();
CREATE TRIGGER protect_history BEFORE UPDATE OR DELETE OR TRUNCATE ON "IdeaEvent" FOR EACH STATEMENT EXECUTE FUNCTION protect_audit_history();
CREATE TRIGGER protect_history BEFORE DELETE OR TRUNCATE ON "IdeaOption" FOR EACH STATEMENT EXECUTE FUNCTION protect_audit_history();
CREATE TRIGGER protect_history BEFORE DELETE OR TRUNCATE ON "IdeaPreference" FOR EACH STATEMENT EXECUTE FUNCTION protect_audit_history();
CREATE TRIGGER protect_history BEFORE UPDATE OR DELETE OR TRUNCATE ON "IdeaTask" FOR EACH STATEMENT EXECUTE FUNCTION protect_audit_history();
CREATE TRIGGER protect_history BEFORE DELETE OR TRUNCATE ON "AdvisoryBallot" FOR EACH STATEMENT EXECUTE FUNCTION protect_audit_history();
CREATE TRIGGER protect_history BEFORE UPDATE OR DELETE OR TRUNCATE ON "Elector" FOR EACH STATEMENT EXECUTE FUNCTION protect_audit_history();
CREATE TRIGGER protect_history BEFORE DELETE OR TRUNCATE ON "Selection" FOR EACH STATEMENT EXECUTE FUNCTION protect_audit_history();
CREATE TRIGGER protect_history BEFORE UPDATE OR DELETE OR TRUNCATE ON "EligibilityChange" FOR EACH STATEMENT EXECUTE FUNCTION protect_audit_history();
COMMIT;
