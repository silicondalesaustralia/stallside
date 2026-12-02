-- AlterTable
ALTER TABLE "Campaign" ADD COLUMN "scheduledAt" TIMESTAMP(3);

-- CreateTable
CREATE TABLE "EmailCreditLedger" (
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
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "EmailCreditLedger_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "EmailCreditLedger_ownerId_periodKey_idx" ON "EmailCreditLedger"("ownerId", "periodKey");

-- CreateIndex
CREATE UNIQUE INDEX "EmailCreditLedger_ownerId_reason_source_actionId_key" ON "EmailCreditLedger"("ownerId", "reason", "source", "actionId");

-- CreateIndex
CREATE INDEX "Campaign_status_scheduledAt_idx" ON "Campaign"("status", "scheduledAt");

-- AddForeignKey
ALTER TABLE "EmailCreditLedger" ADD CONSTRAINT "EmailCreditLedger_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "Owner"("id") ON DELETE CASCADE ON UPDATE CASCADE;
