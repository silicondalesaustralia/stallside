/** Shared chrome for automatic discount progress messages (reads CSS vars from site style). */
export const DISCOUNT_CTA_CHROME =
  "bg-[var(--discount-cta-bg,var(--wash))] text-[var(--discount-cta-fg,var(--field))] rounded-[var(--discount-cta-radius,0.5rem)]";

export function discountCtaBoxClass(extra = ""): string {
  return `border border-[var(--line)] px-4 py-2.5 text-sm ${DISCOUNT_CTA_CHROME}${extra ? ` ${extra}` : ""}`;
}

export function discountCtaStripClass(extra = ""): string {
  return `px-4 py-2.5 text-center text-sm font-medium ${DISCOUNT_CTA_CHROME}${extra ? ` ${extra}` : ""}`;
}
