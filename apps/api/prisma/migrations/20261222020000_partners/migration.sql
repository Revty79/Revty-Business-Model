BEGIN;

-- CreateEnum
CREATE TYPE "ReviewStatus" AS ENUM ('SUBMITTED', 'UNDER_REVIEW', 'INVITED', 'DECLINED', 'WITHDRAWN');

-- AlterEnum
ALTER TYPE "AccountStatus" ADD VALUE 'FORMER';

-- AlterTable
ALTER TABLE "Membership" ADD COLUMN     "departedAt" TIMESTAMPTZ(3),
ADD COLUMN     "onboardedAt" TIMESTAMPTZ(3),
ADD COLUMN     "title" TEXT NOT NULL DEFAULT '';

-- AlterTable
ALTER TABLE "Invitation" ADD COLUMN     "message" TEXT NOT NULL DEFAULT '',
ADD COLUMN     "name" TEXT NOT NULL DEFAULT '',
ADD COLUMN     "revokedAt" TIMESTAMPTZ(3),
ADD COLUMN     "role" "Role" NOT NULL DEFAULT 'PARTNER';

-- CreateTable
CREATE TABLE "PartnerProfile" (
    "userId" UUID NOT NULL,
    "firstName" TEXT NOT NULL DEFAULT '',
    "lastName" TEXT NOT NULL DEFAULT '',
    "skills" TEXT NOT NULL DEFAULT '',
    "bio" TEXT NOT NULL DEFAULT '',
    "contactPreference" TEXT NOT NULL DEFAULT '',
    "shareWithManagement" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "PartnerProfile_pkey" PRIMARY KEY ("userId")
);

-- CreateTable
CREATE TABLE "StatusReason" (
    "eventId" UUID NOT NULL,
    "reason" TEXT NOT NULL,

    CONSTRAINT "StatusReason_pkey" PRIMARY KEY ("eventId")
);

-- CreateTable
CREATE TABLE "ModelAcknowledgment" (
    "id" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "modelVersion" TEXT NOT NULL,
    "explanationVersion" TEXT NOT NULL,
    "acknowledgedAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ModelAcknowledgment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Recommendation" (
    "id" UUID NOT NULL,
    "businessId" UUID NOT NULL,
    "recommenderId" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "contact" TEXT NOT NULL,
    "skills" TEXT NOT NULL,
    "reason" TEXT NOT NULL,
    "notes" TEXT NOT NULL,
    "internalNotes" TEXT NOT NULL DEFAULT '',
    "status" "ReviewStatus" NOT NULL DEFAULT 'SUBMITTED',
    "invitationId" UUID,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "Recommendation_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "ModelAcknowledgment_userId_modelVersion_explanationVersion_key" ON "ModelAcknowledgment"("userId", "modelVersion", "explanationVersion");

-- CreateIndex
CREATE UNIQUE INDEX "Recommendation_invitationId_key" ON "Recommendation"("invitationId");

-- CreateIndex
CREATE INDEX "Recommendation_businessId_status_createdAt_idx" ON "Recommendation"("businessId", "status", "createdAt");

-- CreateIndex
CREATE INDEX "Recommendation_recommenderId_idx" ON "Recommendation"("recommenderId");

-- AddForeignKey
ALTER TABLE "PartnerProfile" ADD CONSTRAINT "PartnerProfile_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StatusReason" ADD CONSTRAINT "StatusReason_eventId_fkey" FOREIGN KEY ("eventId") REFERENCES "AuditEvent"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ModelAcknowledgment" ADD CONSTRAINT "ModelAcknowledgment_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Recommendation" ADD CONSTRAINT "Recommendation_businessId_fkey" FOREIGN KEY ("businessId") REFERENCES "Business"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Recommendation" ADD CONSTRAINT "Recommendation_recommenderId_fkey" FOREIGN KEY ("recommenderId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Recommendation" ADD CONSTRAINT "Recommendation_invitationId_fkey" FOREIGN KEY ("invitationId") REFERENCES "Invitation"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "Invitation" ADD CONSTRAINT "invite_role" CHECK (role <> 'OWNER'),
  ADD CONSTRAINT "invite_outcome" CHECK ("acceptedAt" IS NULL OR "revokedAt" IS NULL);
CREATE INDEX "audit_subject" ON "AuditEvent" ("targetType","targetId",action);
CREATE TRIGGER acknowledgment_append_only BEFORE UPDATE OR DELETE OR TRUNCATE ON "ModelAcknowledgment"
FOR EACH STATEMENT EXECUTE FUNCTION protect_audit_history();
CREATE TRIGGER reason_append_only BEFORE UPDATE OR DELETE OR TRUNCATE ON "StatusReason"
FOR EACH STATEMENT EXECUTE FUNCTION protect_audit_history();

-- Project existing and new append-only records without backfilling events.
CREATE VIEW "MembershipHistory" AS
SELECT m.id AS "membershipId",m."userId",m."businessId",a.id,a."occurredAt",a.action,
  a."actorId",actor.name AS actor, a.changes->>'from' AS previous,a.changes->>'to' AS next
FROM "Membership" m
JOIN "AuditEvent" a ON a."businessId"=m."businessId" AND (
  (a."targetType"='User' AND a."targetId"=m."userId" AND a.action IN
    ('ACCOUNT_CREATED','ACCOUNT_ACTIVATED','ACCOUNT_DEACTIVATED','PARTNER_DEPARTED','PARTNER_RESTORED',
     'ONBOARDING_COMPLETED','MODEL_ACKNOWLEDGED','PROFILE_CHANGED'))
  OR (a."targetType"='Membership' AND a."targetId"=m.id AND a.action IN ('ROLE_CHANGED','RESPONSIBILITY_CHANGED'))
  OR (a."targetType"='Invitation' AND a.action IN
      ('INVITATION_CREATED','INVITATION_RENEWED','INVITATION_REVOKED','INVITATION_ACCEPTED')
      AND (a."actorId"=m."userId" OR EXISTS (
        SELECT 1 FROM "AuditEvent" accepted WHERE accepted."targetType"='Invitation'
          AND accepted."targetId"=a."targetId" AND accepted.action='INVITATION_ACCEPTED'
          AND accepted."actorId"=m."userId" AND accepted."businessId"=m."businessId")))
  OR (a."targetType"='Recommendation' AND EXISTS (
     SELECT 1 FROM "Recommendation" r WHERE r.id=a."targetId" AND r."recommenderId"=m."userId"))
)
LEFT JOIN "User" actor ON actor.id=a."actorId";

COMMIT;
