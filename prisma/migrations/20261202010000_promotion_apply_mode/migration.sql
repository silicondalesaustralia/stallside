-- CreateEnum
CREATE TYPE "PromotionApplyMode" AS ENUM ('CODE', 'AUTOMATIC');

-- AlterTable
ALTER TABLE "Promotion" ADD COLUMN "applyMode" "PromotionApplyMode" NOT NULL DEFAULT 'CODE';
