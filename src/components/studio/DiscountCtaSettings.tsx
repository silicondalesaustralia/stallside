"use client";

import { useStudioEditorChrome } from "./StudioEditorContext";

/** Site-wide gates for automatic discount progress CTAs (per-offer toggles still apply). */
export default function DiscountCtaSettings({ divided = true }: { divided?: boolean }) {
  const { siteStyle = {}, setSiteStyleField } = useStudioEditorChrome();
  const set = setSiteStyleField ?? (() => undefined);

  return (
    <div className={divided ? "mt-6 space-y-3 border-t border-[var(--line)] pt-4" : "space-y-3"}>
      <p className="text-xs font-bold uppercase tracking-wide text-[var(--muted)]">Discount CTAs</p>
      <p className="text-xs text-[var(--muted)]">
        Progress messages for automatic offers (spend more, add items, etc.). Each discount also chooses its own
        surfaces under Discounts.
      </p>
      <label className="flex items-center gap-2 text-sm">
        <input
          type="checkbox"
          checked={siteStyle.discountCtaHeader !== false}
          onChange={(e) => set("discountCtaHeader", e.target.checked ? undefined : false)}
        />
        Show in the header strip
      </label>
      <label className="flex items-center gap-2 text-sm">
        <input
          type="checkbox"
          checked={siteStyle.discountCtaCart !== false}
          onChange={(e) => set("discountCtaCart", e.target.checked ? undefined : false)}
        />
        Show on the cart
      </label>
      <label className="flex items-center gap-2 text-sm">
        <input
          type="checkbox"
          checked={siteStyle.discountCtaShop !== false}
          onChange={(e) => set("discountCtaShop", e.target.checked ? undefined : false)}
        />
        Show on shop pages
      </label>
    </div>
  );
}
