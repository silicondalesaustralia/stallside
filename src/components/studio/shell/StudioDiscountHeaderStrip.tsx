"use client";

import DiscountOfferCta from "@/components/storefront/DiscountOfferCta";
import { useStudioEditorChrome } from "@/components/studio/StudioEditorContext";

/** Header discount progress strip in the Studio canvas — always visible when enabled. */
export default function StudioDiscountHeaderStrip({
  standSlug,
  selected,
  onSelect,
}: {
  standSlug: string;
  selected?: boolean;
  onSelect?: () => void;
}) {
  const { siteStyle = {} } = useStudioEditorChrome();
  if (siteStyle.discountCtaHeader === false) return null;

  return (
    <div
      role="button"
      tabIndex={0}
      onClick={(e) => {
        e.stopPropagation();
        onSelect?.();
      }}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          onSelect?.();
        }
      }}
      className={`border-b border-[var(--line)] px-4 py-2.5 outline-none ${
        selected ? "ring-2 ring-inset ring-[var(--leaf)]" : "hover:bg-[var(--wash)]/60"
      }`}
      aria-label="Discount progress message"
    >
      <DiscountOfferCta
        standSlug={standSlug}
        channel="website"
        surface="header"
        className="text-center text-sm font-medium text-[var(--field)]"
        fallback={
          <span className="block text-center text-sm font-medium text-[var(--field)]">
            Unlock Spend $25 or more and get 10% OFF — sample
            <span className="mt-0.5 block text-xs font-normal text-[var(--muted)]">
              Live wording comes from each automatic discount. Toggle surfaces here or Site Wide → Shop.
            </span>
          </span>
        }
      />
    </div>
  );
}
