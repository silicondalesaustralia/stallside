import type { SmsPurpose } from "@/generated/prisma/client";

/** Explicit compliant marketing unsubscribe footer (not a generic STOP substring). */
export const MARKETING_UNSUBSCRIBE_FOOTER = "Reply STOP to unsubscribe";

/**
 * Compose the FINAL SMS body before segment counting / send.
 * Marketing always appends the explicit unsubscribe footer unless that exact
 * footer line is already present — do not treat arbitrary "STOP" substrings
 * as a compliant unsubscribe notice.
 */
export function composeFinalSmsBody(input: {
  purpose: SmsPurpose;
  body: string;
  businessName: string;
}): string {
  const trimmed = input.body.trim();
  if (input.purpose !== "MARKETING") return trimmed;

  const name = input.businessName.trim() || "Vendl";
  const hasIdentity = trimmed.toLowerCase().includes(name.toLowerCase());
  const hasFooter = trimmed.includes(MARKETING_UNSUBSCRIBE_FOOTER);

  let out = trimmed;
  if (!hasIdentity) {
    out = `${name}: ${out}`;
  }
  if (!hasFooter) {
    out = `${out}\n${MARKETING_UNSUBSCRIBE_FOOTER}`;
  }
  return out;
}

export function hasCompliantMarketingFooter(body: string): boolean {
  return body.includes(MARKETING_UNSUBSCRIBE_FOOTER);
}
