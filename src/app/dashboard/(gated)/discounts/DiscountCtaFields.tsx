"use client";

import type { DiscountInput } from "@/lib/discounts/input";

const inputClass = "rounded-lg border border-[var(--line)] bg-white px-3 py-2.5 text-sm";

/** Messages and surfaces for automatic offer CTAs (Studio can also gate surfaces sitewide). */
export default function DiscountCtaFields({
  value,
  onChange,
}: {
  value: DiscountInput;
  onChange: (patch: Partial<DiscountInput>) => void;
}) {
  if (value.applyMode !== "AUTOMATIC") return null;

  return (
    <fieldset className="flex flex-col gap-4 rounded-lg border border-[var(--line)] p-4">
      <legend className="px-1 text-sm font-semibold">Messages &amp; where they show</legend>
      <p className="text-xs text-[var(--muted)]">
        Use {"{offer}"}, {"{remaining}"} and {"{threshold}"}. Shown when the trigger is not met yet, then when it
        applies.         Website → Site Wide (or Header → Discount CTAs) controls whether header / cart / shop / product may show
        these. On product and cart pages you can also move the message under Page blocks / cart order.
      </p>
      <label className="flex flex-col gap-2 text-sm">
        <span className="font-medium">Tease (not started)</span>
        <input
          maxLength={120}
          value={value.ctaTease}
          onChange={(e) => onChange({ ctaTease: e.target.value })}
          placeholder="Unlock {offer} — {threshold} to go"
          className={inputClass}
        />
      </label>
      <label className="flex flex-col gap-2 text-sm">
        <span className="font-medium">Progress (getting close)</span>
        <input
          maxLength={120}
          value={value.ctaProgress}
          onChange={(e) => onChange({ ctaProgress: e.target.value })}
          placeholder="Add {remaining} more for {offer}"
          className={inputClass}
        />
      </label>
      <label className="flex flex-col gap-2 text-sm">
        <span className="font-medium">Applied</span>
        <input
          maxLength={120}
          value={value.ctaApplied}
          onChange={(e) => onChange({ ctaApplied: e.target.value })}
          placeholder="{offer} applied"
          className={inputClass}
        />
      </label>
      <label className="flex items-center gap-2 text-sm">
        <input
          type="checkbox"
          checked={value.ctaShowHeader}
          onChange={(e) => onChange({ ctaShowHeader: e.target.checked })}
          className="size-4"
        />
        Header / announcement strip
      </label>
      <label className="flex items-center gap-2 text-sm">
        <input
          type="checkbox"
          checked={value.ctaShowCart}
          onChange={(e) => onChange({ ctaShowCart: e.target.checked })}
          className="size-4"
        />
        Cart
      </label>
      <label className="flex items-center gap-2 text-sm">
        <input
          type="checkbox"
          checked={value.ctaShowShop}
          onChange={(e) => onChange({ ctaShowShop: e.target.checked })}
          className="size-4"
        />
        Shop pages
      </label>
      <label className="flex items-center gap-2 text-sm">
        <input
          type="checkbox"
          checked={value.ctaShowProduct}
          onChange={(e) => onChange({ ctaShowProduct: e.target.checked })}
          className="size-4"
        />
        Product pages
      </label>
    </fieldset>
  );
}
