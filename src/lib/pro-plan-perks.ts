import { squareEligibleBillingCurrency } from "@/lib/commerce/payment-rail";
import type { BillingCurrency } from "@/lib/saas-pricing";

const BASE_PRO_PERKS = [
  "Your own website: Web Studio, pages, blog and your own domain",
  "Tags & Pixels, product reviews and URL redirects",
  "Cart upsell rules and shipping rates",
  "Production: batches, recipes & costing, AI invoice scanning, profit & loss",
  "Calendar with Google Calendar sync, more QR codes and data import",
  "The Vendl app for iPhone and Android",
  "5 design + 5 video clip social credits every month (coming soon)",
  "50% lifetime commission on businesses you refer",
] as const;

/** Short Pro perks for pricing cards; payment lines follow the billing currency. */
export function proPlanPerks(currency: BillingCurrency): string[] {
  const checkout = squareEligibleBillingCurrency(currency)
    ? "Stripe, Square and PayPal checkout"
    : "Stripe and PayPal checkout";
  return [
    "No Vendl fee on card, Tap & Go and pay-later payments",
    checkout,
    ...BASE_PRO_PERKS,
  ];
}

/** @deprecated Prefer proPlanPerks(currency). Defaults to Australia (Stripe + Square + PayPal). */
export const PRO_PLAN_PERKS = proPlanPerks("AUD");
