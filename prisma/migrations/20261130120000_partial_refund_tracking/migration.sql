-- Track which lines and how much shipping have already been refunded (Shopify-style partials).
ALTER TABLE "Order" ADD COLUMN "refundedShippingCents" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "OrderItem" ADD COLUMN "refundedQuantity" INTEGER NOT NULL DEFAULT 0;
