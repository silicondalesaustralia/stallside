/**
 * Explicit SMS marketing consent recording.
 * Never auto-opts historical customers; never clears an existing opt-in
 * unless the caller requests an explicit opt-out (dashboard / STOP).
 * Never overrides provider STOP protection from checkout/dashboard.
 */

import { normalizeToE164 } from "./phone";

export type SmsConsentSource =
  | "checkout"
  | "registration"
  | "subscription"
  | "dashboard"
  | "inbound_stop"
  | "inbound_start";

export type SmsMarketingConsentPatch = {
  smsMarketingOptIn?: boolean;
  smsMarketingOptInAt?: Date;
  smsConsentSource?: string;
  smsConsentUpdatedAt?: Date;
  phone?: string;
};

/** Strict explicit opt-in — only boolean `true` counts (not truthy strings/1). */
export function isExplicitSmsMarketingOptIn(value: unknown): value is true {
  return value === true;
}

/**
 * Build a Prisma patch for an explicit SMS marketing opt-in.
 * Returns {} when the shopper did not check the box (unchecked default).
 * Requires a normalised E.164 phone; never sets false here.
 * Callers must also refuse when customer is STOP-protected (smsOptedOut).
 */
export function smsMarketingOptInPatch(
  optedIn: unknown,
  source: SmsConsentSource,
  phoneRaw: string | null | undefined,
  at: Date = new Date(),
): SmsMarketingConsentPatch {
  if (!isExplicitSmsMarketingOptIn(optedIn)) return {};
  const e164 = normalizeToE164(phoneRaw ?? "") ?? null;
  if (!e164) return {};
  return {
    smsMarketingOptIn: true,
    smsMarketingOptInAt: at,
    smsConsentSource: source,
    smsConsentUpdatedAt: at,
    phone: e164,
  };
}

/**
 * Build a Prisma patch when updating an existing customer.
 * Only promotes false → true on explicit opt-in; never demotes;
 * never applies while STOP-protected; associates consent with the supplied phone.
 */
export function smsMarketingOptInUpdateForExisting(
  existing: {
    smsMarketingOptIn: boolean;
    smsOptedOut: boolean;
    phone: string | null;
  },
  requestedOptIn: unknown,
  source: SmsConsentSource,
  phoneRaw: string | null | undefined,
  at: Date = new Date(),
): SmsMarketingConsentPatch {
  if (!isExplicitSmsMarketingOptIn(requestedOptIn)) return {};
  // Provider STOP wins — checkout/dashboard must not override.
  if (existing.smsOptedOut) return {};

  const e164 = normalizeToE164(phoneRaw ?? "") ?? null;
  if (!e164) return {};

  const existingE164 = existing.phone ? normalizeToE164(existing.phone) : null;
  // Do not attach new consent to an unrelated previous phone without updating it.
  if (existingE164 && existingE164 !== e164) {
    // Consent is for the newly supplied phone — update phone with the patch.
  }

  if (existing.smsMarketingOptIn && existingE164 === e164) {
    return {
      smsConsentSource: source,
      smsConsentUpdatedAt: at,
      phone: e164,
    };
  }

  return smsMarketingOptInPatch(true, source, e164, at);
}

/**
 * Parse Twilio DateSent / timestamp fields into a Date for STOP/START ordering.
 * Returns null when a genuine provider timestamp cannot be established — callers
 * must fail conservatively (do not apply opt-out/opt-in using receipt wall-clock).
 */
export function resolveSmsConsentEventAt(
  params: Record<string, string>,
): Date | null {
  const raw =
    (params.DateSent ?? params.date_sent ?? params.Timestamp ?? params.timestamp ?? "").trim();
  if (!raw) return null;
  const parsed = Date.parse(raw);
  if (!Number.isFinite(parsed)) return null;
  return new Date(parsed);
}

/** Encode platform-suppression event time into source (no schema migrate). */
export function encodeSuppressionSource(source: string, eventAt: Date): string {
  return `t:${eventAt.toISOString()}|${source}`;
}

export function parseSuppressionEventAt(
  source: string | null | undefined,
): Date | null {
  if (!source) return null;
  const m = /^t:([^|]+)\|/.exec(source);
  if (!m) return null;
  const parsed = Date.parse(m[1]!);
  if (!Number.isFinite(parsed)) return null;
  return new Date(parsed);
}
