/**
 * SMS kill-switches / visibility — all default OFF.
 * Shared envs (beta/prod) must leave global visibility and live sending unset
 * so unfinished SMS is not exposed to all customers.
 *
 * Phase 2 absolute master kill-switch:
 * - `SMS_SENDING_ENABLED=false` blocks ALL outbound Twilio HTTP (including test recipients).
 * - Controlled testing additionally requires `SMS_TEST_MODE_ENABLED=true` + non-empty
 *   `SMS_TEST_RECIPIENT_ALLOWLIST` + owner allowlist match.
 * - General customer sending is unavailable in Phase 2.
 */

import { isE164, normalizeToE164 } from "./phone";

function envOn(name: string): boolean {
  const v = (process.env[name] ?? "").trim().toLowerCase();
  return v === "1" || v === "true" || v === "yes" || v === "on";
}

/** Master kill-switch for any Twilio outbound HTTP. Default OFF. */
export function isSmsSendingEnabled(): boolean {
  return envOn("SMS_SENDING_ENABLED");
}

/**
 * Controlled Phase 2 test mode. Default OFF.
 * Initial live testing requires BOTH `SMS_SENDING_ENABLED` and this flag.
 */
export function isSmsTestModeEnabled(): boolean {
  return envOn("SMS_TEST_MODE_ENABLED");
}

/** Enforce credit balances on live (non-test) consumes. Default OFF. */
export function isSmsCreditEnforcementEnabled(): boolean {
  return envOn("SMS_CREDIT_ENFORCEMENT");
}

/**
 * Commercial SMS pack purchase (Stripe Checkout / saved card). Default OFF.
 * Architecture is wired; keep unset until Jonathan commercial + pricing GO.
 * Does not enable live Twilio sending.
 */
export function isSmsCreditPurchaseEnabled(): boolean {
  return envOn("SMS_CREDIT_PURCHASE_ENABLED");
}

/**
 * Global SMS UI override. Default OFF.
 * Prefer `SMS_FEATURE_OWNER_ALLOWLIST` on shared beta so only named test
 * businesses see dry-run UI. Use `SMS_FEATURE_VISIBLE=1` for local/empty-cell.
 */
export function isSmsFeatureVisible(): boolean {
  return envOn("SMS_FEATURE_VISIBLE");
}

/**
 * Comma/space/semicolon-separated owner ids, contact emails, user emails,
 * or stand slugs allowed to see SMS dry-run UI / Phase 2 test sends.
 */
export function parseSmsFeatureOwnerAllowlist(
  raw = process.env.SMS_FEATURE_OWNER_ALLOWLIST ?? "",
): string[] {
  return raw
    .split(/[,;\s]+/)
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);
}

export type SmsFeatureOwnerContext = {
  ownerId: string;
  contactEmail?: string | null;
  userEmail?: string | null;
  standSlugs?: readonly string[] | null;
};

export function isSmsFeatureVisibleForOwner(owner: SmsFeatureOwnerContext): boolean {
  if (isSmsFeatureVisible()) return true;
  const allow = parseSmsFeatureOwnerAllowlist();
  if (!allow.length) return false;

  const candidates = new Set<string>();
  candidates.add(owner.ownerId.trim().toLowerCase());
  if (owner.contactEmail) candidates.add(owner.contactEmail.trim().toLowerCase());
  if (owner.userEmail) candidates.add(owner.userEmail.trim().toLowerCase());
  for (const slug of owner.standSlugs ?? []) {
    if (slug) candidates.add(slug.trim().toLowerCase());
  }
  return allow.some((entry) => candidates.has(entry));
}

/**
 * Owner must match `SMS_FEATURE_OWNER_ALLOWLIST` for Phase 2 Twilio HTTP.
 * Global `SMS_FEATURE_VISIBLE` alone is not enough (no general customer sending).
 */
export function isSmsLiveOwnerAllowlisted(owner: SmsFeatureOwnerContext): boolean {
  const allow = parseSmsFeatureOwnerAllowlist();
  if (!allow.length) return false;
  const candidates = new Set<string>();
  candidates.add(owner.ownerId.trim().toLowerCase());
  if (owner.contactEmail) candidates.add(owner.contactEmail.trim().toLowerCase());
  if (owner.userEmail) candidates.add(owner.userEmail.trim().toLowerCase());
  for (const slug of owner.standSlugs ?? []) {
    if (slug) candidates.add(slug.trim().toLowerCase());
  }
  return allow.some((entry) => candidates.has(entry));
}

