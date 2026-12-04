/**
 * Owner-scoped SMS audience eligibility helpers.
 * Aligns with backend `normalizeToE164` + consent gates (+ optional platform suppression).
 * Isomorphic core (no Prisma) so Compose / Audience UI and Phase 4 can reuse it.
 */

import { normalizeToE164 } from "./phone";

export type SmsAudienceCustomer = {
  id: string;
  name: string | null;
  email?: string | null;
  phone: string | null;
  smsMarketingOptIn: boolean;
  smsOptedOut: boolean;
  /** When known from server: active platform-level suppression for normalised E.164. */
  platformSuppressed?: boolean;
  /** Normalised E.164 when phone validates; null when invalid/missing. */
  e164?: string | null;
};

export type SmsAudienceFilter =
  | "all"
  | "eligible_marketing"
  | "missing_phone"
  | "opted_out"
  | "no_consent"
  | "suppressed";

export type SmsAudienceEligibility = {
  hasPhone: boolean;
  e164: string | null;
  optedOut: boolean;
  marketingOptIn: boolean;
  platformSuppressed: boolean;
  /** Can receive marketing SMS (valid E.164 + opt-in + not opted out + not platform-suppressed). */
  eligibleMarketing: boolean;
  /** Can receive transactional SMS (valid E.164 + not opted out + not platform-suppressed). */
  eligibleTransactional: boolean;
  /** Short plain-language reason when blocked for marketing. */
  marketingBlockReason: string | null;
};

export function smsAudienceEligibility(
  customer: Pick<
    SmsAudienceCustomer,
    "phone" | "smsMarketingOptIn" | "smsOptedOut" | "platformSuppressed" | "e164"
  >,
): SmsAudienceEligibility {
  const e164 =
    customer.e164 !== undefined ? customer.e164 : normalizeToE164(customer.phone);
  const hasPhone = Boolean(e164);
  const optedOut = Boolean(customer.smsOptedOut);
  const marketingOptIn = Boolean(customer.smsMarketingOptIn);
  const platformSuppressed = Boolean(customer.platformSuppressed);
  const eligibleTransactional = hasPhone && !optedOut && !platformSuppressed;
  const eligibleMarketing = eligibleTransactional && marketingOptIn;

  let marketingBlockReason: string | null = null;
  if (!hasPhone) {
    marketingBlockReason = customer.phone?.trim()
      ? "Phone number isn’t valid for SMS"
      : "No phone number on file";
  } else if (optedOut) marketingBlockReason = "Opted out of SMS";
  else if (platformSuppressed) marketingBlockReason = "Blocked at platform level (STOP)";
  else if (!marketingOptIn) marketingBlockReason = "Hasn’t opted in to marketing texts";

  return {
    hasPhone,
    e164,
    optedOut,
    marketingOptIn,
    platformSuppressed,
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
        return e.hasPhone && !e.optedOut && !e.platformSuppressed && !e.marketingOptIn;
      case "suppressed":
        return e.platformSuppressed;
      case "all":
      default:
        return true;
    }
  });
}

/** Eligible first, then by name — for composer pickers. */
export function sortSmsAudienceForCompose(
  customers: readonly SmsAudienceCustomer[],
  purpose: "MARKETING" | "TRANSACTIONAL",
): SmsAudienceCustomer[] {
  return [...customers].sort((a, b) => {
    const ea = smsAudienceEligibility(a);
    const eb = smsAudienceEligibility(b);
    const aOk = purpose === "MARKETING" ? ea.eligibleMarketing : ea.eligibleTransactional;
    const bOk = purpose === "MARKETING" ? eb.eligibleMarketing : eb.eligibleTransactional;
    if (aOk !== bOk) return aOk ? -1 : 1;
    const an = (a.name || "").toLowerCase();
    const bn = (b.name || "").toLowerCase();
    return an.localeCompare(bn);
  });
}

export function searchSmsAudience(
  customers: readonly SmsAudienceCustomer[],
  query: string,
): SmsAudienceCustomer[] {
  const q = query.trim().toLowerCase();
  if (!q) return [...customers];
  return customers.filter((c) => {
    const hay = [c.name, c.email, c.phone, c.e164].filter(Boolean).join(" ").toLowerCase();
    return hay.includes(q);
  });
}

export type SmsAudienceCounts = {
  all: number;
  eligibleMarketing: number;
  missingPhone: number;
  optedOut: number;
  noConsent: number;
  suppressed: number;
};

export function countSmsAudience(
  customers: readonly SmsAudienceCustomer[],
): SmsAudienceCounts {
  let eligibleMarketing = 0;
  let missingPhone = 0;
  let optedOut = 0;
  let noConsent = 0;
  let suppressed = 0;
  for (const c of customers) {
    const e = smsAudienceEligibility(c);
    if (e.eligibleMarketing) eligibleMarketing += 1;
    if (!e.hasPhone) missingPhone += 1;
    if (e.optedOut) optedOut += 1;
    if (e.platformSuppressed) suppressed += 1;
    if (e.hasPhone && !e.optedOut && !e.platformSuppressed && !e.marketingOptIn) {
      noConsent += 1;
    }
  }
  return {
    all: customers.length,
    eligibleMarketing,
    missingPhone,
    optedOut,
    noConsent,
    suppressed,
  };
}

export function displayCustomerName(customer: Pick<SmsAudienceCustomer, "name">): string {
  const n = customer.name?.trim();
  return n || "Customer";
}

/** Activity mode for History / Overview chips — no schema migration required. */
export type SmsActivityMode = "practice" | "test" | "live";

export function smsActivityMode(input: {
  provider: string;
  attribution?: string | null;
  idempotencyKey?: string | null;
}): SmsActivityMode {
  if (input.provider === "DRY_RUN") return "practice";
  const attr = (input.attribution ?? "").toLowerCase();
  const key = (input.idempotencyKey ?? "").toLowerCase();
  if (
    attr.includes("test") ||
    key.startsWith("test:") ||
    key.includes(":test:") ||
    attr === "owner_outbound_test"
  ) {
    return "test";
  }
  if (input.provider === "TWILIO") return "live";
  return "test";
}
