-- CreateEnum
CREATE TYPE "SmsCampaignStatus" AS ENUM ('DRAFT', 'SCHEDULED', 'PROCESSING', 'COMPLETED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "SmsCampaignRecipientStatus" AS ENUM ('PENDING', 'SENT', 'FAILED', 'SKIPPED', 'CANCELLED');

-- CreateTable
CREATE TABLE "SmsCampaign" (
    "id" TEXT NOT NULL,
    "ownerId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "status" "SmsCampaignStatus" NOT NULL DEFAULT 'DRAFT',
    "body" TEXT NOT NULL,
    "bodyTemplateSnapshot" TEXT,
    "audienceType" TEXT NOT NULL DEFAULT 'all_marketing',
    "audienceRefId" TEXT,
    "audienceCustomerIds" JSONB,
    "templateId" TEXT,
    "scheduledAt" TIMESTAMP(3),
    "approvedAt" TIMESTAMP(3),
    "approvedCreditEstimate" INTEGER,
    "recipientCount" INTEGER NOT NULL DEFAULT 0,
    "estimatedCredits" INTEGER NOT NULL DEFAULT 0,
    "actualCredits" INTEGER NOT NULL DEFAULT 0,
    "sentCount" INTEGER NOT NULL DEFAULT 0,
    "failedCount" INTEGER NOT NULL DEFAULT 0,
    "skippedCount" INTEGER NOT NULL DEFAULT 0,
    "practiceMode" BOOLEAN NOT NULL DEFAULT true,
    "dispatchToken" TEXT,
    "dispatchStartedAt" TIMESTAMP(3),
    "cancelledAt" TIMESTAMP(3),
    "completedAt" TIMESTAMP(3),
    "hiddenAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SmsCampaign_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SmsCampaignRecipient" (
    "id" TEXT NOT NULL,
    "campaignId" TEXT NOT NULL,
    "customerId" TEXT NOT NULL,
    "toE164" TEXT NOT NULL,
    "firstName" TEXT,
    "status" "SmsCampaignRecipientStatus" NOT NULL DEFAULT 'PENDING',
    "estimatedSegments" INTEGER NOT NULL DEFAULT 1,
    "actualSegments" INTEGER,
    "messageId" TEXT,
    "skipReason" TEXT,
    "errorMessage" TEXT,
    "sentAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SmsCampaignRecipient_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SmsMarketingTemplate" (
    "id" TEXT NOT NULL,
    "ownerId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SmsMarketingTemplate_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "SmsCampaign_dispatchToken_key" ON "SmsCampaign"("dispatchToken");

-- CreateIndex
CREATE INDEX "SmsCampaign_ownerId_status_idx" ON "SmsCampaign"("ownerId", "status");

-- CreateIndex
CREATE INDEX "SmsCampaign_ownerId_hiddenAt_idx" ON "SmsCampaign"("ownerId", "hiddenAt");

-- CreateIndex
CREATE INDEX "SmsCampaign_status_scheduledAt_idx" ON "SmsCampaign"("status", "scheduledAt");

-- CreateIndex
CREATE INDEX "SmsCampaignRecipient_campaignId_status_idx" ON "SmsCampaignRecipient"("campaignId", "status");

-- CreateIndex
CREATE INDEX "SmsCampaignRecipient_customerId_idx" ON "SmsCampaignRecipient"("customerId");

-- CreateIndex
CREATE UNIQUE INDEX "SmsCampaignRecipient_campaignId_customerId_key" ON "SmsCampaignRecipient"("campaignId", "customerId");

-- CreateIndex
CREATE UNIQUE INDEX "SmsCampaignRecipient_campaignId_toE164_key" ON "SmsCampaignRecipient"("campaignId", "toE164");

-- CreateIndex
CREATE INDEX "SmsMarketingTemplate_ownerId_updatedAt_idx" ON "SmsMarketingTemplate"("ownerId", "updatedAt");

-- AddForeignKey
ALTER TABLE "SmsCampaign" ADD CONSTRAINT "SmsCampaign_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "Owner"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SmsCampaign" ADD CONSTRAINT "SmsCampaign_templateId_fkey" FOREIGN KEY ("templateId") REFERENCES "SmsMarketingTemplate"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SmsCampaignRecipient" ADD CONSTRAINT "SmsCampaignRecipient_campaignId_fkey" FOREIGN KEY ("campaignId") REFERENCES "SmsCampaign"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SmsCampaignRecipient" ADD CONSTRAINT "SmsCampaignRecipient_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "Customer"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SmsMarketingTemplate" ADD CONSTRAINT "SmsMarketingTemplate_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "Owner"("id") ON DELETE CASCADE ON UPDATE CASCADE;
