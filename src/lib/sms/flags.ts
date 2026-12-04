/**
 * SMS kill-switches / visibility — all default OFF.
 * Shared envs (beta/prod) must leave global visibility and live sending unset
 * so unfinished SMS is not exposed to all customers.
 */

import { isE164, normalizeToE164 } from "./phone";

function envOn(name: string): boolean {
  const v = (process.env[name] ?? "").trim().toLowerCase();
  return v === "1" || v === "true" || v === "yes" || v === "on";
}

/** Live Twilio path for general traffic. Default OFF — do not enable on shared beta yet. */
export function isSmsSendingEnabled(): boolean {
  return envOn("SMS_SENDING_ENABLED");
}

/** Enforce credit balances on live consumes. Default OFF. */
export function isSmsCreditEnforcementEnabled(): boolean {
  return envOn("SMS_CREDIT_ENFORCEMENT");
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
 * or stand slugs allowed to see SMS dry-run UI when global visibility is off.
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

/**
 * SMS foundations / dry-run UI for this owner.
 * Visible when global `SMS_FEATURE_VISIBLE` is on, or when the owner matches
 * `SMS_FEATURE_OWNER_ALLOWLIST` (id / email / stand slug).
 */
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
 * E.164 recipients allowed for controlled Twilio test sends while
 * `SMS_SENDING_ENABLED` remains OFF. Empty = no test recipients.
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

/** Max live test sends per owner per UTC day while sending kill-switch is off. Default 5. */
export function smsTestSendDailyLimit(
  raw = process.env.SMS_TEST_SEND_DAILY_LIMIT ?? "",
): number {
  const n = Number.parseInt(raw.trim() || "5", 10);
  if (!Number.isFinite(n) || n < 0) return 5;
  return Math.min(n, 20);
}

/**
 * May attempt Twilio HTTP for this recipient.
 * - General live traffic requires `SMS_SENDING_ENABLED`.
 * - While sending is OFF, only allowlisted test recipients (conservative daily limit enforced by caller).
 */
export function canAttemptLiveTwilioSend(toE164: string): {
  ok: boolean;
  mode: "live" | "test" | "blocked";
  reason?: string;
} {
  if (isSmsSendingEnabled()) {
    const allow = parseSmsTestRecipientAllowlist();
    if (allow.length && !allow.includes(toE164)) {
      return { ok: false, mode: "blocked", reason: "recipient_not_allowlisted" };
    }
    return { ok: true, mode: "live" };
  }
  if (isSmsTestRecipientAllowed(toE164)) {
    return { ok: true, mode: "test" };
  }
  return { ok: false, mode: "blocked", reason: "sending_disabled" };
}
