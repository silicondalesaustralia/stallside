/** Movable parts of the cart page (single column). */
export const CART_LAYOUT_BLOCKS = ["lines", "discountCta", "upsell", "code", "total"] as const;
export type CartLayoutBlock = (typeof CART_LAYOUT_BLOCKS)[number];

export const CART_BLOCK_LABELS: Record<CartLayoutBlock, string> = {
  lines: "Cart lines",
  discountCta: "Discount progress",
  upsell: "Cart upsell",
  code: "Discount code",
  total: "Total & continue",
};

export const DEFAULT_CART_BLOCK_LAYOUT: CartLayoutBlock[] = [...CART_LAYOUT_BLOCKS];

/** Saved order with every block exactly once; unknown ids dropped; missing blocks appended. */
export function parseCartBlockLayout(raw: unknown): CartLayoutBlock[] {
  const out: CartLayoutBlock[] = [];
  const seen = new Set<CartLayoutBlock>();
  const list = Array.isArray(raw) ? raw : [];
  for (const id of list) {
    if (!(CART_LAYOUT_BLOCKS as readonly unknown[]).includes(id)) continue;
    const block = id as CartLayoutBlock;
    if (seen.has(block)) continue;
    seen.add(block);
    out.push(block);
  }
  for (const block of CART_LAYOUT_BLOCKS) {
    if (seen.has(block)) continue;
    out.push(block);
  }
  return out;
}

export function moveCartBlock(
  layout: CartLayoutBlock[],
  block: CartLayoutBlock,
  index: number,
): CartLayoutBlock[] {
  const next = layout.filter((b) => b !== block);
  const at = Math.max(0, Math.min(index, next.length));
  return [...next.slice(0, at), block, ...next.slice(at)];
}
