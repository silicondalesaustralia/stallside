/** E.164 helpers for SMS (AU-focused defaults; pass defaultRegion for others). */

const DIGITS = /\D/g;

/**
 * Normalise a phone string to E.164 when possible.
 * Returns null if the input cannot be reasonably normalised.
 */
export function normalizeToE164(
  raw: string | null | undefined,
  defaultRegion: "AU" | "US" | "GB" | "NZ" = "AU",
): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;

  // Reject emails / obvious non-phones early.
  if (trimmed.includes("@")) return null;

  if (trimmed.startsWith("+")) {
    const digits = trimmed.slice(1).replace(DIGITS, "");
    if (!/^[1-9]\d{7,14}$/.test(digits)) return null;
    return `+${digits}`;
  }

  const digits = trimmed.replace(DIGITS, "");
  if (!digits) return null;
  // Reject vanity / too-short / too-long local inputs.
  if (digits.length < 8 || digits.length > 15) return null;

  if (defaultRegion === "AU") {
    if (digits.startsWith("61") && digits.length === 11) return `+${digits}`;
    if (digits.startsWith("0") && digits.length === 10) {
      // AU mobiles 04xxxxxxxx; landlines also 10 digits — accept both as E.164.
      return `+61${digits.slice(1)}`;
    }
    if (digits.length === 9 && digits.startsWith("4")) return `+61${digits}`;
    return null;
  }
  if (defaultRegion === "US" || defaultRegion === "GB" || defaultRegion === "NZ") {
    const cc = defaultRegion === "US" ? "1" : defaultRegion === "GB" ? "44" : "64";
    if (digits.startsWith(cc) && digits.length >= 10 && digits.length <= 15) {
      return `+${digits}`;
    }
    if (digits.startsWith("0") && digits.length >= 9) {
      return `+${cc}${digits.slice(1)}`;
    }
    if (defaultRegion === "US" && digits.length === 10) return `+1${digits}`;
    if (digits.length >= 9 && digits.length <= 11) return `+${cc}${digits}`;
    return null;
  }

  if (/^[1-9]\d{9,14}$/.test(digits)) return `+${digits}`;
  return null;
}

export function isE164(value: string | null | undefined): boolean {
  return !!value && /^\+[1-9]\d{7,14}$/.test(value);
}
