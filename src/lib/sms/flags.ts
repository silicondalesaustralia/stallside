/**
 * SMS kill-switches / visibility — all default OFF.
 * Shared envs (beta/prod) must leave these unset or false so unfinished SMS
 * is not exposed and live Twilio is never called until explicitly enabled.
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
 * Show SMS foundations / dry-run UI in Communications.
 * Default OFF so beta customers do not see unfinished SMS.
 * Local / empty-cell: set SMS_FEATURE_VISIBLE=1 to exercise Phase 1 UI.
 */
export function isSmsFeatureVisible(): boolean {
  return envOn("SMS_FEATURE_VISIBLE");
}
