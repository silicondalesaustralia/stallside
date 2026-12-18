"use client";

import type { ReactNode } from "react";
import DiscountOfferCta from "@/components/storefront/DiscountOfferCta";
import { useStudioEditorChrome } from "@/components/studio/StudioEditorContext";
import { discountCtaStripClass } from "@/lib/storefront/discount-cta-style";

/**
 * Header discount progress strip in the Studio canvas.
 * Live offer → real message. No offer → dashed editor hint (not fake promo copy).
 */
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
    <SelectableStrip selected={selected} onSelect={onSelect} ariaLabel="Discount progress message">
      <DiscountOfferCta
        standSlug={standSlug}
        channel="website"
        surface="header"
        className={discountCtaStripClass("border-b border-[var(--line)]")}
        fallback={
          <div className="border-b border-dashed border-[var(--line)] bg-[var(--wash)]/40 px-4 py-2 text-center text-xs text-[var(--muted)]">
            Discount progress strip — shows on the live site when an automatic offer applies.
            <span className="mt-0.5 block opacity-80">Style it under Header → Discount CTAs.</span>
          </div>
        }
      />
    </SelectableStrip>
  );
}

function SelectableStrip({
  selected,
  onSelect,
  ariaLabel,
  children,
}: {
  selected?: boolean;
  onSelect?: () => void;
  ariaLabel: string;
  children: ReactNode;
}) {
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
      className={`outline-none ${selected ? "ring-2 ring-inset ring-[var(--leaf)]" : ""}`}
      aria-label={ariaLabel}
    >
      {children}
    </div>
  );
}
