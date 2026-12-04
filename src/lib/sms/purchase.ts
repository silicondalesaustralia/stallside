/**
 * SMS credit pack purchase — mirrors Email/Social platform Billing add-ons.
 * Reuses getStripe, ensureStripeCustomerForOwner, findSavedCard, PurchaseOwner/Result.
 * SMS-only: purpose metadata, pack catalogue, SMS_CREDIT_PURCHASE_ENABLED gate.
 */
import Stripe from "stripe";
import { appBaseUrl, getStripe } from "@/lib/stripe";
import { ensureStripeCustomerForOwner } from "@/lib/domains/stripe-customer";
import { findSavedCard } from "@/lib/socialCredits/stripeSavedCard";
import type { PurchaseOwner, PurchaseResult } from "@/lib/socialCredits/purchase";
import { isSmsCreditPurchaseEnabled } from "./flags";
import { smsCreditMetadata, fulfilSmsCreditPayment } from "./fulfil";
import { smsCreditPackName, type SmsCreditPack } from "./packs";

export const SMS_CREDITS_PATH = "/dashboard/communication?tab=sms&sms=credits";

export class SmsCreditPurchaseDisabledError extends Error {
  constructor() {
    super("SMS credit purchasing is disabled until commercial approval.");
    this.name = "SmsCreditPurchaseDisabledError";
  }
}

const description = (pack: SmsCreditPack) => `Vendl SMS: ${smsCreditPackName(pack)}`;

/** Off-session charge on the saved card. Null when there's no card or it needs the owner. */
async function chargeSavedCard(owner: PurchaseOwner, pack: SmsCreditPack, requestId: string) {
  const card = await findSavedCard(owner.stripeCustomerId, owner.stripeSubscriptionId);
  if (!card || !owner.stripeCustomerId) return null;
  try {
    const intent = await getStripe().paymentIntents.create(
      {
        amount: pack.prices[owner.currency],
        currency: owner.currency.toLowerCase(),
        customer: owner.stripeCustomerId,
        payment_method: card.paymentMethodId,
        off_session: true,
        confirm: true,
        description: description(pack),
        metadata: smsCreditMetadata(owner.id, pack.id),
      },
      { idempotencyKey: `sms-credits:${owner.id}:${requestId}` },
    );
    return intent.status === "succeeded" || intent.status === "processing" ? intent : null;
  } catch (err) {
    if (err instanceof Stripe.errors.StripeCardError) {
      console.warn("[smsCredits] saved card charge needs the owner", err.code);
      return null;
    }
    throw err;
  }
}

async function startCheckout(owner: PurchaseOwner, pack: SmsCreditPack): Promise<string> {
  const customerId = await ensureStripeCustomerForOwner({
    ownerId: owner.id,
    existingCustomerId: owner.stripeCustomerId,
    email: owner.email,
    name: owner.name,
  });
  const base = appBaseUrl();
  const metadata = smsCreditMetadata(owner.id, pack.id);
  const session = await getStripe().checkout.sessions.create({
    mode: "payment",
    customer: customerId,
    line_items: [
      {
        quantity: 1,
        price_data: {
          currency: owner.currency.toLowerCase(),
          unit_amount: pack.prices[owner.currency],
          product_data: {
            name: description(pack),
            description: "Purchased SMS credits carry forward. Placeholder pricing — not final.",
          },
        },
      },
    ],
    payment_intent_data: { metadata, setup_future_usage: "off_session" },
    metadata,
    success_url: `${base}${SMS_CREDITS_PATH}&session_id={CHECKOUT_SESSION_ID}`,
    cancel_url: `${base}${SMS_CREDITS_PATH}&cancelled=1`,
  });
  if (!session.url) throw new Error("Stripe did not return a checkout link");
  return session.url;
}

/**
 * One click on the saved card when possible, otherwise Stripe Checkout.
 * Hard-gated by SMS_CREDIT_PURCHASE_ENABLED (default OFF).
 * Uses Vendl platform Billing customer — never Connect seller accounts.
 */
export async function purchaseSmsCreditPack(
  owner: PurchaseOwner,
  pack: SmsCreditPack,
  requestId: string,
): Promise<PurchaseResult> {
  if (!isSmsCreditPurchaseEnabled()) {
    throw new SmsCreditPurchaseDisabledError();
  }
  const intent = await chargeSavedCard(owner, pack, requestId);
  if (intent?.status === "processing") return { status: "pending" };
  if (intent) {
    if (await fulfilSmsCreditPayment(intent, owner.id)) return { status: "paid" };
    throw new Error(`Payment ${intent.id} succeeded but SMS credits were not granted`);
  }
  return { status: "checkout", url: await startCheckout(owner, pack) };
}

/** Return-from-Checkout: add the credits now rather than waiting for the webhook. */
export async function confirmSmsCreditCheckout(
  ownerId: string,
  sessionId: string,
): Promise<boolean> {
  if (!isSmsCreditPurchaseEnabled()) return false;
  const session = await getStripe().checkout.sessions.retrieve(sessionId, {
    expand: ["payment_intent"],
  });
  const intent = session.payment_intent;
  if (session.metadata?.ownerId !== ownerId || !intent || typeof intent === "string") {
    return false;
  }
  return fulfilSmsCreditPayment(intent, ownerId);
}
