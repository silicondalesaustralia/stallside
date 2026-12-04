import type { SmsPurpose } from "@/generated/prisma/client";

/**
 * Compose the FINAL SMS body before segment counting / send.
 * Marketing must include business identity + unsubscribe instruction.
 * Transactional templates are expected to already include required content.
 */
export function composeFinalSmsBody(input: {
  purpose: SmsPurpose;
  body: string;
  businessName: string;
}): string {
  const trimmed = input.body.trim();
  if (input.purpose !== "MARKETING") return trimmed;

  const name = input.businessName.trim() || "Vendl";
  const lower = trimmed.toLowerCase();
  const hasStop = /\bstop\b/.test(lower);
  const hasIdentity = lower.includes(name.toLowerCase());

  let out = trimmed;
  if (!hasIdentity) {
    out = `${name}: ${out}`;
  }
  if (!hasStop) {
    out = `${out}\nReply STOP to unsubscribe`;
  }
  return out;
}
