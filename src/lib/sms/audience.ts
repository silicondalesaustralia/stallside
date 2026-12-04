/**
 * Owner-scoped SMS audience eligibility helpers.
 * Isomorphic (no Prisma) so Compose / Audience UI and Phase 4 reuse the same rules.
 */

export type SmsAudienceCustomer = {
  id: string;
  name: string | null;
  email?: string | null;
  phone: string | null;
  smsMarketingOptIn: boolean;
  smsOptedOut: boolean;
};

export type SmsAudienceFilter =
  | "all"
  | "eligible_marketing"
  | "missing_phone"
  | "opted_out"
  | "no_consent";

export type SmsAudienceEligibility = {
  hasPhone: boolean;
  optedOut: boolean;
  marketingOptIn: boolean;
  /** Can receive marketing SMS (phone + opt-in + not opted out). */
  eligibleMarketing: boolean;
  /** Can receive transactional SMS (phone + not opted out). */
  eligibleTransactional: boolean;
  /** Short plain-language reason when blocked for marketing. */
  marketingBlockReason: string | null;
};

export function smsAudienceEligibility(
  customer: Pick<
    SmsAudienceCustomer,
    "phone" | "smsMarketingOptIn" | "smsOptedOut"
  >,
): SmsAudienceEligibility {
  const hasPhone = Boolean(customer.phone && customer.phone.trim());
  const optedOut = Boolean(customer.smsOptedOut);
  const marketingOptIn = Boolean(customer.smsMarketingOptIn);
  const eligibleTransactional = hasPhone && !optedOut;
  const eligibleMarketing = eligibleTransactional && marketingOptIn;

  let marketingBlockReason: string | null = null;
  if (!hasPhone) marketingBlockReason = "No phone number on file";
  else if (optedOut) marketingBlockReason = "Opted out of SMS";
  else if (!marketingOptIn) marketingBlockReason = "Hasn’t opted in to marketing texts";

  return {
    hasPhone,
    optedOut,
    marketingOptIn,
    eligibleMarketing,
    eligibleTransactional,
    marketingBlockReason,
  };
}

export function filterSmsAudience(
  customers: readonly SmsAudienceCustomer[],
  filter: SmsAudienceFilter,
): SmsAudienceCustomer[] {
  return customers.filter((c) => {
    const e = smsAudienceEligibility(c);
    switch (filter) {
      case "eligible_marketing":
        return e.eligibleMarketing;
      case "missing_phone":
        return !e.hasPhone;
      case "opted_out":
        return e.optedOut;
      case "no_consent":
        return e.hasPhone && !e.optedOut && !e.marketingOptIn;
      case "all":
      default:
        return true;
    }
  });
}

export function searchSmsAudience(
  customers: readonly SmsAudienceCustomer[],
  query: string,
): SmsAudienceCustomer[] {
  const q = query.trim().toLowerCase();
  if (!q) return [...customers];
  return customers.filter((c) => {
    const hay = [c.name, c.email, c.phone].filter(Boolean).join(" ").toLowerCase();
    return hay.includes(q);
  });
}

export type SmsAudienceCounts = {
  all: number;
  eligibleMarketing: number;
  missingPhone: number;
  optedOut: number;
  noConsent: number;
};

export function countSmsAudience(
  customers: readonly SmsAudienceCustomer[],
): SmsAudienceCounts {
  let eligibleMarketing = 0;
  let missingPhone = 0;
  let optedOut = 0;
  let noConsent = 0;
  for (const c of customers) {
    const e = smsAudienceEligibility(c);
    if (e.eligibleMarketing) eligibleMarketing += 1;
    if (!e.hasPhone) missingPhone += 1;
    if (e.optedOut) optedOut += 1;
    if (e.hasPhone && !e.optedOut && !e.marketingOptIn) noConsent += 1;
  }
  return {
    all: customers.length,
    eligibleMarketing,
    missingPhone,
    optedOut,
    noConsent,
  };
}

export function displayCustomerName(customer: Pick<SmsAudienceCustomer, "name">): string {
  const n = customer.name?.trim();
  return n || "Customer";
}
