/** Kill-switches — default OFF (no live Twilio until explicitly enabled). */

export function isSmsSendingEnabled(): boolean {
  const v = (process.env.SMS_SENDING_ENABLED ?? "").trim().toLowerCase();
  return v === "1" || v === "true" || v === "yes" || v === "on";
}

export function isSmsCreditEnforcementEnabled(): boolean {
  const v = (process.env.SMS_CREDIT_ENFORCEMENT ?? "").trim().toLowerCase();
  return v === "1" || v === "true" || v === "yes" || v === "on";
}
