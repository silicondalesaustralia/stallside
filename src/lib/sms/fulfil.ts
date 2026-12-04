/**
 * SMS credit pack fulfilment — mirrors Email/Social credit webhook handlers.
 * Hooks into existing platform Stripe webhook route; no separate gateway.
 * Idempotency: SmsCreditLedger actionId = PaymentIntent id (same as Email).
 */
import type Stripe from "stripe";
import { isBillingCurrency } from "@/lib/saas-pricing";
import { getStripe } from "@/lib/stripe";
import { grantSmsCreditPack } from "./ledger";
import { findSmsCreditPack } from "./packs";
import { isSmsCreditPurchaseEnabled } from "./flags";

export const SMS_CREDITS_PURPOSE = "sms_credits";

export type SmsCreditMetadata = { purpose: string; ownerId: string; packId: string };

export function smsCreditMetadata(ownerId: string, packId: string): SmsCreditMetadata {
  return { purpose: SMS_CREDITS_PURPOSE, ownerId, packId };
}

/** Adds the pack for a succeeded PaymentIntent. Safe from webhook + return page. */
export async function fulfilSmsCreditPayment(
  intent: Stripe.PaymentIntent,
  expectedOwnerId?: string,
): Promise<boolean> {
  const meta = intent.metadata ?? {};
  if (meta.purpose !== SMS_CREDITS_PURPOSE || intent.status !== "succeeded") return false;
  if (!isSmsCreditPurchaseEnabled()) {
    console.warn("[smsCredits] fulfilment skipped — SMS_CREDIT_PURCHASE_ENABLED off", intent.id);
    return false;
  }
  const pack = findSmsCreditPack(meta.packId);
  const ownerId = meta.ownerId?.trim();
  if (!pack || !ownerId) {
    console.error("[smsCredits] payment missing pack/owner metadata", intent.id);
    return false;
  }
  if (expectedOwnerId && expectedOwnerId !== ownerId) return false;
  const currency = intent.currency.toUpperCase();
  const expected = isBillingCurrency(currency) ? pack.prices[currency] : null;
  if (expected === null || intent.amount_received < expected) {
    console.error("[smsCredits] payment below pack price", {
      id: intent.id,
      amount: intent.amount_received,
      currency,
    });
    return false;
  }
  await grantSmsCreditPack({
    ownerId,
    pack,
    paymentIntentId: intent.id,
    amountCents: intent.amount_received,
    currency: intent.currency,
  });
  return true;
}

/** Platform webhook events for SMS credit packs. True when the event was an SMS credit purchase. */
export async function handleSmsCreditWebhook(event: Stripe.Event): Promise<boolean> {
  // Platform Billing only — never Connect account events.
  if (event.account) return false;
  if (event.type === "payment_intent.succeeded") {
    const intent = event.data.object;
    if (intent.metadata?.purpose !== SMS_CREDITS_PURPOSE) return false;
    await fulfilSmsCreditPayment(intent);
    return true;
  }
  if (
    event.type !== "checkout.session.completed" &&
    event.type !== "checkout.session.async_payment_succeeded"
  ) {
    return false;
  }
  const session = event.data.object;
  if (session.metadata?.purpose !== SMS_CREDITS_PURPOSE) return false;
  const intentId =
    typeof session.payment_intent === "string"
      ? session.payment_intent
      : session.payment_intent?.id;
  if (intentId && session.payment_status === "paid") {
    await fulfilSmsCreditPayment(await getStripe().paymentIntents.retrieve(intentId));
  }
  return true;
}
