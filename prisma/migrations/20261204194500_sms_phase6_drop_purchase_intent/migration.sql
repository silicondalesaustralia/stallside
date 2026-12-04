-- Phase 6 billing reuse: drop SmsCreditPurchase intent table.
-- Email/Social credit packs idempotize via ledger actionId = Stripe PaymentIntent id;
-- a parallel purchase-intent table duplicated platform billing fulfilment.

DROP TABLE IF EXISTS "SmsCreditPurchase";
