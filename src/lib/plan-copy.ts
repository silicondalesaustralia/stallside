import type { PaymentBrand } from "@/components/PaymentBrandIcon";
import { squareEligibleBillingCurrency } from "@/lib/commerce/payment-rail";
import { stripeCheckoutBrandsForCurrency } from "@/lib/payment-brand-assets";
import type { BillingCurrency } from "@/lib/saas-pricing";
import { sharedPlanFeatures } from "@/lib/shared-plan-features";

export {
  sharedPaymentFeatures,
  sharedPlanFeatures,
  sharedNonPaymentFeatures,
  REGIONAL_PAYMENTS_SUMMARY,
  SHARED_PAYMENT_FEATURES,
} from "@/lib/shared-plan-features";

export function cashPaymentBrands(currency: BillingCurrency): PaymentBrand[] {
  return currency === "AUD" ? ["cash", "payid"] : ["cash"];
}

export function cardPaymentBrands(currency: BillingCurrency): PaymentBrand[] {
  return currency === "AUD"
    ? ["cash", "payid", ...stripeCheckoutBrandsForCurrency("AUD")]
    : ["cash", ...stripeCheckoutBrandsForCurrency(currency)];
}

/** Card rails available on Free for this billing currency (Square only where eligible). */
export function freeCardRailsLabel(currency: BillingCurrency): string {
  return squareEligibleBillingCurrency(currency) ? "Stripe and Square" : "Stripe";
}

/** Card rails available on Pro for this billing currency. */
export function proCardRailsLabel(currency: BillingCurrency): string {
  return squareEligibleBillingCurrency(currency)
    ? "Stripe, Square and PayPal"
    : "Stripe and PayPal";
}

/** Free plan fee note (card / Tap & Go only). */
export function freePlanFeeBlurb(currency: BillingCurrency = "AUD"): string {
  const rails = freeCardRailsLabel(currency);
  return `A 2.5% Vendl fee applies to card, wallets and pay-later payments (${rails}). Standard processing fees apply separately. Cash and local bank payments remain free.`;
}

/** @deprecated Prefer freePlanFeeBlurb(currency). Defaults to Australia. */
export const FREE_PLAN_FEE_BLURB = freePlanFeeBlurb("AUD");

/** Absorb vs pass-on - Free only (Pro has no Vendl fee). */
export const FREE_PLAN_PASS_FEE_FEATURE =
  "Absorb the Vendl fee or pass it on to customers at checkout from Payments → Stripe (outside Australia, where card surcharges aren't allowed)";

/** Free ($0/mo) blurb. */
export function cashPlanBlurb(currency: BillingCurrency = "AUD"): string {
  const rails = freeCardRailsLabel(currency);
  return `Everything you need to sell, with no monthly fee. A 2.5% Vendl fee applies to card, Tap & Go and pay-later (${rails}); cash and local bank payments stay free. Outside Australia you can absorb or pass on that fee.`;
}

export function cashPlanExtraBlurb(_currency?: BillingCurrency): string | null {
  return "Local bank methods by region: PayID & PayTo (Australia), Pay by Bank (UK & Europe), Cash App (US).";
}

/** @deprecated Prefer freePlanFeeBlurb(currency) / STARTER_PLAN_BLURB. */
export const FREE_TRIAL_BLURB = freePlanFeeBlurb("AUD");

export const STARTER_PLAN_BLURB =
  "Everything you need to sell, with no monthly fee.";

export const CARD_PLAN_BLURB =
  "Remove the Vendl transaction fee and pay one predictable monthly price. No Vendl fee on any sale, however much you sell.";

export const CARD_PLAN_RESTOCK_BLURB =
  "Notify customers by email when you restock - they opt in after checkout; you never see their addresses.";

export const CARD_PLAN_HARDWARE_BLURB =
  "No terminal. No hardware. No Vendl cut on card sales.";

export const CARD_PLAN_BILLING_BLURB =
  "Paid directly to your connected payment account. Standard provider processing fees still apply.";

/** Free fee/payment bullets for pricing cards — Square only when that currency supports it. */
export function starterPlanFeatures(
  currency: BillingCurrency = "AUD",
): readonly string[] {
  const rails = freeCardRailsLabel(currency);
  return [
    "Cash at the stand - customer self-confirms",
    "Local bank methods by region: PayID & PayTo (Australia), Pay by Bank (UK & Europe), Cash App (US)",
    "Tap & Go - card, Apple Pay and Google Pay",
    "Pay-later payments where supported",
    `2.5% Vendl fee on successful card, Tap & Go and pay-later payments (${rails})`,
    "Standard processing fees apply separately",
    "Stripe payouts weekly (Mondays)",
    FREE_PLAN_PASS_FEE_FEATURE,
  ];
}

/** @deprecated Prefer sharedPlanFeatures(currency). Default Australia. */
export const SHARED_PLAN_FEATURES = sharedPlanFeatures("AUD");

/** @deprecated Prefer sharedPlanFeatures for marketing. */
export const CARD_PLAN_FEATURES = [
  "Pre-orders - customers pay to reserve, with an order-by deadline and collection day",
  "Shopper subscriptions - weekly, fortnightly, or monthly recurring boxes",
  "Cart upsells, pre-order add-ons, and discount codes",
  "Volume and bundle pricing (e.g. 2 for $9)",
  "Product options / variants - up to 3 groups with 12 choices each",
  "Collections - track paid pre-orders by day and mark Ready, then Collected",
  "Buyer details on pre-order - name, email, optional phone, plus a confirmation email",
  "Message customers from Collections or Orders (compose subject and body in Vendl)",
  "Optional exact pre-order slots and “Only N left” scarcity on your stall",
  "Product freshness notes and provenance lines",
  "Stand branding - your logo and colours on the stall and QR poster",
  "Social links - Instagram, Facebook, TikTok, YouTube, or your website on the stall",
] as const;

/** Default list (Australia) for static marketing columns. */
export const STARTER_PLAN_FEATURES = starterPlanFeatures("AUD");

/** Aliases for Free / Pro naming. */
export const FREE_PLAN_BLURB = STARTER_PLAN_BLURB;
export const freePlanFeatures = starterPlanFeatures;
export const FREE_PLAN_FEATURES = STARTER_PLAN_FEATURES;
export const PRO_PLAN_BLURB = CARD_PLAN_BLURB;
export const PRO_PLAN_FEATURES = CARD_PLAN_FEATURES;
