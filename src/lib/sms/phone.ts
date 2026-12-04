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

  if (trimmed.startsWith("+")) {
    const digits = trimmed.slice(1).replace(DIGITS, "");
    if (digits.length < 8 || digits.length > 15) return null;
    return `+${digits}`;
  }

  const digits = trimmed.replace(DIGITS, "");
  if (!digits) return null;

  if (defaultRegion === "AU") {
    if (digits.startsWith("61") && digits.length >= 11) return `+${digits}`;
    if (digits.startsWith("0") && digits.length === 10) return `+61${digits.slice(1)}`;
    if (digits.length === 9 && digits.startsWith("4")) return `+61${digits}`;
  }
  if (defaultRegion === "US" || defaultRegion === "GB" || defaultRegion === "NZ") {
    const cc = defaultRegion === "US" ? "1" : defaultRegion === "GB" ? "44" : "64";
    if (digits.startsWith(cc) && digits.length >= 10) return `+${digits}`;
    if (digits.startsWith("0")) return `+${cc}${digits.slice(1)}`;
    if (digits.length >= 9 && digits.length <= 11) return `+${cc}${digits}`;
  }

  if (digits.length >= 10 && digits.length <= 15) return `+${digits}`;
  return null;
}

export function isE164(value: string | null | undefined): boolean {
  return !!value && /^\+[1-9]\d{7,14}$/.test(value);
}
