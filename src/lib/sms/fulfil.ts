import type Stripe from "stripe";
import { isBillingCurrency } from "@/lib/saas-pricing";
import { getStripe } from "@/lib/stripe";
import { prisma } from "@/lib/prisma";
import { grantSmsCreditPack, reverseSmsCreditPurchase } from "./ledger";
import { findSmsCreditPack } from "./packs";
import { isSmsCreditPurchaseEnabled } from "./flags";

export const SMS_CREDITS_PURPOSE = "sms_credits";

export type SmsCreditMetadata = { purpose: string; ownerId: string; packId: string };

export function smsCreditMetadata(ownerId: string, packId: string): SmsCreditMetadata {
  return { purpose: SMS_CREDITS_PURPOSE, ownerId, packId };
}

function isSmsCreditMeta(meta: Stripe.Metadata | null | undefined): meta is Stripe.Metadata {
  return meta?.purpose === SMS_CREDITS_PURPOSE;
}

/** Adds the pack for a succeeded PaymentIntent. Safe from webhook + return page. */
export async function fulfilSmsCreditPayment(
  intent: Stripe.PaymentIntent,
  expectedOwnerId?: string,
): Promise<boolean> {
  const meta = intent.metadata ?? {};
  if (!isSmsCreditMeta(meta) || intent.status !== "succeeded") return false;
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

  await prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM "Owner" WHERE id = ${ownerId} FOR UPDATE`;
    const existing = await tx.smsCreditPurchase.findFirst({
      where: { stripePaymentIntentId: intent.id },
    });
    if (existing?.status === "FULFILLED") return;

    if (existing) {
      await tx.smsCreditPurchase.update({
        where: { id: existing.id },
        data: {
          status: "FULFILLED",
          fulfilledAt: new Date(),
          amountCents: intent.amount_received,
          currency: intent.currency,
          errorMessage: null,
        },
      });
    } else {
      await tx.smsCreditPurchase.create({
        data: {
          ownerId,
          packId: pack.id,
          credits: pack.credits,
          amountCents: intent.amount_received,
          currency: intent.currency,
          status: "FULFILLED",
          stripePaymentIntentId: intent.id,
          requestId: `pi:${intent.id}`,
          fulfilledAt: new Date(),
        },
      });
    }

    await grantSmsCreditPack({
      ownerId,
      pack,
      paymentIntentId: intent.id,
      amountCents: intent.amount_received,
      currency: intent.currency,
      db: tx,
    });
  });

  return true;
}

async function markPurchaseFailed(intent: Stripe.PaymentIntent, message: string) {
  const meta = intent.metadata ?? {};
  if (!isSmsCreditMeta(meta)) return;
  const ownerId = meta.ownerId?.trim();
  if (!ownerId) return;
  await prisma.smsCreditPurchase.updateMany({
    where: {
      OR: [{ stripePaymentIntentId: intent.id }, { ownerId, packId: meta.packId, status: "PENDING" }],
    },
    data: { status: "FAILED", errorMessage: message.slice(0, 500) },
  });
}

async function handleChargeRefunded(charge: Stripe.Charge): Promise<boolean> {
  const intentId =
    typeof charge.payment_intent === "string"
      ? charge.payment_intent
      : charge.payment_intent?.id;
  if (!intentId) return false;
  const purchase = await prisma.smsCreditPurchase.findFirst({
    where: { stripePaymentIntentId: intentId },
  });
  if (!purchase) {
    // May still be an SMS credit PI without a purchase row (legacy path).
    const intent = await getStripe().paymentIntents.retrieve(intentId);
    if (!isSmsCreditMeta(intent.metadata)) return false;
    const pack = findSmsCreditPack(intent.metadata.packId);
    const ownerId = intent.metadata.ownerId?.trim();
    if (!pack || !ownerId) return true;
    await reverseSmsCreditPurchase({
      ownerId,
      paymentIntentId: intentId,
      packCredits: pack.credits,
      source: "purchase_refund",
      note: "stripe_charge_refunded",
    });
    return true;
  }
  await reverseSmsCreditPurchase({
    ownerId: purchase.ownerId,
    paymentIntentId: intentId,
    packCredits: purchase.credits,
    source: "purchase_refund",
    note: "stripe_charge_refunded",
  });
  await prisma.smsCreditPurchase.update({
    where: { id: purchase.id },
    data: { status: "REFUNDED", refundedAt: new Date() },
  });
  return true;
}

async function handleChargeDispute(charge: Stripe.Charge): Promise<boolean> {
  const intentId =
    typeof charge.payment_intent === "string"
      ? charge.payment_intent
      : charge.payment_intent?.id;
  if (!intentId) return false;
  const purchase = await prisma.smsCreditPurchase.findFirst({
    where: { stripePaymentIntentId: intentId },
  });
  if (!purchase) {
    const intent = await getStripe().paymentIntents.retrieve(intentId);
    if (!isSmsCreditMeta(intent.metadata)) return false;
    const pack = findSmsCreditPack(intent.metadata.packId);
    const ownerId = intent.metadata.ownerId?.trim();
    if (!pack || !ownerId) return true;
    await reverseSmsCreditPurchase({
      ownerId,
      paymentIntentId: intentId,
      packCredits: pack.credits,
      source: "chargeback",
      note: "stripe_dispute",
    });
    return true;
  }
  await reverseSmsCreditPurchase({
    ownerId: purchase.ownerId,
    paymentIntentId: intentId,
    packCredits: purchase.credits,
    source: "chargeback",
    note: "stripe_dispute",
  });
  await prisma.smsCreditPurchase.update({
    where: { id: purchase.id },
    data: { status: "CHARGEBACK", refundedAt: new Date() },
  });
  return true;
}

/** Platform webhook events for SMS credit packs. True when the event was an SMS credit purchase. */
export async function handleSmsCreditWebhook(event: Stripe.Event): Promise<boolean> {
  // Platform Billing only — never Connect account events.
  if (event.account) return false;

  if (event.type === "payment_intent.succeeded") {
    const intent = event.data.object;
    if (!isSmsCreditMeta(intent.metadata)) return false;
    await fulfilSmsCreditPayment(intent);
    return true;
  }

  if (event.type === "payment_intent.payment_failed") {
    const intent = event.data.object;
    if (!isSmsCreditMeta(intent.metadata)) return false;
    await markPurchaseFailed(intent, intent.last_payment_error?.message ?? "payment_failed");
    return true;
  }

  if (
    event.type === "checkout.session.completed" ||
    event.type === "checkout.session.async_payment_succeeded"
  ) {
    const session = event.data.object;
    if (!isSmsCreditMeta(session.metadata)) return false;
    const intentId =
      typeof session.payment_intent === "string"
        ? session.payment_intent
        : session.payment_intent?.id;
    if (intentId && session.payment_status === "paid") {
      const intent = await getStripe().paymentIntents.retrieve(intentId);
      if (session.id) {
        await prisma.smsCreditPurchase.updateMany({
          where: {
            ownerId: session.metadata!.ownerId,
            OR: [
              { stripeCheckoutSessionId: session.id },
              { stripePaymentIntentId: intentId },
              { status: "PENDING", packId: session.metadata!.packId },
            ],
          },
          data: {
            stripeCheckoutSessionId: session.id,
            stripePaymentIntentId: intentId,
          },
        });
      }
      await fulfilSmsCreditPayment(intent);
    }
    return true;
  }

  if (event.type === "checkout.session.async_payment_failed") {
    const session = event.data.object;
    if (!isSmsCreditMeta(session.metadata)) return false;
    await prisma.smsCreditPurchase.updateMany({
      where: {
        ownerId: session.metadata.ownerId,
        status: "PENDING",
        packId: session.metadata.packId,
      },
      data: { status: "FAILED", errorMessage: "async_payment_failed" },
    });
    return true;
  }

  if (event.type === "charge.refunded") {
    return handleChargeRefunded(event.data.object);
  }

  if (event.type === "charge.dispute.created") {
    return handleChargeDispute(event.data.object);
  }

  return false;
}
