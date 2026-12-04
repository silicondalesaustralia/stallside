-- AlterEnum
ALTER TYPE "SmsCampaignStatus" ADD VALUE IF NOT EXISTS 'PREPARING';

-- AlterEnum
ALTER TYPE "SmsCampaignRecipientStatus" ADD VALUE IF NOT EXISTS 'SENDING';

-- AlterTable SmsCampaign
ALTER TABLE "SmsCampaign" ADD COLUMN IF NOT EXISTS "businessNameSnapshot" TEXT;
ALTER TABLE "SmsCampaign" ADD COLUMN IF NOT EXISTS "scheduledTimezone" TEXT;
ALTER TABLE "SmsCampaign" ADD COLUMN IF NOT EXISTS "snapshotReadyAt" TIMESTAMP(3);
ALTER TABLE "SmsCampaign" ADD COLUMN IF NOT EXISTS "reconfirmRequired" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable SmsCampaignRecipient
ALTER TABLE "SmsCampaignRecipient" ADD COLUMN IF NOT EXISTS "claimToken" TEXT;
ALTER TABLE "SmsCampaignRecipient" ADD COLUMN IF NOT EXISTS "claimedAt" TIMESTAMP(3);

-- CreateIndex
CREATE INDEX IF NOT EXISTS "SmsCampaign_status_snapshotReadyAt_idx" ON "SmsCampaign"("status", "snapshotReadyAt");
CREATE INDEX IF NOT EXISTS "SmsCampaignRecipient_status_claimedAt_idx" ON "SmsCampaignRecipient"("status", "claimedAt");
