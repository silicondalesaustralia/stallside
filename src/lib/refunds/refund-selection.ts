/** One order line the owner can refund, Shopify-style. */
export type RefundableLine = {
  id: string;
  name: string;
  options: string | null;
  quantity: number;
  refundedQuantity: number;
  unitPriceCents: number;
  lineTotalCents: number;
};

export type RefundLinePick = { orderItemId: string; quantity: number };

export type RefundSelectionInput = {
  lines: RefundableLine[];
  shippingCents: number;
  refundedShippingCents: number;
  /** Money still on the card(s) for this order. */
  remainingCents: number;
};

/** Units still available to refund on a line. */
export function refundableQty(line: RefundableLine): number {
  return Math.max(0, line.quantity - line.refundedQuantity);
}

/** Shipping still available to refund. */
export function refundableShippingCents(input: Pick<RefundSelectionInput, "shippingCents" | "refundedShippingCents">): number {
  return Math.max(0, input.shippingCents - input.refundedShippingCents);
}

/** Money for refunding `qty` of a line (keeps discount share). */
export function lineRefundCents(line: RefundableLine, qty: number): number {
  const max = refundableQty(line);
  const take = Math.min(Math.max(0, Math.floor(qty)), max);
  if (take <= 0 || line.quantity <= 0) return 0;
  if (take === line.quantity) return Math.max(0, line.lineTotalCents);
  return Math.round((line.lineTotalCents * take) / line.quantity);
}

/** Suggested refund from picked lines + shipping cents; never above remaining. */
export function suggestedRefundCents(
  input: RefundSelectionInput,
  picks: RefundLinePick[],
  shippingCents: number,
): number {
  const byId = new Map(input.lines.map((l) => [l.id, l]));
  let sum = 0;
  for (const pick of picks) {
    const line = byId.get(pick.orderItemId);
    if (!line) continue;
    sum += lineRefundCents(line, pick.quantity);
  }
  sum += Math.min(Math.max(0, shippingCents), refundableShippingCents(input));
  return Math.min(sum, Math.max(0, input.remainingCents));
}

export function validateRefundPicks(
  input: RefundSelectionInput,
  picks: RefundLinePick[],
  shippingCents: number,
): { ok: true } | { ok: false; error: string } {
  const byId = new Map(input.lines.map((l) => [l.id, l]));
  for (const pick of picks) {
    if (!Number.isInteger(pick.quantity) || pick.quantity < 0) {
      return { ok: false, error: "Refund quantities must be whole numbers." };
    }
    const line = byId.get(pick.orderItemId);
    if (!line) return { ok: false, error: "That order line isn't on this order." };
    if (pick.quantity > refundableQty(line)) {
      return { ok: false, error: `Only ${refundableQty(line)} left to refund for ${line.name}.` };
    }
  }
  const shipMax = refundableShippingCents(input);
  if (!Number.isInteger(shippingCents) || shippingCents < 0) {
    return { ok: false, error: "Shipping refund must be a whole amount." };
  }
  if (shippingCents > shipMax) {
    return { ok: false, error: "That's more shipping than is left to refund." };
  }
  return { ok: true };
}
