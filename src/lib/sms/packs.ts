/**
 * SMS credit allowances / pack catalogue.
 *
 * DEV PLACEHOLDERS ONLY — not final entitlements or pricing.
 * Do not treat Free/Pro allowances or pack sizes as commercial commitments.
 * Amounts come from `commercial-config` (env-overridable) until product GO.
 */

import type { BillingCurrency } from "@/lib/saas-pricing";
import {
  configuredFreeMonthlySms,
  configuredProMonthlySms,
  placeholderSmsPackPrices,
} from "./commercial-config";

/** @deprecated Prefer configuredFreeMonthlySms — kept for older imports. */
export const FREE_MONTHLY_SMS = configuredFreeMonthlySms();
/** @deprecated Prefer configuredProMonthlySms — kept for older imports. */
export const PRO_MONTHLY_SMS = configuredProMonthlySms();

export type SmsCreditPack = {
  id: string;
  credits: number;
  /** Placeholder list prices in cents by billing currency — not live Stripe products. */
  prices: Record<BillingCurrency, number>;
};

/**
 * Pack catalogue stubs — schema supports packId; purchase path gated OFF.
 * DEV PLACEHOLDERS ONLY — sizes/prices are not final commercial pricing.
 */
export function smsCreditPacks(): readonly SmsCreditPack[] {
  const prices = placeholderSmsPackPrices();
  return [
    { id: "sms_100", credits: 100, prices: prices.sms_100 },
    { id: "sms_500", credits: 500, prices: prices.sms_500 },
    { id: "sms_2000", credits: 2000, prices: prices.sms_2000 },
  ];
}

/** Snapshot for UI / tests — same as smsCreditPacks(). */
export const SMS_CREDIT_PACKS: readonly SmsCreditPack[] = smsCreditPacks();

/** Dev-placeholder monthly allowance (not final entitlements). */
export function monthlySmsAllowance(isPro: boolean): number {
  return isPro ? configuredProMonthlySms() : configuredFreeMonthlySms();
}

export function findSmsCreditPack(id: unknown): SmsCreditPack | null {
  if (typeof id !== "string") return null;
  return smsCreditPacks().find((p) => p.id === id) ?? null;
}

export function smsCreditPackName(pack: SmsCreditPack): string {
  return `${pack.credits.toLocaleString("en-AU")} SMS credits`;
}

const SYMBOLS: Record<BillingCurrency, string> = {
  AUD: "A$",
  USD: "US$",
  GBP: "£",
  EUR: "€",
};

export function formatSmsPackPrice(pack: SmsCreditPack, currency: BillingCurrency): string {
  const cents = pack.prices[currency];
  return `${SYMBOLS[currency]}${(cents / 100).toFixed(cents % 100 === 0 ? 0 : 2)}`;
}

/** Adelaide calendar month key (matches email credits). */
export function smsCreditPeriodKey(date = new Date()): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Australia/Adelaide",
    year: "numeric",
    month: "2-digit",
  }).formatToParts(date);
  const y = parts.find((p) => p.type === "year")?.value;
  const m = parts.find((p) => p.type === "month")?.value;
  return `${y}-${m}`;
}

/**
 * Next allowance reset instant: start of next Adelaide calendar month (UTC Date).
 * Included monthly credits reset each billing period; purchased credits carry forward.
 */
export function nextSmsAllowanceResetAt(from = new Date()): Date {
  const key = smsCreditPeriodKey(from);
  const [yStr, mStr] = key.split("-");
  const y = Number(yStr);
  const m = Number(mStr);
  // Adelaide midnight on the 1st of next month ≈ find UTC that formats as that day.
  // Use noon UTC on the 1st as a stable anchor then walk back to period boundary display.
  const nextMonth = m === 12 ? 1 : m + 1;
  const nextYear = m === 12 ? y + 1 : y;
  // Approximate: Adelaide is UTC+9:30 / +10:30 — midnight Adelaide on 1st is prior UTC evening.
  // For UI "resets on 1 May" we expose the calendar date in Adelaide; Date is start-of-day Adelaide.
  const probe = new Date(Date.UTC(nextYear, nextMonth - 1, 1, 14, 0, 0)); // mid-day UTC → still 1st Adelaide in AEDT/ACST range
  // Walk back until period key is still current month of `from`, then step forward one Adelaide day boundary.
  let t = Date.UTC(nextYear, nextMonth - 1, 1, 0, 0, 0) - 14 * 3600 * 1000;
  for (let i = 0; i < 48; i++) {
    const d = new Date(t);
    if (smsCreditPeriodKey(d) === `${nextYear}-${String(nextMonth).padStart(2, "0")}`) {
      return d;
    }
    t += 30 * 60 * 1000;
  }
  return probe;
}

export function formatSmsAllowanceResetDate(from = new Date()): string {
  const d = nextSmsAllowanceResetAt(from);
  return new Intl.DateTimeFormat("en-AU", {
    timeZone: "Australia/Adelaide",
    dateStyle: "medium",
  }).format(d);
}
