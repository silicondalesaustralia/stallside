-- Phase 2 hardening (empty-cell only until Jonathan approves shared beta migrate).

-- AlterTable SmsWebhookEvent
ALTER TABLE "SmsWebhookEvent" ADD COLUMN IF NOT EXISTS "processingStatus" TEXT NOT NULL DEFAULT 'pending';
ALTER TABLE "SmsWebhookEvent" ADD COLUMN IF NOT EXISTS "lastError" TEXT;
ALTER TABLE "SmsWebhookEvent" ADD COLUMN IF NOT EXISTS "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;

-- Existing rows treated as completed (prior Phase 2 claimed-as-done semantics).
UPDATE "SmsWebhookEvent"
SET "processingStatus" = 'completed',
    "processed" = true
WHERE "processed" = true OR "processingStatus" IS NULL OR "processingStatus" = 'pending';

ALTER TABLE "SmsWebhookEvent" ALTER COLUMN "processed" SET DEFAULT false;

CREATE INDEX IF NOT EXISTS "SmsWebhookEvent_processingStatus_idx" ON "SmsWebhookEvent"("processingStatus");

-- CreateTable platform suppression
CREATE TABLE IF NOT EXISTS "SmsPlatformSuppression" (
    "peerE164" TEXT NOT NULL,
    "reason" TEXT NOT NULL,
    "source" TEXT NOT NULL,
    "optOutType" TEXT,
    "clearedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SmsPlatformSuppression_pkey" PRIMARY KEY ("peerE164")
);

CREATE INDEX IF NOT EXISTS "SmsPlatformSuppression_clearedAt_idx" ON "SmsPlatformSuppression"("clearedAt");

-- CreateTable segment reconcile
CREATE TABLE IF NOT EXISTS "SmsSegmentReconcile" (
    "id" TEXT NOT NULL,
    "messageId" TEXT NOT NULL,
    "ownerId" TEXT NOT NULL,
    "actionId" TEXT NOT NULL,
    "expectedSegments" INTEGER NOT NULL,
    "providerSegments" INTEGER,
    "delta" INTEGER,
    "status" TEXT NOT NULL DEFAULT 'pending',
    "lastError" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SmsSegmentReconcile_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "SmsSegmentReconcile_messageId_key" ON "SmsSegmentReconcile"("messageId");
CREATE INDEX IF NOT EXISTS "SmsSegmentReconcile_ownerId_status_idx" ON "SmsSegmentReconcile"("ownerId", "status");
CREATE INDEX IF NOT EXISTS "SmsSegmentReconcile_status_idx" ON "SmsSegmentReconcile"("status");
