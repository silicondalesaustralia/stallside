-- CreateEnum
CREATE TYPE "SmsDirection" AS ENUM ('OUTBOUND', 'INBOUND');

-- CreateEnum
CREATE TYPE "SmsPurpose" AS ENUM ('MARKETING', 'TRANSACTIONAL', 'SYSTEM');

-- CreateEnum
CREATE TYPE "SmsProvider" AS ENUM ('TWILIO', 'DRY_RUN');

-- AlterTable
ALTER TABLE "Customer" ADD COLUMN     "smsConsentSource" TEXT,
ADD COLUMN     "smsConsentUpdatedAt" TIMESTAMP(3),
ADD COLUMN     "smsMarketingOptIn" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "smsMarketingOptInAt" TIMESTAMP(3),
ADD COLUMN     "smsOptedOut" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "smsOptedOutAt" TIMESTAMP(3);

-- CreateTable
CREATE TABLE "SmsCreditLedger" (
    "id" TEXT NOT NULL,
    "ownerId" TEXT NOT NULL,
    "source" TEXT NOT NULL,
    "reason" TEXT NOT NULL,
    "delta" INTEGER NOT NULL,
    "periodKey" TEXT,
    "actionId" TEXT NOT NULL,
    "packId" TEXT,
    "amountCents" INTEGER,
    "currency" TEXT,
    "segments" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SmsCreditLedger_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SmsMessage" (
    "id" TEXT NOT NULL,
    "ownerId" TEXT,
    "customerId" TEXT,
    "threadId" TEXT,
    "direction" "SmsDirection" NOT NULL DEFAULT 'OUTBOUND',
    "toE164" TEXT NOT NULL,
    "fromE164" TEXT,
    "body" TEXT NOT NULL,
    "purpose" "SmsPurpose" NOT NULL DEFAULT 'MARKETING',
    "provider" "SmsProvider" NOT NULL DEFAULT 'DRY_RUN',
    "providerMessageSid" TEXT,
    "status" TEXT NOT NULL,
    "error" TEXT,
    "idempotencyKey" TEXT,
    "campaignId" TEXT,
    "segmentCount" INTEGER NOT NULL DEFAULT 1,
    "attribution" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SmsMessage_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SmsThread" (
    "id" TEXT NOT NULL,
    "ownerId" TEXT NOT NULL,
    "customerId" TEXT,
    "peerE164" TEXT NOT NULL,
    "lastMessageAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SmsThread_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "SmsCreditLedger_ownerId_periodKey_idx" ON "SmsCreditLedger"("ownerId", "periodKey");

-- CreateIndex
CREATE INDEX "SmsCreditLedger_ownerId_createdAt_idx" ON "SmsCreditLedger"("ownerId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "SmsCreditLedger_ownerId_reason_source_actionId_key" ON "SmsCreditLedger"("ownerId", "reason", "source", "actionId");

-- CreateIndex
CREATE INDEX "SmsMessage_ownerId_createdAt_idx" ON "SmsMessage"("ownerId", "createdAt");

-- CreateIndex
CREATE INDEX "SmsMessage_toE164_createdAt_idx" ON "SmsMessage"("toE164", "createdAt");

-- CreateIndex
CREATE INDEX "SmsMessage_threadId_idx" ON "SmsMessage"("threadId");

-- CreateIndex
CREATE INDEX "SmsMessage_customerId_idx" ON "SmsMessage"("customerId");

-- CreateIndex
CREATE UNIQUE INDEX "SmsMessage_ownerId_idempotencyKey_key" ON "SmsMessage"("ownerId", "idempotencyKey");

-- CreateIndex
CREATE INDEX "SmsThread_ownerId_lastMessageAt_idx" ON "SmsThread"("ownerId", "lastMessageAt");

-- CreateIndex
CREATE UNIQUE INDEX "SmsThread_ownerId_peerE164_key" ON "SmsThread"("ownerId", "peerE164");

-- CreateIndex
CREATE INDEX "Customer_ownerId_phone_idx" ON "Customer"("ownerId", "phone");

-- AddForeignKey
ALTER TABLE "SmsCreditLedger" ADD CONSTRAINT "SmsCreditLedger_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "Owner"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SmsMessage" ADD CONSTRAINT "SmsMessage_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "Owner"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SmsMessage" ADD CONSTRAINT "SmsMessage_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "Customer"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SmsMessage" ADD CONSTRAINT "SmsMessage_threadId_fkey" FOREIGN KEY ("threadId") REFERENCES "SmsThread"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SmsThread" ADD CONSTRAINT "SmsThread_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "Owner"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SmsThread" ADD CONSTRAINT "SmsThread_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "Customer"("id") ON DELETE SET NULL ON UPDATE CASCADE;
