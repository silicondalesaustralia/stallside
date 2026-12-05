import { prisma } from "@/lib/prisma";
import { normalizeReceiptEmail } from "@/lib/first-order-discount";
import {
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
   * Only true when shopper explicitly checked the box. Never auto-opts historical.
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
    if (input.phone && !existing.phone) data.phone = input.phone;
    if (input.marketingConsent && !existing.marketingConsent) {
      data.marketingConsent = true;
      data.marketingConsentAt = new Date();
    }
    Object.assign(
      data,
      smsMarketingOptInUpdateForExisting(
        existing.smsMarketingOptIn,
        input.smsMarketingOptIn,
        smsSource,
      ),
    );
    if (Object.keys(data).length === 0) return existing;
    return prisma.customer.update({ where: { id: existing.id }, data });
  }

  const smsPatch = smsMarketingOptInPatch(input.smsMarketingOptIn, smsSource);

  return prisma.customer.create({
    data: {
      ownerId: input.ownerId,
      email,
      name: input.name?.trim() || null,
      phone: input.phone?.trim() || null,
      source: input.source ?? null,
      marketingConsent: Boolean(input.marketingConsent),
      marketingConsentAt: input.marketingConsent ? new Date() : null,
      smsMarketingOptIn: Boolean(smsPatch.smsMarketingOptIn),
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
    smsMarketingOptIn: input.smsMarketingOptIn,
    smsConsentSource: "checkout",
  });
  if (!customer) return null;
  await prisma.order.update({
    where: { id: input.orderId },
    data: { customerId: customer.id },
  });
  return customer;
}
