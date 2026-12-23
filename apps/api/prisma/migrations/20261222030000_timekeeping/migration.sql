BEGIN;
CREATE EXTENSION IF NOT EXISTS btree_gist;
-- CreateTable
CREATE TABLE "WorkSession" (
    "id" UUID NOT NULL,
    "memberId" UUID NOT NULL,
    "authorId" UUID NOT NULL,
    "method" TEXT NOT NULL DEFAULT 'Clock',
    "start" TIMESTAMPTZ(3) NOT NULL,
    "end" TIMESTAMPTZ(3),
    "pauses" JSONB NOT NULL DEFAULT '[]',
    "summary" TEXT NOT NULL DEFAULT '',
    "state" TEXT NOT NULL DEFAULT 'Open',
    "flag" TEXT NOT NULL DEFAULT '',
    "confirmedAt" TIMESTAMPTZ(3),
    "version" INTEGER NOT NULL DEFAULT 1,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "WorkSession_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "WorkCategory" (
    "id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "builtIn" BOOLEAN NOT NULL DEFAULT false,
    "archived" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "WorkCategory_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "WorkActivity" (
    "id" UUID NOT NULL,
    "sessionId" UUID NOT NULL,
    "categoryId" UUID NOT NULL,
    "label" TEXT NOT NULL,
    "text" TEXT NOT NULL,
    "notes" TEXT NOT NULL DEFAULT '',
    "done" BOOLEAN NOT NULL DEFAULT true,
    "removed" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "WorkActivity_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ClockEvent" (
    "id" UUID NOT NULL,
    "sessionId" UUID NOT NULL,
    "actorId" UUID NOT NULL,
    "action" TEXT NOT NULL,
    "at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "privateNote" TEXT NOT NULL DEFAULT '',
    "threshold" INTEGER,
    "snapshot" JSONB,

    CONSTRAINT "ClockEvent_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TimeRequest" (
    "id" UUID NOT NULL,
    "sessionId" UUID NOT NULL,
    "actorId" UUID NOT NULL,
    "version" INTEGER NOT NULL,
    "kind" TEXT NOT NULL,
    "original" JSONB NOT NULL,
    "proposed" JSONB NOT NULL,
    "adjustment" DECIMAL(16,0) NOT NULL,
    "reason" TEXT NOT NULL,
    "state" TEXT NOT NULL DEFAULT 'Pending',
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "TimeRequest_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TimeDecision" (
    "id" UUID NOT NULL,
    "requestId" UUID NOT NULL,
    "actorId" UUID NOT NULL,
    "action" TEXT NOT NULL,
    "reason" TEXT NOT NULL,
    "override" BOOLEAN NOT NULL DEFAULT false,
    "changeId" UUID,
    "at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "TimeDecision_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TimeDispute" (
    "id" UUID NOT NULL,
    "sessionId" UUID NOT NULL,
    "reporterId" UUID NOT NULL,
    "concern" TEXT NOT NULL,
    "version" INTEGER NOT NULL,
    "state" TEXT NOT NULL DEFAULT 'Open',
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "TimeDispute_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TimeMessage" (
    "id" UUID NOT NULL,
    "disputeId" UUID NOT NULL,
    "actorId" UUID NOT NULL,
    "action" TEXT NOT NULL,
    "text" TEXT NOT NULL,
    "at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "TimeMessage_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TimeReviewer" (
    "memberId" UUID NOT NULL,
    "enabled" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "TimeReviewer_pkey" PRIMARY KEY ("memberId")
);

-- CreateTable
CREATE TABLE "TimePolicy" (
    "businessId" UUID NOT NULL,
    "hours" INTEGER[],

    CONSTRAINT "TimePolicy_pkey" PRIMARY KEY ("businessId")
);

-- CreateTable
CREATE TABLE "TimeNotice" (
    "id" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "sessionId" UUID,
    "message" TEXT NOT NULL,
    "event" TEXT NOT NULL,
    "at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "read" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "TimeNotice_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TimeCommand" (
    "id" UUID NOT NULL,
    "actorId" UUID NOT NULL,
    "at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "TimeCommand_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "WorkSession_memberId_start_idx" ON "WorkSession"("memberId", "start");

-- CreateIndex
CREATE UNIQUE INDEX "WorkCategory_name_key" ON "WorkCategory"("name");

-- CreateIndex
CREATE INDEX "WorkActivity_sessionId_idx" ON "WorkActivity"("sessionId");

-- CreateIndex
CREATE INDEX "ClockEvent_sessionId_at_idx" ON "ClockEvent"("sessionId", "at");

-- CreateIndex
CREATE UNIQUE INDEX "ClockEvent_sessionId_threshold_key" ON "ClockEvent"("sessionId", "threshold");

-- CreateIndex
CREATE INDEX "TimeRequest_sessionId_createdAt_idx" ON "TimeRequest"("sessionId", "createdAt");

-- CreateIndex
CREATE INDEX "TimeDecision_requestId_at_idx" ON "TimeDecision"("requestId", "at");

-- CreateIndex
CREATE INDEX "TimeDispute_sessionId_idx" ON "TimeDispute"("sessionId");

-- CreateIndex
CREATE INDEX "TimeMessage_disputeId_at_idx" ON "TimeMessage"("disputeId", "at");

-- CreateIndex
CREATE INDEX "TimeNotice_userId_at_idx" ON "TimeNotice"("userId", "at");

-- CreateIndex
CREATE UNIQUE INDEX "TimeNotice_userId_event_key" ON "TimeNotice"("userId", "event");

-- AddForeignKey
ALTER TABLE "WorkSession" ADD CONSTRAINT "WorkSession_memberId_fkey" FOREIGN KEY ("memberId") REFERENCES "Membership"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WorkSession" ADD CONSTRAINT "WorkSession_authorId_fkey" FOREIGN KEY ("authorId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WorkActivity" ADD CONSTRAINT "WorkActivity_sessionId_fkey" FOREIGN KEY ("sessionId") REFERENCES "WorkSession"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WorkActivity" ADD CONSTRAINT "WorkActivity_categoryId_fkey" FOREIGN KEY ("categoryId") REFERENCES "WorkCategory"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ClockEvent" ADD CONSTRAINT "ClockEvent_sessionId_fkey" FOREIGN KEY ("sessionId") REFERENCES "WorkSession"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ClockEvent" ADD CONSTRAINT "ClockEvent_actorId_fkey" FOREIGN KEY ("actorId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TimeRequest" ADD CONSTRAINT "TimeRequest_sessionId_fkey" FOREIGN KEY ("sessionId") REFERENCES "WorkSession"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TimeRequest" ADD CONSTRAINT "TimeRequest_actorId_fkey" FOREIGN KEY ("actorId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TimeDecision" ADD CONSTRAINT "TimeDecision_requestId_fkey" FOREIGN KEY ("requestId") REFERENCES "TimeRequest"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TimeDecision" ADD CONSTRAINT "TimeDecision_actorId_fkey" FOREIGN KEY ("actorId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TimeDecision" ADD CONSTRAINT "TimeDecision_changeId_fkey" FOREIGN KEY ("changeId") REFERENCES "AuditEvent"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TimeDispute" ADD CONSTRAINT "TimeDispute_sessionId_fkey" FOREIGN KEY ("sessionId") REFERENCES "WorkSession"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TimeDispute" ADD CONSTRAINT "TimeDispute_reporterId_fkey" FOREIGN KEY ("reporterId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TimeMessage" ADD CONSTRAINT "TimeMessage_disputeId_fkey" FOREIGN KEY ("disputeId") REFERENCES "TimeDispute"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TimeMessage" ADD CONSTRAINT "TimeMessage_actorId_fkey" FOREIGN KEY ("actorId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TimeReviewer" ADD CONSTRAINT "TimeReviewer_memberId_fkey" FOREIGN KEY ("memberId") REFERENCES "Membership"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TimePolicy" ADD CONSTRAINT "TimePolicy_businessId_fkey" FOREIGN KEY ("businessId") REFERENCES "Business"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TimeNotice" ADD CONSTRAINT "TimeNotice_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TimeNotice" ADD CONSTRAINT "TimeNotice_sessionId_fkey" FOREIGN KEY ("sessionId") REFERENCES "WorkSession"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TimeCommand" ADD CONSTRAINT "TimeCommand_actorId_fkey" FOREIGN KEY ("actorId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;


CREATE UNIQUE INDEX one_running_timer ON "WorkSession" ("memberId") WHERE "end" IS NULL;
ALTER TABLE "WorkSession" ADD CONSTRAINT valid_work CHECK (
  state IN ('Open','Summary required','Needs review','Accepted','Rejected','Voided')
  AND ("end" IS NULL)=(state='Open') AND ("end" IS NULL OR "end">=start)
  AND (state<>'Accepted' OR ("end">start AND length(trim(summary))>0))
  AND jsonb_typeof(pauses)='array' AND version>0),
  ADD CONSTRAINT effective_time EXCLUDE USING gist
    ("memberId" WITH =, tstzrange(start,"end",'[)') WITH &&) WHERE (state IN ('Open','Accepted'));
CREATE UNIQUE INDEX one_time_request ON "TimeRequest" ("sessionId") WHERE state IN ('Pending','Clarification');
CREATE UNIQUE INDEX final_time_decision ON "TimeDecision" ("requestId") WHERE action IN ('Accepted','Rejected');
ALTER TABLE "TimeRequest" ADD CONSTRAINT request_state CHECK (state IN ('Pending','Clarification','Accepted','Rejected','Superseded'));
ALTER TABLE "TimeDecision" ADD CONSTRAINT justified CHECK (NOT override OR (action='Accepted' AND length(trim(reason))>0));
CREATE UNIQUE INDEX category_label ON "WorkCategory" (lower(name));
INSERT INTO "WorkCategory" (id,name,"builtIn") SELECT ('55000000-0000-4000-8000-'||lpad(n::text,12,'0'))::uuid,label,true
FROM unnest(ARRAY['General work','Administration','Training','Meetings','Business travel','Customer service','Maintenance','Other']) WITH ORDINALITY AS categories(label,n);
CREATE TRIGGER protect_time BEFORE UPDATE OR DELETE OR TRUNCATE ON "ClockEvent" FOR EACH STATEMENT EXECUTE FUNCTION protect_audit_history();
CREATE TRIGGER protect_time BEFORE UPDATE OR DELETE OR TRUNCATE ON "TimeDecision" FOR EACH STATEMENT EXECUTE FUNCTION protect_audit_history();
CREATE TRIGGER protect_time BEFORE UPDATE OR DELETE OR TRUNCATE ON "TimeMessage" FOR EACH STATEMENT EXECUTE FUNCTION protect_audit_history();
CREATE TRIGGER protect_time BEFORE UPDATE OR DELETE OR TRUNCATE ON "TimeCommand" FOR EACH STATEMENT EXECUTE FUNCTION protect_audit_history();
CREATE TRIGGER protect_time BEFORE DELETE OR TRUNCATE ON "TimeRequest" FOR EACH STATEMENT EXECUTE FUNCTION protect_audit_history();
CREATE TRIGGER protect_time BEFORE DELETE OR TRUNCATE ON "TimeDispute" FOR EACH STATEMENT EXECUTE FUNCTION protect_audit_history();
CREATE TRIGGER protect_time BEFORE DELETE OR TRUNCATE ON "WorkSession" FOR EACH STATEMENT EXECUTE FUNCTION protect_audit_history();
CREATE TRIGGER protect_time BEFORE DELETE OR TRUNCATE ON "WorkActivity" FOR EACH STATEMENT EXECUTE FUNCTION protect_audit_history();
CREATE TRIGGER protect_time BEFORE DELETE OR TRUNCATE ON "WorkCategory" FOR EACH STATEMENT EXECUTE FUNCTION protect_audit_history();
CREATE TRIGGER protect_time BEFORE DELETE OR TRUNCATE ON "TimeNotice" FOR EACH STATEMENT EXECUTE FUNCTION protect_audit_history();
CREATE TRIGGER protect_time BEFORE DELETE OR TRUNCATE ON "TimeReviewer" FOR EACH STATEMENT EXECUTE FUNCTION protect_audit_history();
CREATE TRIGGER request_snapshot BEFORE UPDATE OF "actorId","sessionId",version,kind,original,proposed,adjustment,reason,"createdAt"
  ON "TimeRequest" FOR EACH STATEMENT EXECUTE FUNCTION protect_audit_history();
COMMIT;
