-- Phase 6 SMS credits / billing architecture (additive).
-- Supports admin audit notes and purchase intent tracking for idempotent Stripe fulfil.

-- AlterTable
ALTER TABLE "SmsCreditLedger" ADD COLUMN IF NOT EXISTS "note" TEXT;

-- CreateTable
CREATE TABLE IF NOT EXISTS "SmsCreditPurchase" (
    "id" TEXT NOT NULL,
    "ownerId" TEXT NOT NULL,
    "packId" TEXT NOT NULL,
    "credits" INTEGER NOT NULL,
    "amountCents" INTEGER NOT NULL,
    "currency" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "stripeCheckoutSessionId" TEXT,
    "stripePaymentIntentId" TEXT,
    "requestId" TEXT NOT NULL,
    "fulfilledAt" TIMESTAMP(3),
    "refundedAt" TIMESTAMP(3),
    "errorMessage" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SmsCreditPurchase_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX IF NOT EXISTS "SmsCreditPurchase_ownerId_requestId_key" ON "SmsCreditPurchase"("ownerId", "requestId");
CREATE UNIQUE INDEX IF NOT EXISTS "SmsCreditPurchase_stripePaymentIntentId_key" ON "SmsCreditPurchase"("stripePaymentIntentId");
CREATE INDEX IF NOT EXISTS "SmsCreditPurchase_ownerId_createdAt_idx" ON "SmsCreditPurchase"("ownerId", "createdAt");
CREATE INDEX IF NOT EXISTS "SmsCreditPurchase_status_idx" ON "SmsCreditPurchase"("status");

-- AddForeignKey
DO $$ BEGIN
  ALTER TABLE "SmsCreditPurchase" ADD CONSTRAINT "SmsCreditPurchase_ownerId_fkey"
    FOREIGN KEY ("ownerId") REFERENCES "Owner"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
