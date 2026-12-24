BEGIN;
-- AlterTable
ALTER TABLE "TaskAssignment" ADD COLUMN     "slot" INTEGER;

-- CreateTable
CREATE TABLE "LearningCategory" (
    "id" UUID NOT NULL,
    "businessId" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "retired" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "LearningCategory_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "LearningItem" (
    "id" UUID NOT NULL,
    "businessId" UUID NOT NULL,
    "kind" TEXT NOT NULL,
    "version" INTEGER NOT NULL DEFAULT 1,
    "archived" BOOLEAN NOT NULL DEFAULT false,
    "pinned" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "LearningItem_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "LearningRevision" (
    "id" UUID NOT NULL,
    "itemId" UUID NOT NULL,
    "authorId" UUID NOT NULL,
    "number" INTEGER NOT NULL,
    "stage" TEXT NOT NULL,
    "change" TEXT NOT NULL,
    "reason" TEXT NOT NULL,
    "at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "effective" TIMESTAMPTZ(3) NOT NULL,
    "data" JSONB NOT NULL,

    CONSTRAINT "LearningRevision_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "LearningRecord" (
    "id" UUID NOT NULL,
    "sequence" BIGSERIAL NOT NULL,
    "businessId" UUID NOT NULL,
    "actorId" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "revisionId" UUID,
    "parentId" UUID,
    "workId" UUID,
    "kind" TEXT NOT NULL,
    "state" TEXT NOT NULL,
    "once" TEXT,
    "at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "effective" TIMESTAMPTZ(3),
    "until" TIMESTAMPTZ(3),
    "data" JSONB NOT NULL DEFAULT '{}',

    CONSTRAINT "LearningRecord_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "LearningCategory_businessId_name_key" ON "LearningCategory"("businessId", "name");

-- CreateIndex
CREATE INDEX "LearningRevision_stage_effective_idx" ON "LearningRevision"("stage", "effective");

-- CreateIndex
CREATE UNIQUE INDEX "LearningRevision_itemId_number_key" ON "LearningRevision"("itemId", "number");

-- CreateIndex
CREATE UNIQUE INDEX "LearningRecord_sequence_key" ON "LearningRecord"("sequence");

-- CreateIndex
CREATE UNIQUE INDEX "LearningRecord_once_key" ON "LearningRecord"("once");

-- CreateIndex
CREATE INDEX "LearningRecord_userId_revisionId_kind_idx" ON "LearningRecord"("userId", "revisionId", "kind");

-- CreateIndex
CREATE INDEX "LearningRecord_workId_kind_idx" ON "LearningRecord"("workId", "kind");

-- CreateIndex
CREATE INDEX "LearningRecord_businessId_sequence_idx" ON "LearningRecord"("businessId", "sequence");

-- AddForeignKey
ALTER TABLE "LearningCategory" ADD CONSTRAINT "LearningCategory_businessId_fkey" FOREIGN KEY ("businessId") REFERENCES "Business"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LearningItem" ADD CONSTRAINT "LearningItem_businessId_fkey" FOREIGN KEY ("businessId") REFERENCES "Business"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LearningRevision" ADD CONSTRAINT "LearningRevision_itemId_fkey" FOREIGN KEY ("itemId") REFERENCES "LearningItem"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LearningRevision" ADD CONSTRAINT "LearningRevision_authorId_fkey" FOREIGN KEY ("authorId") REFERENCES "Membership"("userId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LearningRecord" ADD CONSTRAINT "LearningRecord_businessId_fkey" FOREIGN KEY ("businessId") REFERENCES "Business"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LearningRecord" ADD CONSTRAINT "LearningRecord_actorId_fkey" FOREIGN KEY ("actorId") REFERENCES "Membership"("userId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LearningRecord" ADD CONSTRAINT "LearningRecord_userId_fkey" FOREIGN KEY ("userId") REFERENCES "Membership"("userId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LearningRecord" ADD CONSTRAINT "LearningRecord_revisionId_fkey" FOREIGN KEY ("revisionId") REFERENCES "LearningRevision"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LearningRecord" ADD CONSTRAINT "LearningRecord_parentId_fkey" FOREIGN KEY ("parentId") REFERENCES "LearningRecord"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "TaskAssignment" ADD CONSTRAINT valid_position CHECK (slot BETWEEN 1 AND 500);
CREATE UNIQUE INDEX occupied_task_position ON "TaskAssignment" ("taskId",slot) WHERE "endedAt" IS NULL;
ALTER TABLE "LearningItem" ADD CONSTRAINT learning_kind CHECK (kind IN ('Article','Procedure','Course','Qualification') AND version>0);
ALTER TABLE "LearningRevision" ADD CONSTRAINT publication CHECK (number>0 AND stage IN ('Draft','Pending review','Published') AND jsonb_typeof(data)='object' AND length(trim(data->>'title'))>0);
ALTER TABLE "LearningRecord" ADD CONSTRAINT learning_validity CHECK (
 (until IS NULL OR until>effective) AND jsonb_typeof(data)='object' AND
 (kind NOT IN ('Credential','Evaluation','Attempt','Module','Enrollment','Completion','Acknowledgment') OR "revisionId" IS NOT NULL) AND
 (kind NOT IN ('Decision','Evaluation') OR "actorId"<>"userId"));
CREATE UNIQUE INDEX one_decision ON "LearningRecord" ("parentId") WHERE kind IN ('Decision','Evaluation');
CREATE TRIGGER protect_history BEFORE DELETE OR TRUNCATE ON "LearningCategory" FOR EACH STATEMENT EXECUTE FUNCTION protect_audit_history();
CREATE TRIGGER protect_history BEFORE DELETE OR TRUNCATE ON "LearningItem" FOR EACH STATEMENT EXECUTE FUNCTION protect_audit_history();
CREATE TRIGGER protect_history BEFORE UPDATE OR DELETE OR TRUNCATE ON "LearningRevision" FOR EACH STATEMENT EXECUTE FUNCTION protect_audit_history();
CREATE TRIGGER protect_history BEFORE UPDATE OR DELETE OR TRUNCATE ON "LearningRecord" FOR EACH STATEMENT EXECUTE FUNCTION protect_audit_history();
COMMIT;
