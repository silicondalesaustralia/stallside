import { formatMoney } from "@/lib/money";
import type { TriggerProgress } from "./triggers";

export type DiscountCtaSurface = "header" | "cart" | "shop" | "product";

export type DiscountCtaCopy = {
  tease: string | null;
  progress: string | null;
  applied: string | null;
  showHeader: boolean;
  showCart: boolean;
  showShop: boolean;
  showProduct: boolean;
};

export type DiscountCtaState = {
  promotionId: string;
  offerLabel: string;
  met: boolean;
  ratio: number;
  message: string;
  surfaces: DiscountCtaSurface[];
};

const DEFAULT_TEASE = "Unlock {offer} — {threshold} to go";
const DEFAULT_PROGRESS = "Add {remaining} more for {offer}";
const DEFAULT_APPLIED = "{offer} applied";

/** Fill {offer} {remaining} {threshold} in seller copy. */
export function fillCtaTemplate(
  template: string,
  vars: { offer: string; remaining: string; threshold: string },
): string {
  return template
    .replaceAll("{offer}", vars.offer)
    .replaceAll("{remaining}", vars.remaining)
    .replaceAll("{threshold}", vars.threshold);
}

export function buildCtaMessage(input: {
  copy: DiscountCtaCopy;
  offerLabel: string;
  progress: TriggerProgress;
  currency: string;
}): string {
  const remaining = input.progress.remainingLabel ?? "";
  const threshold = input.progress.thresholdLabel ?? "";
  const vars = { offer: input.offerLabel, remaining, threshold };
  if (input.progress.met) {
    return fillCtaTemplate(input.copy.applied?.trim() || DEFAULT_APPLIED, vars);
  }
  if (input.progress.ratio > 0) {
    return fillCtaTemplate(input.copy.progress?.trim() || DEFAULT_PROGRESS, {
      ...vars,
      remaining: remaining || threshold || formatMoney(0, input.currency),
    });
  }
  return fillCtaTemplate(input.copy.tease?.trim() || DEFAULT_TEASE, {
    ...vars,
    threshold: threshold || remaining || "a little more",
  });
}

export function ctaSurfaces(copy: DiscountCtaCopy): DiscountCtaSurface[] {
  const out: DiscountCtaSurface[] = [];
  if (copy.showHeader !== false) out.push("header");
  if (copy.showCart !== false) out.push("cart");
  if (copy.showShop) out.push("shop");
  if (copy.showProduct) out.push("product");
  return out;
}

/**
 * Pick one primary CTA: prefer in-progress (0 < ratio < 1), else unmet tease, else applied.
 * Among ties, higher ratio then higher offer value wins.
 */
export function pickPrimaryCta<T extends { ratio: number; met: boolean; offerCents: number }>(
  items: T[],
): T | null {
  if (items.length === 0) return null;
  const progress = items.filter((i) => !i.met && i.ratio > 0);
  const pool = progress.length ? progress : items.filter((i) => !i.met);
  const use = pool.length ? pool : items;
  return [...use].sort((a, b) => {
    if (b.ratio !== a.ratio) return b.ratio - a.ratio;
    return b.offerCents - a.offerCents;
  })[0]!;
}
