/**
 * Explicit SMS marketing consent recording.
 * Never auto-opts historical customers; never clears an existing opt-in
 * unless the caller requests an explicit opt-out (dashboard / STOP).
 */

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
};

/**
 * Build a Prisma patch for an explicit SMS marketing opt-in.
 * Returns {} when the shopper did not check the box (unchecked default).
 * Never sets false here — opt-out is STOP / dashboard only.
 */
export function smsMarketingOptInPatch(
  optedIn: boolean | undefined,
  source: SmsConsentSource,
  at: Date = new Date(),
): SmsMarketingConsentPatch {
  if (!optedIn) return {};
  return {
    smsMarketingOptIn: true,
    smsMarketingOptInAt: at,
    smsConsentSource: source,
    smsConsentUpdatedAt: at,
  };
}

/**
 * Build a Prisma patch when updating an existing customer.
 * Only promotes false → true on explicit opt-in; never demotes.
 */
export function smsMarketingOptInUpdateForExisting(
  alreadyOptedIn: boolean,
  requestedOptIn: boolean | undefined,
  source: SmsConsentSource,
  at: Date = new Date(),
): SmsMarketingConsentPatch {
  if (!requestedOptIn) return {};
  if (alreadyOptedIn) {
    // Keep existing timestamps; refresh source/updatedAt only if still opted in.
    return {
      smsConsentSource: source,
      smsConsentUpdatedAt: at,
    };
  }
  return smsMarketingOptInPatch(true, source, at);
}

/**
 * Parse Twilio DateSent / timestamp fields into a Date for STOP/START ordering.
 * Falls back to `fallback` when missing or unparseable.
 */
export function resolveSmsConsentEventAt(
  params: Record<string, string>,
  fallback: Date = new Date(),
): Date {
  const raw =
    (params.DateSent ?? params.date_sent ?? params.Timestamp ?? params.timestamp ?? "").trim();
  if (!raw) return fallback;
  // Twilio DateSent is often "Tue, 15 Aug 2023 12:00:00 +0000" or ISO-ish.
  const parsed = Date.parse(raw);
  if (!Number.isFinite(parsed)) return fallback;
  return new Date(parsed);
}
