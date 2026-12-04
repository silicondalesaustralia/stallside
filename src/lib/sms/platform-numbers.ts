import { normalizeToE164, isE164 } from "./phone";

/**
 * Platform receiving numbers attached to the Messaging Service / shared AU From.
 * Exact match required for inbound attribution scoping.
 */
export function parsePlatformSmsToNumbers(
  raw = process.env.TWILIO_SMS_FROM ?? "",
  extras = process.env.TWILIO_PLATFORM_TO_NUMBERS ?? "",
): string[] {
  const parts = `${raw},${extras}`
    .split(/[,;\s]+/)
    .map((s) => s.trim())
    .filter(Boolean)
    .map((s) => (isE164(s) ? s : normalizeToE164(s)))
    .filter((s): s is string => !!s);
  return [...new Set(parts)];
}

export function isPlatformReceivingNumber(toE164: string | null | undefined): boolean {
  if (!toE164) return false;
  const allowed = parsePlatformSmsToNumbers();
  if (!allowed.length) {
    // No configured platform numbers → fail closed for inbound validation.
    return false;
  }
  return allowed.includes(toE164);
}

export function expectedTwilioAccountSid(env: NodeJS.ProcessEnv = process.env): string {
  return (env.TWILIO_ACCOUNT_SID ?? "").trim();
}

export function isExpectedTwilioAccountSid(
  accountSid: string | null | undefined,
  env: NodeJS.ProcessEnv = process.env,
): boolean {
  const expected = expectedTwilioAccountSid(env);
  if (!expected || !accountSid?.trim()) return false;
  return expected === accountSid.trim();
}