/**
 * E.164 recipients allowed for Phase 2 controlled Twilio test sends.
 * Must be non-empty when attempting any Twilio HTTP in Phase 2.
 */
export function parseSmsTestRecipientAllowlist(
  raw = process.env.SMS_TEST_RECIPIENT_ALLOWLIST ?? "",
): string[] {
  const parts = raw
    .split(/[,;\s]+/)
    .map((s) => s.trim())
    .filter(Boolean)
    .map((s) => (isE164(s) ? s : normalizeToE164(s)))
    .filter((s): s is string => !!s);
  return [...new Set(parts)];
}

export function isSmsTestRecipientAllowed(toE164: string): boolean {
  const allow = parseSmsTestRecipientAllowlist();
  if (!allow.length) return false;
  return allow.includes(toE164);
}

/** Max Phase 2 test sends per owner per UTC day. Default 5, hard cap 20. */
export function smsTestSendDailyLimit(
  raw = process.env.SMS_TEST_SEND_DAILY_LIMIT ?? "",
): number {
  const n = Number.parseInt(raw.trim() || "5", 10);
  if (!Number.isFinite(n) || n < 0) return 5;
  return Math.min(n, 20);
}

/**
 * Practice SMS campaign cron processing. Default OFF.
 * Must be explicitly enabled; never blocks Email cron when unset/false.
 */
export function isSmsCampaignCronEnabled(): boolean {
  return envOn("SMS_CAMPAIGN_CRON_ENABLED");
}

/**
 * Practice transactional SMS automation cron processing. Default OFF.
 * Separate from marketing campaign cron; never blocks Email when unset/false.
 */
export function isSmsTransactionalCronEnabled(): boolean {
  return envOn("SMS_TRANSACTIONAL_CRON_ENABLED");
}

/**
 * Optional tighter allowlist for cron practice processing.
 * Falls back to `SMS_FEATURE_OWNER_ALLOWLIST` when unset.
 */
export function parseSmsCampaignCronOwnerAllowlist(
  raw = process.env.SMS_CAMPAIGN_CRON_OWNER_ALLOWLIST ?? "",
): string[] {
  const parsed = raw
    .split(/[,;\s]+/)
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);
  return parsed.length ? parsed : parseSmsFeatureOwnerAllowlist();
}

export function isSmsCampaignCronOwnerAllowed(owner: SmsFeatureOwnerContext): boolean {
  const allow = parseSmsCampaignCronOwnerAllowlist();
  if (!allow.length) return false;
  const candidates = new Set<string>();
  candidates.add(owner.ownerId.trim().toLowerCase());
  if (owner.contactEmail) candidates.add(owner.contactEmail.trim().toLowerCase());
  if (owner.userEmail) candidates.add(owner.userEmail.trim().toLowerCase());
  for (const slug of owner.standSlugs ?? []) {
    if (slug) candidates.add(slug.trim().toLowerCase());
  }
  return allow.some((entry) => candidates.has(entry));
}

/**
 * Phase 2 gate for outbound Twilio HTTP.
 * Master kill-switch OFF → block everything (including test recipients).
 * Both sending + test mode required; non-empty recipient allowlist required;
 * general customer sending unavailable.
 */
export function canAttemptLiveTwilioSend(input: {
  toE164: string;
  owner: SmsFeatureOwnerContext;
}): {
  ok: boolean;
  mode: "test" | "blocked";
  reason?: string;
} {
  if (!isSmsSendingEnabled()) {
    return { ok: false, mode: "blocked", reason: "sending_disabled" };
  }
  if (!isSmsTestModeEnabled()) {
    return { ok: false, mode: "blocked", reason: "test_mode_disabled" };
  }
  if (!isSmsLiveOwnerAllowlisted(input.owner)) {
    return { ok: false, mode: "blocked", reason: "owner_not_allowlisted" };
  }
  const recipients = parseSmsTestRecipientAllowlist();
  if (!recipients.length) {
    return { ok: false, mode: "blocked", reason: "recipient_allowlist_required" };
  }
  if (!recipients.includes(input.toE164)) {
    return { ok: false, mode: "blocked", reason: "recipient_not_allowlisted" };
  }
  return { ok: true, mode: "test" };
}
