"use client";

import { paletteOf } from "@/lib/website/sections/colour";
import { BUTTON_SHAPES } from "@/lib/storefront/site-style";
import { DEFAULT_CART_BLOCK_LAYOUT, parseCartBlockLayout } from "@/lib/studio/cart-blocks";
import { useStudioEditorChrome, useStudioMetadata } from "./StudioEditorContext";
import ColourField from "./ColourField";
import SiteStyleSelect from "./SiteStyleSelect";
import CartBlockLayoutEditor from "./CartBlockLayoutEditor";

const SHAPES = { square: "Square", rounded: "Rounded", pill: "Pill" } as const;

function Check({
  label,
  checked,
  onChange,
  hint,
}: {
  label: string;
  checked: boolean;
  onChange: (v: boolean) => void;
  hint?: string;
}) {
  return (
    <label className="flex flex-col gap-0.5 text-sm">
      <span className="flex items-center gap-2">
        <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} />
        {label}
      </span>
      {hint ? <span className="pl-6 text-xs text-[var(--muted)]">{hint}</span> : null}
    </label>
  );
}

/** Site-wide look and surfaces for automatic discount progress CTAs. */
export default function DiscountCtaSettings({ divided = true }: { divided?: boolean }) {
  const { siteStyle = {}, setSiteStyleField } = useStudioEditorChrome();
  const palette = paletteOf(useStudioMetadata().resolvedBranding);
  const set = setSiteStyleField ?? (() => undefined);
  const cartLayout = parseCartBlockLayout(siteStyle.cartBlockLayout);

  return (
    <div className={divided ? "mt-6 space-y-3 border-t border-[var(--line)] pt-4" : "space-y-3"}>
      <p className="text-xs font-bold uppercase tracking-wide text-[var(--muted)]">Discount CTAs</p>
      <p className="text-xs text-[var(--muted)]">
        Progress messages for automatic offers (spend more, add items, etc.). Each discount also chooses its own
        surfaces under Discounts. On the product page, drag &ldquo;Discount progress&rdquo; under Page blocks.
      </p>

      <Check
        label="Show in the header strip"
        checked={siteStyle.discountCtaHeader !== false}
        onChange={(v) => set("discountCtaHeader", v ? undefined : false)}
        hint="On the live site this only appears when an automatic offer applies. The editor shows a dashed placeholder so you can find and style it."
      />
      <Check
        label="Show on the cart"
        checked={siteStyle.discountCtaCart !== false}
        onChange={(v) => set("discountCtaCart", v ? undefined : false)}
        hint="Reorder it under Cart page order below."
      />
      <Check
        label="Show on shop pages"
        checked={siteStyle.discountCtaShop !== false}
        onChange={(v) => set("discountCtaShop", v ? undefined : false)}
      />
      <Check
        label="Show on product pages"
        checked={siteStyle.discountCtaProduct !== false}
        onChange={(v) => set("discountCtaProduct", v ? undefined : false)}
        hint="Place it anywhere with Product layout → Page blocks."
      />

      <ColourField
        label="Background colour"
        value={siteStyle.discountCtaBackground}
        onChange={(v) => set("discountCtaBackground", v)}
        palette={palette}
        noneLabel="Template default"
      />
      <ColourField
        label="Text colour"
        value={siteStyle.discountCtaColour}
        onChange={(v) => set("discountCtaColour", v)}
        palette={palette}
        noneLabel="Template default"
      />
      <SiteStyleSelect
        id="discount-cta-shape"
        label="Shape"
        options={BUTTON_SHAPES}
        labels={SHAPES}
        value={siteStyle.discountCtaShape}
        onChange={(v) => set("discountCtaShape", v)}
        defaultLabel="Rounded"
      />

      {siteStyle.discountCtaCart !== false ? (
        <CartBlockLayoutEditor
          layout={cartLayout}
          onChange={(next) =>
            set(
              "cartBlockLayout",
              next.join(",") === DEFAULT_CART_BLOCK_LAYOUT.join(",") ? undefined : next,
            )
          }
        />
      ) : null}
    </div>
  );
}
