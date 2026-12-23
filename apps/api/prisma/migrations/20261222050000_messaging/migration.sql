BEGIN;
-- CreateTable
CREATE TABLE "ChatRoom" (
    "id" UUID NOT NULL,
    "businessId" UUID NOT NULL,
    "kind" TEXT NOT NULL,
    "canonical" TEXT,
    "shiftId" UUID,
    "creatorId" UUID,
    "title" TEXT NOT NULL,
    "description" TEXT NOT NULL DEFAULT '',
    "version" INTEGER NOT NULL DEFAULT 1,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ChatRoom_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ChatMember" (
    "roomId" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "admin" BOOLEAN NOT NULL DEFAULT false,
    "admittedAfter" INTEGER NOT NULL DEFAULT 0,
    "leftAt" TIMESTAMPTZ(3),

    CONSTRAINT "ChatMember_pkey" PRIMARY KEY ("roomId","userId")
);

-- CreateTable
CREATE TABLE "ChatMemberEvent" (
    "id" UUID NOT NULL,
    "roomId" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "actorId" UUID NOT NULL,
    "action" TEXT NOT NULL,
    "boundary" INTEGER NOT NULL,
    "at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ChatMemberEvent_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ChatMessage" (
    "id" UUID NOT NULL,
    "seq" SERIAL NOT NULL,
    "roomId" UUID NOT NULL,
    "authorId" UUID NOT NULL,
    "replyId" UUID,
    "body" TEXT NOT NULL,
    "kind" TEXT NOT NULL DEFAULT 'Text',
    "version" INTEGER NOT NULL DEFAULT 1,
    "pinned" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "editedAt" TIMESTAMPTZ(3),
    "removedAt" TIMESTAMPTZ(3),

    CONSTRAINT "ChatMessage_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ChatRevision" (
    "messageId" UUID NOT NULL,
    "version" INTEGER NOT NULL,
    "actorId" UUID NOT NULL,
    "snapshot" JSONB NOT NULL,
    "at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ChatRevision_pkey" PRIMARY KEY ("messageId","version")
);

-- CreateTable
CREATE TABLE "ChatReaction" (
    "messageId" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "emoji" TEXT NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "ChatReaction_pkey" PRIMARY KEY ("messageId","userId","emoji")
);

-- CreateTable
CREATE TABLE "ChatMention" (
    "messageId" UUID NOT NULL,
    "userId" UUID NOT NULL,

    CONSTRAINT "ChatMention_pkey" PRIMARY KEY ("messageId","userId")
);

-- CreateTable
CREATE TABLE "ChatState" (
    "roomId" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "readThrough" INTEGER NOT NULL DEFAULT 0,
    "pinned" BOOLEAN NOT NULL DEFAULT false,
    "archived" BOOLEAN NOT NULL DEFAULT false,
    "alerts" TEXT NOT NULL DEFAULT 'All',

    CONSTRAINT "ChatState_pkey" PRIMARY KEY ("roomId","userId")
);

-- CreateTable
CREATE TABLE "ChatSetting" (
    "userId" UUID NOT NULL,
    "quietStart" INTEGER,
    "quietEnd" INTEGER,
    "announcements" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "ChatSetting_pkey" PRIMARY KEY ("userId")
);

-- CreateTable
CREATE TABLE "ChatAnnouncement" (
    "messageId" UUID NOT NULL,
    "id" UUID NOT NULL,
    "title" TEXT NOT NULL,
    "priority" TEXT NOT NULL,
    "requiresAck" BOOLEAN NOT NULL,
    "expiresAt" TIMESTAMPTZ(3),
    "link" TEXT NOT NULL,

    CONSTRAINT "ChatAnnouncement_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ChatReceipt" (
    "messageId" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "version" INTEGER NOT NULL,
    "at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ChatReceipt_pkey" PRIMARY KEY ("messageId","userId","version")
);

-- CreateTable
CREATE TABLE "ChatReport" (
    "id" UUID NOT NULL,
    "messageId" UUID NOT NULL,
    "reporterId" UUID NOT NULL,
    "category" TEXT NOT NULL,
    "explanation" TEXT NOT NULL,
    "evidence" TEXT NOT NULL,
    "revision" INTEGER NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'Open',
    "version" INTEGER NOT NULL DEFAULT 1,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ChatReport_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ChatDecision" (
    "id" UUID NOT NULL,
    "reportId" UUID NOT NULL,
    "actorId" UUID NOT NULL,
    "action" TEXT NOT NULL,
    "explanation" TEXT NOT NULL,
    "at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ChatDecision_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ChatCommand" (
    "seq" SERIAL NOT NULL,
    "requestId" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "fingerprint" TEXT NOT NULL,
    "result" TEXT NOT NULL,
    "at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ChatCommand_pkey" PRIMARY KEY ("seq")
);

-- CreateIndex
CREATE UNIQUE INDEX "ChatRoom_businessId_canonical_key" ON "ChatRoom"("businessId", "canonical");

-- CreateIndex
CREATE UNIQUE INDEX "ChatRoom_shiftId_kind_key" ON "ChatRoom"("shiftId", "kind");

-- CreateIndex
CREATE INDEX "ChatMember_userId_leftAt_idx" ON "ChatMember"("userId", "leftAt");

-- CreateIndex
CREATE UNIQUE INDEX "ChatMessage_seq_key" ON "ChatMessage"("seq");

-- CreateIndex
CREATE INDEX "ChatMessage_roomId_seq_idx" ON "ChatMessage"("roomId", "seq");

-- CreateIndex
CREATE INDEX "ChatMessage_authorId_createdAt_idx" ON "ChatMessage"("authorId", "createdAt");

-- CreateIndex
CREATE INDEX "ChatMessage_roomId_createdAt_idx" ON "ChatMessage"("roomId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "ChatAnnouncement_messageId_key" ON "ChatAnnouncement"("messageId");

-- CreateIndex
CREATE INDEX "ChatReport_status_createdAt_idx" ON "ChatReport"("status", "createdAt");

-- CreateIndex
CREATE INDEX "ChatCommand_userId_at_idx" ON "ChatCommand"("userId", "at");

-- CreateIndex
CREATE UNIQUE INDEX "ChatCommand_userId_requestId_key" ON "ChatCommand"("userId", "requestId");

-- AddForeignKey
ALTER TABLE "ChatRoom" ADD CONSTRAINT "ChatRoom_businessId_fkey" FOREIGN KEY ("businessId") REFERENCES "Business"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ChatRoom" ADD CONSTRAINT "ChatRoom_shiftId_fkey" FOREIGN KEY ("shiftId") REFERENCES "Shift"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ChatRoom" ADD CONSTRAINT "ChatRoom_creatorId_fkey" FOREIGN KEY ("creatorId") REFERENCES "Membership"("userId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ChatMember" ADD CONSTRAINT "ChatMember_roomId_fkey" FOREIGN KEY ("roomId") REFERENCES "ChatRoom"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ChatMember" ADD CONSTRAINT "ChatMember_userId_fkey" FOREIGN KEY ("userId") REFERENCES "Membership"("userId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ChatMemberEvent" ADD CONSTRAINT "ChatMemberEvent_roomId_fkey" FOREIGN KEY ("roomId") REFERENCES "ChatRoom"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ChatMemberEvent" ADD CONSTRAINT "ChatMemberEvent_userId_fkey" FOREIGN KEY ("userId") REFERENCES "Membership"("userId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ChatMemberEvent" ADD CONSTRAINT "ChatMemberEvent_actorId_fkey" FOREIGN KEY ("actorId") REFERENCES "Membership"("userId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ChatMessage" ADD CONSTRAINT "ChatMessage_roomId_fkey" FOREIGN KEY ("roomId") REFERENCES "ChatRoom"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ChatMessage" ADD CONSTRAINT "ChatMessage_authorId_fkey" FOREIGN KEY ("authorId") REFERENCES "Membership"("userId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ChatMessage" ADD CONSTRAINT "ChatMessage_replyId_fkey" FOREIGN KEY ("replyId") REFERENCES "ChatMessage"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ChatRevision" ADD CONSTRAINT "ChatRevision_messageId_fkey" FOREIGN KEY ("messageId") REFERENCES "ChatMessage"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ChatRevision" ADD CONSTRAINT "ChatRevision_actorId_fkey" FOREIGN KEY ("actorId") REFERENCES "Membership"("userId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ChatReaction" ADD CONSTRAINT "ChatReaction_messageId_fkey" FOREIGN KEY ("messageId") REFERENCES "ChatMessage"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ChatReaction" ADD CONSTRAINT "ChatReaction_userId_fkey" FOREIGN KEY ("userId") REFERENCES "Membership"("userId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ChatMention" ADD CONSTRAINT "ChatMention_messageId_fkey" FOREIGN KEY ("messageId") REFERENCES "ChatMessage"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ChatMention" ADD CONSTRAINT "ChatMention_userId_fkey" FOREIGN KEY ("userId") REFERENCES "Membership"("userId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ChatState" ADD CONSTRAINT "ChatState_roomId_fkey" FOREIGN KEY ("roomId") REFERENCES "ChatRoom"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ChatState" ADD CONSTRAINT "ChatState_userId_fkey" FOREIGN KEY ("userId") REFERENCES "Membership"("userId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ChatSetting" ADD CONSTRAINT "ChatSetting_userId_fkey" FOREIGN KEY ("userId") REFERENCES "Membership"("userId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ChatAnnouncement" ADD CONSTRAINT "ChatAnnouncement_messageId_fkey" FOREIGN KEY ("messageId") REFERENCES "ChatMessage"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ChatReceipt" ADD CONSTRAINT "ChatReceipt_messageId_fkey" FOREIGN KEY ("messageId") REFERENCES "ChatMessage"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ChatReceipt" ADD CONSTRAINT "ChatReceipt_userId_fkey" FOREIGN KEY ("userId") REFERENCES "Membership"("userId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ChatReport" ADD CONSTRAINT "ChatReport_messageId_fkey" FOREIGN KEY ("messageId") REFERENCES "ChatMessage"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ChatReport" ADD CONSTRAINT "ChatReport_reporterId_fkey" FOREIGN KEY ("reporterId") REFERENCES "Membership"("userId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ChatDecision" ADD CONSTRAINT "ChatDecision_reportId_fkey" FOREIGN KEY ("reportId") REFERENCES "ChatReport"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ChatDecision" ADD CONSTRAINT "ChatDecision_actorId_fkey" FOREIGN KEY ("actorId") REFERENCES "Membership"("userId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ChatCommand" ADD CONSTRAINT "ChatCommand_userId_fkey" FOREIGN KEY ("userId") REFERENCES "Membership"("userId") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "ChatRoom" ADD CONSTRAINT chat_kind CHECK (
 kind IN ('General','Direct','Group','Shift','Management','Announcements')
 AND ((kind = 'Group') = (canonical IS NULL))
 AND ("shiftId" IS NULL OR kind IN ('Shift','Announcements'))
 AND (kind <> 'Shift' OR "shiftId" IS NOT NULL)
 AND (kind <> 'General' OR canonical='general')
 AND (kind <> 'Management' OR canonical='management'));
ALTER TABLE "ChatMember" ADD CONSTRAINT admission_boundary CHECK ("admittedAfter" >= 0);
ALTER TABLE "ChatMessage" ADD CONSTRAINT message_content CHECK (
 kind IN ('Text','System','Handover','Announcement') AND length(trim(body)) BETWEEN 1 AND 16000
 AND version>0 AND "replyId" IS DISTINCT FROM id);
ALTER TABLE "ChatState" ADD CONSTRAINT chat_options CHECK (
 "readThrough">=0 AND alerts IN ('All','Mentions','Muted'));
ALTER TABLE "ChatSetting" ADD CONSTRAINT quiet_hours CHECK (
 ("quietStart" IS NULL)=("quietEnd" IS NULL) AND "quietStart" BETWEEN 0 AND 1439 AND "quietEnd" BETWEEN 0 AND 1439);
ALTER TABLE "ChatReport" ADD CONSTRAINT report_status CHECK (
 status IN ('Open','Clarification','Escalated','Dismissed','Resolved','Removed') AND length(trim(explanation))>0);
CREATE INDEX chat_pinned ON "ChatMessage" ("roomId",seq) WHERE pinned AND "removedAt" IS NULL;
CREATE FUNCTION enforce_chat_read_position() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF NEW."readThrough"<OLD."readThrough" THEN RAISE EXCEPTION 'Read position cannot move backwards'; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER monotone_cursor BEFORE UPDATE ON "ChatState" FOR EACH ROW EXECUTE FUNCTION enforce_chat_read_position();
CREATE TRIGGER protect_messages BEFORE DELETE OR TRUNCATE ON "ChatRoom" FOR EACH STATEMENT EXECUTE FUNCTION protect_audit_history();
CREATE TRIGGER protect_messages BEFORE DELETE OR TRUNCATE ON "ChatMember" FOR EACH STATEMENT EXECUTE FUNCTION protect_audit_history();
CREATE TRIGGER protect_messages BEFORE UPDATE OR DELETE OR TRUNCATE ON "ChatMemberEvent" FOR EACH STATEMENT EXECUTE FUNCTION protect_audit_history();
CREATE TRIGGER protect_messages BEFORE DELETE OR TRUNCATE ON "ChatMessage" FOR EACH STATEMENT EXECUTE FUNCTION protect_audit_history();
CREATE TRIGGER protect_messages BEFORE UPDATE OR DELETE OR TRUNCATE ON "ChatRevision" FOR EACH STATEMENT EXECUTE FUNCTION protect_audit_history();
CREATE TRIGGER protect_messages BEFORE DELETE OR TRUNCATE ON "ChatReaction" FOR EACH STATEMENT EXECUTE FUNCTION protect_audit_history();
CREATE TRIGGER protect_messages BEFORE UPDATE OR DELETE OR TRUNCATE ON "ChatMention" FOR EACH STATEMENT EXECUTE FUNCTION protect_audit_history();
CREATE TRIGGER protect_messages BEFORE DELETE OR TRUNCATE ON "ChatState" FOR EACH STATEMENT EXECUTE FUNCTION protect_audit_history();
CREATE TRIGGER protect_messages BEFORE DELETE OR TRUNCATE ON "ChatSetting" FOR EACH STATEMENT EXECUTE FUNCTION protect_audit_history();
CREATE TRIGGER protect_messages BEFORE DELETE OR TRUNCATE ON "ChatAnnouncement" FOR EACH STATEMENT EXECUTE FUNCTION protect_audit_history();
CREATE TRIGGER protect_messages BEFORE UPDATE OR DELETE OR TRUNCATE ON "ChatReceipt" FOR EACH STATEMENT EXECUTE FUNCTION protect_audit_history();
CREATE TRIGGER protect_messages BEFORE DELETE OR TRUNCATE ON "ChatReport" FOR EACH STATEMENT EXECUTE FUNCTION protect_audit_history();
CREATE TRIGGER protect_messages BEFORE UPDATE OR DELETE OR TRUNCATE ON "ChatDecision" FOR EACH STATEMENT EXECUTE FUNCTION protect_audit_history();
CREATE TRIGGER protect_messages BEFORE UPDATE OR DELETE OR TRUNCATE ON "ChatCommand" FOR EACH STATEMENT EXECUTE FUNCTION protect_audit_history();
CREATE TRIGGER preserve_evidence BEFORE UPDATE OF "messageId","reporterId",category,explanation,evidence,revision ON "ChatReport" FOR EACH STATEMENT EXECUTE FUNCTION protect_audit_history();
CREATE TRIGGER preserve_message_identity BEFORE UPDATE OF "roomId","authorId",seq,"replyId","createdAt",kind ON "ChatMessage" FOR EACH STATEMENT EXECUTE FUNCTION protect_audit_history();
COMMIT;
