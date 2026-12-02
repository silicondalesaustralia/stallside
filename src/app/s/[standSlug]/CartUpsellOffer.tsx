"use client";

import Image from "next/image";
import SectionCopy from "@/components/studio/SectionCopy";
import SalePrice from "@/components/storefront/SalePrice";
import type { SiteStyle } from "@/lib/storefront/site-style";
import { isOnSale } from "@/lib/product-sale-price";
import { formatMoney } from "@/lib/public-product";

export default function CartUpsellOffer({
  name,
  priceCents,
  compareAtCents = null,
  imageUrl = null,
  currency,
  siteStyle = {},
  onAdd,
}: {
  name: string;
  priceCents: number;
  compareAtCents?: number | null;
  imageUrl?: string | null;
  currency: string;
  siteStyle?: SiteStyle;
  onAdd: () => void;
}) {
  const showImage = siteStyle.upsellShowImage !== false;
  const showStrike = siteStyle.upsellShowStrike !== false;
  const showBadge = siteStyle.upsellShowBadge !== false;
  const stack = siteStyle.upsellLayout === "stack";
  const compareAt = showStrike && isOnSale(priceCents, compareAtCents) ? compareAtCents : null;

  return (
    <div className="rounded-lg border border-[var(--line)] bg-[var(--panel)] p-4">
      <div className={stack ? "flex flex-col gap-3" : "flex gap-3"}>
        {showImage ? <UpsellThumb name={name} imageUrl={imageUrl} stack={stack} /> : null}
        <div className="min-w-0 flex-1">
          <SectionCopy
            k="upsellHeadline"
            fallback="Get this right now at a discount"
            as="p"
            className="block text-sm font-medium"
          />
          <p
            className="mt-1 text-base"
            style={showBadge ? undefined : { ["--sale-badge-display" as string]: "none" }}
          >
            {name} -{" "}
            {compareAt != null ? (
              <SalePrice priceCents={priceCents} compareAtPriceCents={compareAt} currency={currency} />
            ) : (
              formatMoney(priceCents, currency)
            )}
          </p>
        </div>
      </div>
      <button
        type="button"
        onClick={onAdd}
        className="mt-3 w-full rounded-[var(--radius-pill)] border border-[var(--leaf)] px-4 py-2.5 text-sm font-semibold text-[var(--leaf-dark)]"
      >
        <SectionCopy k="upsellAdd" fallback="Add to cart" />
      </button>
    </div>
  );
}

function UpsellThumb({
  name,
  imageUrl,
  stack,
}: {
  name: string;
  imageUrl: string | null;
  stack: boolean;
}) {
  const box = stack ? "h-28 w-full" : "size-16";
  if (imageUrl) {
    return (
      <Image
        src={imageUrl}
        alt=""
        width={stack ? 320 : 64}
        height={stack ? 112 : 64}
        className={`${box} shrink-0 rounded-lg object-cover`}
      />
    );
  }
  return (
    <div
      className={`flex ${box} shrink-0 items-center justify-center rounded-lg bg-[var(--wash)] px-1 text-center`}
      aria-hidden
    >
      <span className="font-[family-name:var(--font-display)] text-xs font-bold leading-tight text-[var(--field)]">
        {name.slice(0, 12)}
      </span>
    </div>
  );
}
