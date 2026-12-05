import { prisma } from "@/lib/prisma";
import { normalizeReceiptEmail } from "@/lib/first-order-discount";
import { normalizeToE164 } from "@/lib/sms/phone";
import {
  isExplicitSmsMarketingOptIn,
  smsMarketingOptInPatch,
  smsMarketingOptInUpdateForExisting,
  type SmsConsentSource,
} from "@/lib/sms/consent-record";

export type EnsureCustomerInput = {
  ownerId: string;
  email: string | null | undefined;
  name?: string | null;
  phone?: string | null;
  source?: string;
  /** Only set true when shopper explicitly opted in (e.g. restock). */
  marketingConsent?: boolean;
  /**
   * SMS marketing opt-in — optional, unchecked by default, independent of email.
   * Only boolean `true` counts. Never auto-opts historical. Never overrides STOP.
   */
  smsMarketingOptIn?: boolean;
  /** Consent source for SMS marketing (checkout / registration / subscription / dashboard). */
  smsConsentSource?: SmsConsentSource;
};

/**
 * Find or create Customer by owner + normalised email.
 * Returns null when email is blank (cash anonymity).
 */
export async function ensureCustomer(input: EnsureCustomerInput) {
  const email = normalizeReceiptEmail(input.email ?? "");
  if (!email) return null;

  const smsSource: SmsConsentSource =
    input.smsConsentSource ??
    (input.source === "subscription"
      ? "subscription"
      : input.source === "registration"
        ? "registration"
        : "checkout");

  // Prefer normalised E.164 when valid; otherwise keep trimmed raw for contact display
  // but never attach SMS marketing consent without a valid E.164.
  const phoneForContact =
    normalizeToE164(input.phone ?? "") ??
    (input.phone?.trim() ? input.phone.trim().slice(0, 40) : null);

  const existing = await prisma.customer.findUnique({
    where: { ownerId_email: { ownerId: input.ownerId, email } },
  });
  if (existing) {
    const data: {
      name?: string;
      phone?: string;
      marketingConsent?: boolean;
      marketingConsentAt?: Date;
      smsMarketingOptIn?: boolean;
      smsMarketingOptInAt?: Date;
      smsConsentSource?: string;
      smsConsentUpdatedAt?: Date;
    } = {};
    if (input.name && !existing.name) data.name = input.name;
    if (phoneForContact && !existing.phone) data.phone = phoneForContact;
    if (input.marketingConsent && !existing.marketingConsent) {
      data.marketingConsent = true;
      data.marketingConsentAt = new Date();
    }
    Object.assign(
      data,
      smsMarketingOptInUpdateForExisting(
        {
          smsMarketingOptIn: existing.smsMarketingOptIn,
          smsOptedOut: existing.smsOptedOut,
          phone: existing.phone,
        },
        input.smsMarketingOptIn,
        smsSource,
        input.phone,
      ),
    );
    if (Object.keys(data).length === 0) return existing;
    return prisma.customer.update({ where: { id: existing.id }, data });
  }

  const smsPatch = smsMarketingOptInPatch(
    input.smsMarketingOptIn,
    smsSource,
    input.phone,
  );

  return prisma.customer.create({
    data: {
      ownerId: input.ownerId,
      email,
      name: input.name?.trim() || null,
      phone: smsPatch.phone ?? phoneForContact,
      source: input.source ?? null,
      marketingConsent: Boolean(input.marketingConsent),
      marketingConsentAt: input.marketingConsent ? new Date() : null,
      smsMarketingOptIn: isExplicitSmsMarketingOptIn(smsPatch.smsMarketingOptIn)
        ? true
        : false,
      smsMarketingOptInAt: smsPatch.smsMarketingOptInAt ?? null,
      smsConsentSource: smsPatch.smsConsentSource ?? null,
      smsConsentUpdatedAt: smsPatch.smsConsentUpdatedAt ?? null,
    },
  });
}

/** Link order to CRM when email present; no-op for anonymous cash. */
export async function linkOrderToCustomer(input: {
  orderId: string;
  ownerId: string;
  email?: string | null;
  name?: string | null;
  phone?: string | null;
  smsMarketingOptIn?: boolean;
}) {
  const customer = await ensureCustomer({
    ownerId: input.ownerId,
    email: input.email,
    name: input.name,
    phone: input.phone,
    source: "order",
    smsMarketingOptIn:
      input.smsMarketingOptIn === true ? true : undefined,
    smsConsentSource: "checkout",
  });
  if (!customer) return null;
  await prisma.order.update({
    where: { id: input.orderId },
    data: { customerId: customer.id },
  });
  return customer;
}
