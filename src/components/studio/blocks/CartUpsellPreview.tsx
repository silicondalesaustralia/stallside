"use client";

import type { PublicProductCard } from "@/lib/public-product";
import SectionCopy from "@/components/studio/SectionCopy";
import SalePrice from "@/components/storefront/SalePrice";
import { useOptionalCraftEditorChrome } from "@/components/craft/CraftEditorContext";
import type { SiteStyle } from "@/lib/storefront/site-style";

/** Sample cart upsell card in the Studio cart preview; click-to-edit wording. */
export default function CartUpsellPreview({
  product,
  currency,
}: {
  product: PublicProductCard | null;
  currency: string;
}) {
  const siteStyle = useOptionalCraftEditorChrome()?.siteStyle ?? {};
  return (
    <div data-section-card className="rounded-lg border border-[var(--line)] bg-[var(--panel)] p-4">
      <UpsellSampleBody product={product} currency={currency} siteStyle={siteStyle} />
      <p className="mt-3 w-full rounded-[var(--radius-pill)] border border-[var(--leaf)] px-4 py-2.5 text-center text-sm font-semibold text-[var(--leaf-dark)]">
        <SectionCopy k="upsellAdd" fallback="Add to cart" />
      </p>
    </div>
  );
}

function UpsellSampleBody({
  product,
  currency,
  siteStyle,
}: {
  product: PublicProductCard | null;
  currency: string;
  siteStyle: SiteStyle;
}) {
  const showImage = siteStyle.upsellShowImage !== false;
  const showStrike = siteStyle.upsellShowStrike !== false;
  const showBadge = siteStyle.upsellShowBadge !== false;
  const stack = siteStyle.upsellLayout === "stack";
  const name = product?.name ?? "Sample add-on";
  const priceCents = product?.priceCents ?? 500;
  const compareAt = showStrike ? Math.round(priceCents * 1.25) : null;

  return (
    <div className={stack ? "flex flex-col gap-3" : "flex gap-3"}>
      {showImage ? (
        <div
          className={`flex shrink-0 items-center justify-center rounded-lg bg-[var(--wash)] px-1 text-center ${stack ? "h-28 w-full" : "size-16"}`}
          aria-hidden
        >
          <span className="font-[family-name:var(--font-display)] text-xs font-bold leading-tight text-[var(--field)]">
            {name.slice(0, 12)}
          </span>
        </div>
      ) : null}
      <div className="min-w-0 flex-1">
        <SectionCopy
          k="upsellHeadline"
          fallback="Get this right now at a discount"
          as="p"
          className="block text-sm font-medium"
        />
        <p className="mt-1 text-base" style={showBadge ? undefined : { ["--sale-badge-display" as string]: "none" }}>
          {name} -{" "}
          <SalePrice priceCents={priceCents} compareAtPriceCents={compareAt} currency={currency} />
        </p>
      </div>
    </div>
  );
}
