import type { TrackingConsentMode } from "./types";

export const CONSENT_COOKIE = "vendl_consent";
export const CONSENT_MAX_AGE_SECONDS = 60 * 60 * 24 * 180;

export type ConsentChoice = "granted" | "denied";

/**
 * Regions that get the banner in "eu" mode: EU/EEA/UK/CH plus the US
 * (CIPA / state privacy laws — California and others).
 */
const CONSENT_COUNTRIES = new Set([
  "AT", "BE", "BG", "HR", "CY", "CZ", "DK", "EE", "FI", "FR", "DE", "GR", "HU", "IE", "IT",
  "LV", "LT", "LU", "MT", "NL", "PL", "PT", "RO", "SK", "SI", "ES", "SE",
  "IS", "LI", "NO", "GB", "CH",
  "US",
]);

export function isConsentCountry(countryCode: string | null | undefined): boolean {
  return Boolean(countryCode && CONSENT_COUNTRIES.has(countryCode.toUpperCase()));
}

export function consentRequired(mode: TrackingConsentMode, euVisitor: boolean): boolean {
  return mode === "all" || (mode === "eu" && euVisitor);
}

export function parseConsentChoice(value: string | null | undefined): ConsentChoice | null {
  return value === "granted" || value === "denied" ? value : null;
}

/** Whether tags (other than Google's consent-mode pings) may run for this visitor. */
export function trackingAllowed(
  mode: TrackingConsentMode,
  euVisitor: boolean,
  choice: ConsentChoice | null,
): boolean {
  return !consentRequired(mode, euVisitor) || choice === "granted";
}

/** Session replay (Hotjar/Clarity) always needs an explicit grant — never “mode off”. */
export function replayAllowed(choice: ConsentChoice | null): boolean {
  return choice === "granted";
}
