export type DiscountType = "PERCENT_OFF" | "FIXED_OFF" | "FREE_DELIVERY";

export type DiscountRule = {
  type: DiscountType;
  percentOff: number | null;
  amountOffCents: number | null;
  minOrderCents: number;
  /** Chosen products plus every product in the chosen categories. Empty = whole order. */
  scopeProductIds: string[];
};

export type DiscountLine = { productId: string; lineTotalCents: number };

export type CodeDiscount =
  | { ok: true; discountCents: number; freeShipping: boolean }
  | { ok: false; reason: "min_order" | "no_eligible" };

export function eligibleCents(lines: DiscountLine[], scopeProductIds: string[]): number {
  if (scopeProductIds.length === 0) {
    return lines.reduce((sum, l) => sum + l.lineTotalCents, 0);
  }
  const scope = new Set(scopeProductIds);
  return lines
    .filter((l) => scope.has(l.productId))
    .reduce((sum, l) => sum + l.lineTotalCents, 0);
}

export function computeCodeDiscount(rule: DiscountRule, lines: DiscountLine[]): CodeDiscount {
  const subtotal = lines.reduce((sum, l) => sum + l.lineTotalCents, 0);
  if (subtotal < rule.minOrderCents) return { ok: false, reason: "min_order" };
  const eligible = eligibleCents(lines, rule.scopeProductIds);
  if (eligible <= 0) return { ok: false, reason: "no_eligible" };

  if (rule.type === "FREE_DELIVERY") {
    return { ok: true, discountCents: 0, freeShipping: true };
  }
  if (rule.type === "PERCENT_OFF") {
    const pct = Math.min(100, Math.max(0, rule.percentOff ?? 0));
    return { ok: true, discountCents: Math.round((eligible * pct) / 100), freeShipping: false };
  }
  const amount = Math.max(0, rule.amountOffCents ?? 0);
  return { ok: true, discountCents: Math.min(amount, eligible), freeShipping: false };
}

export type ChosenDiscount = {
  discountCents: number;
  label: string | null;
  usedCode: boolean;
  /** Winning offer that links to a Promotion row (code or automatic). */
  source: "first_order" | "code" | "automatic" | "none";
};

type MoneyOffer = {
  discountCents: number;
  label: string | null;
  source: "first_order" | "code" | "automatic";
};

const SOURCE_RANK = { code: 3, automatic: 2, first_order: 1 } as const;

/**
 * Money-off hierarchy (winner take all — offers do not stack):
 * 1. Highest discountCents wins
 * 2. Ties: typed code, then automatic trigger, then first-order
 * Free shipping may still attach from a free-shipping promo when money comes from elsewhere.
 */
export function pickBetterDiscount(
  firstOrder: { discountCents: number; label: string | null },
  code: { discountCents: number; label: string } | null,
  automatic: { discountCents: number; label: string } | null = null,
): ChosenDiscount {
  const offers: MoneyOffer[] = [
    { discountCents: firstOrder.discountCents, label: firstOrder.label, source: "first_order" },
  ];
  if (code && code.discountCents > 0) {
    offers.push({ discountCents: code.discountCents, label: code.label, source: "code" });
  }
  if (automatic && automatic.discountCents > 0) {
    offers.push({
      discountCents: automatic.discountCents,
      label: automatic.label,
      source: "automatic",
    });
  }
  let best = offers[0]!;
  for (const offer of offers.slice(1)) {
    if (offer.discountCents > best.discountCents) best = offer;
    else if (
      offer.discountCents === best.discountCents &&
      SOURCE_RANK[offer.source] > SOURCE_RANK[best.source]
    ) {
      best = offer;
    }
  }
  if (best.discountCents <= 0) {
    return { discountCents: 0, label: null, usedCode: false, source: "none" };
  }
  return {
    discountCents: best.discountCents,
    label: best.label,
    usedCode: best.source === "code",
    source: best.source,
  };
}

export function normalizeDiscountCode(raw: string): string {
  return raw.trim().toUpperCase().replace(/\s+/g, "");
}
