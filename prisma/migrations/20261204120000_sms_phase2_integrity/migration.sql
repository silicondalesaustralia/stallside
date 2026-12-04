-- Phase 2 integrity: unique Twilio MessageSid + webhook idempotency.
-- Apply on empty-cell only until Jonathan approves shared beta migrate.

-- CreateTable
CREATE TABLE "SmsWebhookEvent" (
    "id" TEXT NOT NULL,
    "providerMessageSid" TEXT NOT NULL,
    "eventKind" TEXT NOT NULL,
    "accountSid" TEXT,
    "toE164" TEXT,
    "fromE164" TEXT,
    "optOutType" TEXT,
    "processed" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SmsWebhookEvent_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "SmsWebhookEvent_createdAt_idx" ON "SmsWebhookEvent"("createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "SmsWebhookEvent_providerMessageSid_eventKind_key" ON "SmsWebhookEvent"("providerMessageSid", "eventKind");

-- CreateIndex
CREATE UNIQUE INDEX "SmsMessage_providerMessageSid_key" ON "SmsMessage"("providerMessageSid");
