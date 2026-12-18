import type { BillingCurrency } from "@/lib/saas-pricing";
import { squareRegionForCurrency } from "@/lib/square/region";

/**
 * Whether billing/pricing copy should mention Square for this currency.
 * Client-safe (no Square secrets / node:module). AU only until US Square goes live.
 */
export function squareInBillingCopy(currency: BillingCurrency | string): boolean {
  return squareRegionForCurrency(currency) === "AU";
}

export function freeCardRailsLabel(currency: BillingCurrency): string {
  return squareInBillingCopy(currency) ? "Stripe and Square" : "Stripe";
}

export function proCardRailsLabel(currency: BillingCurrency): string {
  return squareInBillingCopy(currency)
    ? "Stripe, Square and PayPal"
    : "Stripe and PayPal";
}
