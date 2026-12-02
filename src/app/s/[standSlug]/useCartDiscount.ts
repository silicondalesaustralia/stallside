"use client";

import { useEffect, useState, useTransition } from "react";
import type { CartItemInput } from "@/lib/checkout";
import type { DiscountChannel } from "@/lib/discounts/resolve-code";
import {
  previewAutomaticDiscount,
  previewDiscountCode,
  type DiscountPreview,
} from "./discount-code-actions";

function bestPreview(
  applied: DiscountPreview | null,
  automatic: DiscountPreview | null,
): DiscountPreview | null {
  const moneyOff = Math.max(applied?.discountCents ?? 0, automatic?.discountCents ?? 0);
  const freeShipping = Boolean(applied?.freeShipping || automatic?.freeShipping);
  if (moneyOff <= 0 && !freeShipping) return null;
  const preferCode =
    applied &&
    (applied.discountCents > (automatic?.discountCents ?? 0) ||
      (applied.discountCents === (automatic?.discountCents ?? 0) && applied.freeShipping));
  return {
    code: preferCode ? applied.code : automatic?.code || applied?.code || "",
    discountCents: moneyOff,
    freeShipping,
    automatic: Boolean(automatic) && !preferCode,
  };
}

/** Applied code and automatic offer for the current cart; a changed cart re-checks. */
export function useCartDiscount(input: {
  standSlug: string;
  items: CartItemInput[];
  email: string;
  channel: DiscountChannel | null;
}) {
  const key = JSON.stringify(input.items);
  const [saved, setSaved] = useState<{ preview: DiscountPreview; key: string } | null>(null);
  const [automatic, setAutomatic] = useState<DiscountPreview | null>(null);
  const [, startAuto] = useTransition();
  const applied = saved && saved.key === key ? saved.preview : null;

  useEffect(() => {
    if (!input.channel || input.items.length === 0) {
      setAutomatic(null);
      return;
    }
    let cancelled = false;
    startAuto(async () => {
      try {
        const result = await previewAutomaticDiscount({
          standSlug: input.standSlug,
          items: input.items,
          email: input.email.trim() || undefined,
          channel: input.channel!,
        });
        if (cancelled) return;
        setAutomatic("error" in result ? null : result);
      } catch {
        if (!cancelled) setAutomatic(null);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [input.standSlug, key, input.email, input.channel, input.items]);

  return {
    applied,
    automatic,
    best: bestPreview(applied, automatic),
    couponCode: applied?.code ?? null,
    check: (code: string) =>
      previewDiscountCode({
        standSlug: input.standSlug,
        items: input.items,
        code,
        email: input.email.trim() || undefined,
        channel: input.channel ?? "website",
      }),
    onApplied: (preview: DiscountPreview | null) =>
      setSaved(preview ? { preview, key } : null),
  };
}
