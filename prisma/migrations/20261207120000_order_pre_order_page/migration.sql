-- AlterTable
ALTER TABLE "Order" ADD COLUMN "preOrderPageId" TEXT;

-- CreateIndex
CREATE INDEX "Order_preOrderPageId_idx" ON "Order"("preOrderPageId");

-- AddForeignKey
ALTER TABLE "Order" ADD CONSTRAINT "Order_preOrderPageId_fkey" FOREIGN KEY ("preOrderPageId") REFERENCES "PreOrderPage"("id") ON DELETE SET NULL ON UPDATE CASCADE;
