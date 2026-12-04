import type { Customer, SmsPurpose } from "@/generated/prisma/client";
import { normalizeToE164 } from "./phone";

export type ConsentCustomer = Pick<
  Customer,
  "id" | "ownerId" | "phone" | "name" | "smsMarketingOptIn" | "smsOptedOut"
>;

export function canReceiveMarketingSms(customer: ConsentCustomer): boolean {
  const e164 = normalizeToE164(customer.phone);
  return !!e164 && customer.smsMarketingOptIn && !customer.smsOptedOut;
}

export function canReceiveTransactionalSms(customer: ConsentCustomer): boolean {
  const e164 = normalizeToE164(customer.phone);
  return !!e164 && !customer.smsOptedOut;
}

export function assertCanSendSms(
  customer: ConsentCustomer,
  purpose: SmsPurpose,
): { ok: true; toE164: string } | { ok: false; reason: string } {
  const toE164 = normalizeToE164(customer.phone);
  if (!toE164) return { ok: false, reason: "missing_phone" };
  if (customer.smsOptedOut) return { ok: false, reason: "opted_out" };
  if (purpose === "MARKETING" && !customer.smsMarketingOptIn) {
    return { ok: false, reason: "no_marketing_consent" };
  }
  return { ok: true, toE164 };
}
