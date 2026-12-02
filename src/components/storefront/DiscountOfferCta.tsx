"use client";

import { useEffect, useState, useTransition, type ReactNode } from "react";
import {
  cartItemCount,
  getStandCartEpoch,
  readStandCartLines,
  subscribeStandCart,
} from "@/lib/stand-cart-storage";
import { useCallback, useSyncExternalStore } from "react";
import type { DiscountCtaState } from "@/lib/discounts/cta";
import type { DiscountChannel } from "@/lib/discounts/resolve-code";
import { previewDiscountCtaForLines } from "@/app/s/[standSlug]/discount-cta-actions";

/** Live automatic-discount progress / applied message for one surface. */
export default function DiscountOfferCta({
  standSlug,
  channel,
  surface,
  enabled = true,
  className = "",
  /** Shown in Studio when there is no live offer yet (so the strip stays visible). */
  fallback = null,
}: {
  standSlug: string;
  channel: DiscountChannel;
  surface: "header" | "cart" | "shop";
  enabled?: boolean;
  className?: string;
  fallback?: ReactNode;
}) {
  const [cta, setCta] = useState<DiscountCtaState | null>(null);
  const [, start] = useTransition();

  const subscribe = useCallback((onStoreChange: () => void) => subscribeStandCart(onStoreChange), []);
  const getSnapshot = useCallback(() => {
    void getStandCartEpoch();
    return cartItemCount(readStandCartLines(standSlug));
  }, [standSlug]);
  const count = useSyncExternalStore(subscribe, getSnapshot, () => 0);

  useEffect(() => {
    if (!enabled) {
      setCta(null);
      return;
    }
    let cancelled = false;
    start(async () => {
      try {
        const lines = readStandCartLines(standSlug).map((l) => ({
          productId: l.productId,
          quantity: l.quantity,
          choiceIds: l.choiceIds,
        }));
        const next = await previewDiscountCtaForLines({ standSlug, channel, lines });
        if (cancelled) return;
        if (!next || !next.surfaces.includes(surface)) {
          setCta(null);
          return;
        }
        setCta(next);
      } catch {
        if (!cancelled) setCta(null);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [standSlug, channel, surface, enabled, count]);

  if (!enabled) return null;
  if (!cta && !fallback) return null;

  return (
    <div
      className={
        className ||
        "rounded-lg border border-[var(--line)] bg-[var(--wash)] px-4 py-2.5 text-sm text-[var(--field)]"
      }
      data-discount-cta={surface}
      data-discount-met={cta?.met ? "1" : "0"}
    >
      {cta ? cta.message : fallback}
    </div>
  );
}
