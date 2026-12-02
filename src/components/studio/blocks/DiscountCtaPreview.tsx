"use client";

import { useOptionalCraftEditorChrome } from "@/components/craft/CraftEditorContext";
import { discountCtaBoxClass } from "@/lib/storefront/discount-cta-style";

/** Sample automatic-discount progress line in the Studio cart preview. */
export default function DiscountCtaPreview() {
  const siteStyle = useOptionalCraftEditorChrome()?.siteStyle ?? {};
  if (siteStyle.discountCtaCart === false) return null;

  return (
    <div data-section-card className={discountCtaBoxClass()}>
      Add $12.00 more for 10% off
      <span className="mt-1 block text-xs text-[var(--muted)]">
        Automatic discount progress — wording comes from each discount. Reorder under Header → Discount CTAs or
        Site Wide → Shop.
      </span>
    </div>
  );
}
