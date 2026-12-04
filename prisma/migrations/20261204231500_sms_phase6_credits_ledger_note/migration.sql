-- Phase 6 SMS credits (consolidated additive).
-- Only required schema change: optional admin/ops audit note on SmsCreditLedger.
-- Purchase intents intentionally omitted — Email/Social packs use ledger PI idempotency.

ALTER TABLE "SmsCreditLedger" ADD COLUMN IF NOT EXISTS "note" TEXT;
