/**
 * SMS commercial entitlements config (Phase 6).
 *
 * DEV PLACEHOLDERS ONLY — not final pricing or live Stripe products.
 * Override via env for empty-cell / Stripe test isolation without code changes.
 * Do not treat values as commercial commitments until Jonathan approves amounts.
 */

import { isBillingCurrency, type BillingCurrency } from "@/lib/saas-pricing";

function envInt(name: string, fallback: number): number {
  const raw = (process.env[name] ?? "").trim();
  if (!raw) return fallback;
  const n = Number.parseInt(raw, 10);
  return Number.isFinite(n) && n >= 0 ? n : fallback;
}

/** @deprecated Dev placeholder — not final Free entitlement. */
export const DEFAULT_FREE_MONTHLY_SMS = 10;
/** @deprecated Dev placeholder — not final Pro entitlement. */
export const DEFAULT_PRO_MONTHLY_SMS = 100;

/** Soft low-balance warn threshold (credits remaining). Configurable. */
export function smsLowCreditWarnThreshold(): number {
  return envInt("SMS_LOW_CREDIT_WARN_THRESHOLD", 20);
}

/** Configurable monthly included SMS by plan (placeholders until commercial GO). */
export function configuredFreeMonthlySms(): number {
  return envInt("SMS_MONTHLY_ALLOWANCE_FREE", DEFAULT_FREE_MONTHLY_SMS);
}

export function configuredProMonthlySms(): number {
  return envInt("SMS_MONTHLY_ALLOWANCE_PRO", DEFAULT_PRO_MONTHLY_SMS);
}

export type SmsPackPriceTable = Record<BillingCurrency, number>;

function priceFromEnv(
  packKey: string,
  defaults: SmsPackPriceTable,
): SmsPackPriceTable {
  const out = { ...defaults };
  for (const c of ["AUD", "USD", "GBP", "EUR"] as const) {
    const n = envInt(`SMS_PACK_${packKey}_PRICE_${c}`, defaults[c]);
    out[c] = n;
  }
  return out;
}

/**
 * Placeholder list prices in cents (platform Billing currency).
 * Env overrides: SMS_PACK_100_PRICE_AUD etc. Not live Stripe Price IDs.
 */
export function placeholderSmsPackPrices(): {
  sms_100: SmsPackPriceTable;
  sms_500: SmsPackPriceTable;
  sms_2000: SmsPackPriceTable;
} {
  return {
    // Rough ~2–3c/SMS placeholder — NOT approved commercial pricing.
    sms_100: priceFromEnv("100", { AUD: 300, USD: 200, GBP: 200, EUR: 200 }),
    sms_500: priceFromEnv("500", { AUD: 1200, USD: 800, GBP: 700, EUR: 800 }),
    sms_2000: priceFromEnv("2000", { AUD: 4000, USD: 2800, GBP: 2400, EUR: 2800 }),
  };
}

export function creditCurrency(value: string | null | undefined): BillingCurrency {
  const code = (value ?? "").trim().toUpperCase();
  return isBillingCurrency(code) ? code : "AUD";
}
