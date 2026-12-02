"use client";

import { useOptionalCraftEditorChrome } from "@/components/craft/CraftEditorContext";

/** Sample automatic-discount progress line in the Studio cart preview. */
export default function DiscountCtaPreview() {
  const siteStyle = useOptionalCraftEditorChrome()?.siteStyle ?? {};
  if (siteStyle.discountCtaCart === false) return null;

  return (
    <div
      data-section-card
      className="rounded-lg border border-[var(--line)] bg-[var(--wash)] px-4 py-2.5 text-sm text-[var(--field)]"
    >
      Add $12.00 more for 10% off
      <span className="mt-1 block text-xs text-[var(--muted)]">
        Automatic discount progress — wording comes from each discount. Surfaces: Header settings or Site Wide →
        Shop → Discount CTAs.
      </span>
    </div>
  );
}
