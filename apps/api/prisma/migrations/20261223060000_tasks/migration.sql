BEGIN;
-- CreateTable
CREATE TABLE "TaskTemplate" (
    "id" UUID NOT NULL,
    "businessId" UUID NOT NULL,
    "creatorId" UUID NOT NULL,
    "shiftId" UUID,
    "seriesId" UUID,
    "kind" TEXT NOT NULL,
    "data" JSONB NOT NULL,
    "zone" TEXT NOT NULL,
    "cursor" INTEGER NOT NULL DEFAULT 0,
    "version" INTEGER NOT NULL DEFAULT 1,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "TaskTemplate_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Task" (
    "id" UUID NOT NULL,
    "businessId" UUID NOT NULL,
    "creatorId" UUID NOT NULL,
    "categoryId" UUID NOT NULL,
    "shiftId" UUID,
    "templateId" UUID,
    "ordinal" INTEGER,
    "title" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "priority" TEXT NOT NULL,
    "required" BOOLEAN NOT NULL,
    "state" TEXT NOT NULL,
    "details" JSONB NOT NULL,
    "capacity" INTEGER NOT NULL,
    "earliest" TIMESTAMPTZ(3),
    "due" TIMESTAMPTZ(3),
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "completedAt" TIMESTAMPTZ(3),
    "archivedAt" TIMESTAMPTZ(3),
    "review" BOOLEAN NOT NULL DEFAULT false,
    "waitingAt" TIMESTAMPTZ(3),
    "waited" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "version" INTEGER NOT NULL DEFAULT 1,

    CONSTRAINT "Task_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TaskAssignment" (
    "id" UUID NOT NULL,
    "taskId" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "source" TEXT NOT NULL,
    "at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "endedAt" TIMESTAMPTZ(3),

    CONSTRAINT "TaskAssignment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TaskItem" (
    "id" UUID NOT NULL,
    "taskId" UUID NOT NULL,
    "position" INTEGER NOT NULL,
    "text" TEXT NOT NULL,
    "required" BOOLEAN NOT NULL,
    "workerId" UUID,
    "at" TIMESTAMPTZ(3),
    "note" TEXT NOT NULL DEFAULT '',

    CONSTRAINT "TaskItem_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TaskDependency" (
    "id" UUID NOT NULL,
    "taskId" UUID NOT NULL,
    "priorId" UUID NOT NULL,
    "actorId" UUID NOT NULL,
    "deciderId" UUID,
    "state" TEXT NOT NULL DEFAULT 'Required',
    "at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "decidedAt" TIMESTAMPTZ(3),
    "explanation" TEXT NOT NULL DEFAULT '',

    CONSTRAINT "TaskDependency_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TaskRecord" (
    "id" UUID NOT NULL,
    "taskId" UUID NOT NULL,
    "actorId" UUID NOT NULL,
    "recipientId" UUID,
    "resolverId" UUID,
    "targetId" UUID,
    "relatedId" UUID,
    "activityId" UUID,
    "kind" TEXT NOT NULL,
    "category" TEXT NOT NULL DEFAULT '',
    "text" TEXT NOT NULL,
    "state" TEXT NOT NULL,
    "details" JSONB NOT NULL DEFAULT '{}',
    "at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "resolution" TEXT NOT NULL DEFAULT '',
    "resolvedAt" TIMESTAMPTZ(3),

    CONSTRAINT "TaskRecord_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TaskEvent" (
    "id" UUID NOT NULL,
    "taskId" UUID,
    "templateId" UUID,
    "actorId" UUID NOT NULL,
    "action" TEXT NOT NULL,
    "at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "text" TEXT NOT NULL DEFAULT '',
    "snapshot" JSONB NOT NULL,

    CONSTRAINT "TaskEvent_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TaskMessage" (
    "id" UUID NOT NULL,
    "taskId" UUID NOT NULL,
    "messageId" UUID NOT NULL,

    CONSTRAINT "TaskMessage_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TaskSetting" (
    "id" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "alerts" BOOLEAN NOT NULL,

    CONSTRAINT "TaskSetting_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "TaskTemplate_businessId_kind_idx" ON "TaskTemplate"("businessId", "kind");

-- CreateIndex
CREATE INDEX "TaskTemplate_seriesId_idx" ON "TaskTemplate"("seriesId");

-- CreateIndex
CREATE INDEX "Task_shiftId_idx" ON "Task"("shiftId");

-- CreateIndex
CREATE INDEX "Task_businessId_state_due_idx" ON "Task"("businessId", "state", "due");

-- CreateIndex
CREATE UNIQUE INDEX "Task_templateId_ordinal_key" ON "Task"("templateId", "ordinal");

-- CreateIndex
CREATE INDEX "TaskAssignment_userId_endedAt_idx" ON "TaskAssignment"("userId", "endedAt");

-- CreateIndex
CREATE UNIQUE INDEX "TaskItem_taskId_position_key" ON "TaskItem"("taskId", "position");

-- CreateIndex
CREATE INDEX "TaskDependency_priorId_state_idx" ON "TaskDependency"("priorId", "state");

-- CreateIndex
CREATE UNIQUE INDEX "TaskRecord_activityId_key" ON "TaskRecord"("activityId");

-- CreateIndex
CREATE INDEX "TaskRecord_taskId_kind_state_idx" ON "TaskRecord"("taskId", "kind", "state");

-- CreateIndex
CREATE INDEX "TaskRecord_recipientId_state_idx" ON "TaskRecord"("recipientId", "state");

-- CreateIndex
CREATE INDEX "TaskEvent_taskId_at_idx" ON "TaskEvent"("taskId", "at");

-- CreateIndex
CREATE UNIQUE INDEX "TaskMessage_messageId_key" ON "TaskMessage"("messageId");

-- CreateIndex
CREATE INDEX "TaskMessage_taskId_idx" ON "TaskMessage"("taskId");

-- CreateIndex
CREATE UNIQUE INDEX "TaskSetting_userId_key" ON "TaskSetting"("userId");

-- AddForeignKey
ALTER TABLE "TaskTemplate" ADD CONSTRAINT "TaskTemplate_businessId_fkey" FOREIGN KEY ("businessId") REFERENCES "Business"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TaskTemplate" ADD CONSTRAINT "TaskTemplate_creatorId_fkey" FOREIGN KEY ("creatorId") REFERENCES "Membership"("userId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TaskTemplate" ADD CONSTRAINT "TaskTemplate_shiftId_fkey" FOREIGN KEY ("shiftId") REFERENCES "Shift"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TaskTemplate" ADD CONSTRAINT "TaskTemplate_seriesId_fkey" FOREIGN KEY ("seriesId") REFERENCES "ShiftSeries"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Task" ADD CONSTRAINT "Task_businessId_fkey" FOREIGN KEY ("businessId") REFERENCES "Business"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Task" ADD CONSTRAINT "Task_creatorId_fkey" FOREIGN KEY ("creatorId") REFERENCES "Membership"("userId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Task" ADD CONSTRAINT "Task_categoryId_fkey" FOREIGN KEY ("categoryId") REFERENCES "WorkCategory"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Task" ADD CONSTRAINT "Task_shiftId_fkey" FOREIGN KEY ("shiftId") REFERENCES "Shift"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Task" ADD CONSTRAINT "Task_templateId_fkey" FOREIGN KEY ("templateId") REFERENCES "TaskTemplate"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TaskAssignment" ADD CONSTRAINT "TaskAssignment_taskId_fkey" FOREIGN KEY ("taskId") REFERENCES "Task"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TaskAssignment" ADD CONSTRAINT "TaskAssignment_userId_fkey" FOREIGN KEY ("userId") REFERENCES "Membership"("userId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TaskItem" ADD CONSTRAINT "TaskItem_taskId_fkey" FOREIGN KEY ("taskId") REFERENCES "Task"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TaskItem" ADD CONSTRAINT "TaskItem_workerId_fkey" FOREIGN KEY ("workerId") REFERENCES "Membership"("userId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TaskDependency" ADD CONSTRAINT "TaskDependency_taskId_fkey" FOREIGN KEY ("taskId") REFERENCES "Task"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TaskDependency" ADD CONSTRAINT "TaskDependency_priorId_fkey" FOREIGN KEY ("priorId") REFERENCES "Task"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TaskDependency" ADD CONSTRAINT "TaskDependency_actorId_fkey" FOREIGN KEY ("actorId") REFERENCES "Membership"("userId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TaskDependency" ADD CONSTRAINT "TaskDependency_deciderId_fkey" FOREIGN KEY ("deciderId") REFERENCES "Membership"("userId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TaskRecord" ADD CONSTRAINT "TaskRecord_taskId_fkey" FOREIGN KEY ("taskId") REFERENCES "Task"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TaskRecord" ADD CONSTRAINT "TaskRecord_actorId_fkey" FOREIGN KEY ("actorId") REFERENCES "Membership"("userId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TaskRecord" ADD CONSTRAINT "TaskRecord_recipientId_fkey" FOREIGN KEY ("recipientId") REFERENCES "Membership"("userId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TaskRecord" ADD CONSTRAINT "TaskRecord_resolverId_fkey" FOREIGN KEY ("resolverId") REFERENCES "Membership"("userId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TaskRecord" ADD CONSTRAINT "TaskRecord_targetId_fkey" FOREIGN KEY ("targetId") REFERENCES "Shift"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TaskRecord" ADD CONSTRAINT "TaskRecord_relatedId_fkey" FOREIGN KEY ("relatedId") REFERENCES "Task"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TaskRecord" ADD CONSTRAINT "TaskRecord_activityId_fkey" FOREIGN KEY ("activityId") REFERENCES "WorkActivity"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TaskEvent" ADD CONSTRAINT "TaskEvent_taskId_fkey" FOREIGN KEY ("taskId") REFERENCES "Task"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TaskEvent" ADD CONSTRAINT "TaskEvent_templateId_fkey" FOREIGN KEY ("templateId") REFERENCES "TaskTemplate"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TaskEvent" ADD CONSTRAINT "TaskEvent_actorId_fkey" FOREIGN KEY ("actorId") REFERENCES "Membership"("userId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TaskMessage" ADD CONSTRAINT "TaskMessage_taskId_fkey" FOREIGN KEY ("taskId") REFERENCES "Task"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TaskMessage" ADD CONSTRAINT "TaskMessage_messageId_fkey" FOREIGN KEY ("messageId") REFERENCES "ChatMessage"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TaskSetting" ADD CONSTRAINT "TaskSetting_userId_fkey" FOREIGN KEY ("userId") REFERENCES "Membership"("userId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Historical facts and original attribution survive changes of responsibility.
ALTER TABLE "Task" ADD CONSTRAINT task_valid CHECK (
  capacity BETWEEN 1 AND 500 AND version > 0 AND length(trim(title)) BETWEEN 1 AND 120
  AND state IN ('Draft','Open','In progress','Partially completed','Awaiting verification','Completed','Cancelled','Reopened')
  AND priority IN ('Low','Normal','High','Urgent')
  AND ((state='Completed')=("completedAt" IS NOT NULL))
  AND (due IS NULL OR earliest IS NULL OR earliest<=due));
CREATE UNIQUE INDEX active_task_member ON "TaskAssignment" ("taskId","userId") WHERE "endedAt" IS NULL;
CREATE UNIQUE INDEX active_task_dependency ON "TaskDependency" ("taskId","priorId") WHERE state='Required';
CREATE UNIQUE INDEX single_submission ON "TaskRecord" ("taskId",kind)
  WHERE kind IN ('Verification','Handover') AND state IN ('Open','Clarification');
ALTER TABLE "TaskItem" ADD CONSTRAINT valid_completion CHECK (("workerId" IS NULL)=(at IS NULL) AND position>=0);
ALTER TABLE "TaskDependency" ADD CONSTRAINT dependency_valid CHECK ("taskId"<>"priorId" AND (
 (state='Required' AND "decidedAt" IS NULL AND "deciderId" IS NULL) OR
 (state IN ('Waived','Removed') AND "decidedAt" IS NOT NULL AND "deciderId" IS NOT NULL AND length(trim(explanation))>0)));
ALTER TABLE "TaskRecord" ADD CONSTRAINT record_kind CHECK (kind IN
 ('Block','Help','Contribution','Attribution','Handover','Verification','Concern','Exception','No alternative'));
CREATE FUNCTION valid_task_edge() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 PERFORM pg_advisory_xact_lock(431701);
 IF (SELECT "businessId" FROM "Task" WHERE id=NEW."taskId") IS DISTINCT FROM
    (SELECT "businessId" FROM "Task" WHERE id=NEW."priorId")
 OR EXISTS (WITH RECURSIVE ancestors(id) AS (
   SELECT NEW."priorId" UNION
   SELECT d."priorId" FROM "TaskDependency" d JOIN ancestors a ON a.id=d."taskId" WHERE d.state='Required'
 ) SELECT 1 FROM ancestors WHERE id=NEW."taskId")
 THEN RAISE EXCEPTION 'Invalid prerequisite'; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER check_edge BEFORE INSERT ON "TaskDependency" FOR EACH ROW EXECUTE FUNCTION valid_task_edge();
CREATE FUNCTION validate_task_member() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE slots integer;
BEGIN
 SELECT capacity INTO slots FROM "Task" WHERE id=NEW."taskId" FOR UPDATE;
 IF (SELECT count(*) FROM "TaskAssignment" WHERE "taskId"=NEW."taskId" AND "endedAt" IS NULL)>=slots
 THEN RAISE EXCEPTION 'No remaining position'; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER check_capacity BEFORE INSERT ON "TaskAssignment" FOR EACH ROW EXECUTE FUNCTION validate_task_member();
CREATE TRIGGER protect_history BEFORE DELETE OR TRUNCATE ON "TaskTemplate" FOR EACH STATEMENT EXECUTE FUNCTION protect_audit_history();
CREATE TRIGGER protect_history BEFORE DELETE OR TRUNCATE ON "Task" FOR EACH STATEMENT EXECUTE FUNCTION protect_audit_history();
CREATE TRIGGER protect_history BEFORE DELETE OR TRUNCATE ON "TaskAssignment" FOR EACH STATEMENT EXECUTE FUNCTION protect_audit_history();
CREATE TRIGGER protect_history BEFORE DELETE OR TRUNCATE ON "TaskItem" FOR EACH STATEMENT EXECUTE FUNCTION protect_audit_history();
CREATE TRIGGER protect_history BEFORE DELETE OR TRUNCATE ON "TaskDependency" FOR EACH STATEMENT EXECUTE FUNCTION protect_audit_history();
CREATE TRIGGER protect_history BEFORE DELETE OR TRUNCATE ON "TaskRecord" FOR EACH STATEMENT EXECUTE FUNCTION protect_audit_history();
CREATE TRIGGER protect_history BEFORE UPDATE OR DELETE OR TRUNCATE ON "TaskEvent" FOR EACH STATEMENT EXECUTE FUNCTION protect_audit_history();
CREATE TRIGGER protect_history BEFORE UPDATE OR DELETE OR TRUNCATE ON "TaskMessage" FOR EACH STATEMENT EXECUTE FUNCTION protect_audit_history();
CREATE TRIGGER protect_history BEFORE DELETE OR TRUNCATE ON "TaskSetting" FOR EACH STATEMENT EXECUTE FUNCTION protect_audit_history();
CREATE TRIGGER preserve_item BEFORE UPDATE ON "TaskItem" FOR EACH ROW WHEN (OLD.at IS NOT NULL) EXECUTE FUNCTION protect_audit_history();
CREATE TRIGGER preserve_assignment BEFORE UPDATE ON "TaskAssignment" FOR EACH ROW WHEN (OLD."endedAt" IS NOT NULL) EXECUTE FUNCTION protect_audit_history();
CREATE TRIGGER preserve_waiver BEFORE UPDATE ON "TaskDependency" FOR EACH ROW WHEN (OLD.state<>'Required') EXECUTE FUNCTION protect_audit_history();
CREATE TRIGGER preserve_edge BEFORE UPDATE OF "taskId","priorId","actorId",at ON "TaskDependency" FOR EACH STATEMENT EXECUTE FUNCTION protect_audit_history();
CREATE TRIGGER preserve_record BEFORE UPDATE OF "taskId","actorId","recipientId","activityId",kind,text,details,at ON "TaskRecord" FOR EACH STATEMENT EXECUTE FUNCTION protect_audit_history();
COMMIT;
