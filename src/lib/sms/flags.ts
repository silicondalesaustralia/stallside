/**
 * SMS kill-switches / visibility — all default OFF.
 * Shared envs (beta/prod) must leave global visibility and live sending unset
 * so unfinished SMS is not exposed to all customers.
 */

function envOn(name: string): boolean {
  const v = (process.env[name] ?? "").trim().toLowerCase();
  return v === "1" || v === "true" || v === "yes" || v === "on";
}

/** Live Twilio path. Default OFF. Phase 1 never calls Twilio regardless. */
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
