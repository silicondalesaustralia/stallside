import { LEGAL_ADDRESS_LINE, LEGAL_ENTITY } from "@/lib/legal";
import { escapeHtml } from "@/lib/grow/campaign-html";

/** CAN-SPAM physical address line for commercial email footers. */
export function emailPostalAddressHtml(senderName?: string): string {
  const who = escapeHtml(senderName?.trim() || LEGAL_ENTITY);
  return `${who}<br>${escapeHtml(LEGAL_ADDRESS_LINE)}`;
}
