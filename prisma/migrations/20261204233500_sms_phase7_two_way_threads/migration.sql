-- Phase 7 two-way SMS inbox (additive). empty-cell only until merge GO.

-- AlterEnum
ALTER TYPE "NotificationType" ADD VALUE IF NOT EXISTS 'SMS_INBOUND';

-- AlterTable
ALTER TABLE "SmsThread" ADD COLUMN IF NOT EXISTS "lastInboundAt" TIMESTAMP(3);
ALTER TABLE "SmsThread" ADD COLUMN IF NOT EXISTS "unreadCount" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "SmsThread" ADD COLUMN IF NOT EXISTS "archivedAt" TIMESTAMP(3);
ALTER TABLE "SmsThread" ADD COLUMN IF NOT EXISTS "lastPreview" TEXT;

-- CreateIndex
CREATE INDEX IF NOT EXISTS "SmsThread_ownerId_archivedAt_lastMessageAt_idx"
  ON "SmsThread"("ownerId", "archivedAt", "lastMessageAt");
