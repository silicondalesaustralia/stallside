/** SMS credit allowances / pack stubs (no purchase UI in Phase 1). */

export const FREE_MONTHLY_SMS = 10;
export const PRO_MONTHLY_SMS = 100;

export type SmsCreditPack = {
  id: string;
  credits: number;
};

/** Future pack catalogue — schema supports packId; no Stripe wiring yet. */
export const SMS_CREDIT_PACKS: readonly SmsCreditPack[] = [
  { id: "sms_100", credits: 100 },
  { id: "sms_500", credits: 500 },
  { id: "sms_2000", credits: 2000 },
];

export function monthlySmsAllowance(isPro: boolean): number {
  return isPro ? PRO_MONTHLY_SMS : FREE_MONTHLY_SMS;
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
