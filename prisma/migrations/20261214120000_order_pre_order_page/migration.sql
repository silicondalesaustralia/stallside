-- Link orders back to the pre-order page they were placed from (when known).
ALTER TABLE "Order" ADD COLUMN IF NOT EXISTS "preOrderPageId" TEXT;

CREATE INDEX IF NOT EXISTS "Order_preOrderPageId_idx" ON "Order"("preOrderPageId");

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'Order_preOrderPageId_fkey'
  ) THEN
    ALTER TABLE "Order"
      ADD CONSTRAINT "Order_preOrderPageId_fkey"
      FOREIGN KEY ("preOrderPageId") REFERENCES "PreOrderPage"("id")
      ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END $$;
