-- Phase 5 transactional SMS automations (additive). Practice/outbox only.

-- CreateEnum
CREATE TYPE "SmsAutomationKey" AS ENUM (
  'order_confirmed',
  'payment_received',
  'order_ready',
  'pickup_reminder',
  'order_shipped',
  'order_cancelled',
  'refund_confirmation'
);

-- CreateEnum
CREATE TYPE "SmsAutomationOutboxStatus" AS ENUM (
  'PENDING',
  'PROCESSING',
  'SENT',
  'SKIPPED',
  'FAILED',
  'CANCELLED'
);

-- CreateTable
CREATE TABLE "SmsAutomationSetting" (
    "id" TEXT NOT NULL,
    "ownerId" TEXT NOT NULL,
    "automationKey" "SmsAutomationKey" NOT NULL,
    "enabled" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SmsAutomationSetting_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SmsAutomationOutbox" (
    "id" TEXT NOT NULL,
    "ownerId" TEXT NOT NULL,
    "orderId" TEXT,
    "customerId" TEXT,
    "automationKey" "SmsAutomationKey" NOT NULL,
    "idempotencyKey" TEXT NOT NULL,
    "status" "SmsAutomationOutboxStatus" NOT NULL DEFAULT 'PENDING',
    "scheduledFor" TIMESTAMP(3),
    "attemptCount" INTEGER NOT NULL DEFAULT 0,
    "claimToken" TEXT,
    "claimedAt" TIMESTAMP(3),
    "skipReason" TEXT,
    "errorMessage" TEXT,
    "messageId" TEXT,
    "payload" JSONB,
    "practiceMode" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SmsAutomationOutbox_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "SmsAutomationSetting_ownerId_automationKey_key" ON "SmsAutomationSetting"("ownerId", "automationKey");
CREATE INDEX "SmsAutomationSetting_ownerId_idx" ON "SmsAutomationSetting"("ownerId");

CREATE UNIQUE INDEX "SmsAutomationOutbox_ownerId_idempotencyKey_key" ON "SmsAutomationOutbox"("ownerId", "idempotencyKey");
CREATE INDEX "SmsAutomationOutbox_status_scheduledFor_idx" ON "SmsAutomationOutbox"("status", "scheduledFor");
CREATE INDEX "SmsAutomationOutbox_ownerId_automationKey_status_idx" ON "SmsAutomationOutbox"("ownerId", "automationKey", "status");
CREATE INDEX "SmsAutomationOutbox_orderId_idx" ON "SmsAutomationOutbox"("orderId");
CREATE INDEX "SmsAutomationOutbox_status_claimedAt_idx" ON "SmsAutomationOutbox"("status", "claimedAt");

-- AddForeignKey
ALTER TABLE "SmsAutomationSetting" ADD CONSTRAINT "SmsAutomationSetting_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "Owner"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "SmsAutomationOutbox" ADD CONSTRAINT "SmsAutomationOutbox_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "Owner"("id") ON DELETE CASCADE ON UPDATE CASCADE;
