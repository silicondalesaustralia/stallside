import type { PromotionFulfilment, PromotionTrigger } from "@/generated/prisma/client";
import type { DiscountLine } from "./compute";

export type TriggerCart = {
  lines: DiscountLine[];
  /** Sum of quantities for quantity triggers. */
  quantities: { productId: string; quantity: number }[];
  /** Stand local weekday 0=Sun … 6=Sat. */
  weekday: number;
  /** Checkout handover; null before the shopper picks. */
  fulfilment: "COLLECT" | "DELIVER" | null;
  hasPriorOrder: boolean | null;
};

export type TriggerRule = {
  trigger: PromotionTrigger;
  minOrderCents: number;
  minQuantity: number;
  weekdays: number[];
  fulfilment: PromotionFulfilment;
  /** Expanded product ids for scope; empty = whole cart. */
  scopeProductIds: string[];
  firstOrderOnly: boolean;
};

export type TriggerProgress = {
  met: boolean;
  /** 0–1 how close the cart is (1 = met). */
  ratio: number;
  remainingLabel: string | null;
  thresholdLabel: string | null;
};

function scopedQty(cart: TriggerCart, scopeProductIds: string[]): number {
  if (scopeProductIds.length === 0) {
    return cart.quantities.reduce((sum, q) => sum + q.quantity, 0);
  }
  const scope = new Set(scopeProductIds);
  return cart.quantities.filter((q) => scope.has(q.productId)).reduce((sum, q) => sum + q.quantity, 0);
}

function scopedCents(cart: TriggerCart, scopeProductIds: string[]): number {
  if (scopeProductIds.length === 0) {
    return cart.lines.reduce((sum, l) => sum + l.lineTotalCents, 0);
  }
  const scope = new Set(scopeProductIds);
  return cart.lines.filter((l) => scope.has(l.productId)).reduce((sum, l) => sum + l.lineTotalCents, 0);
}

function containsAny(cart: TriggerCart, scopeProductIds: string[]): boolean {
  if (scopeProductIds.length === 0) return cart.lines.length > 0;
  const scope = new Set(scopeProductIds);
  return cart.lines.some((l) => scope.has(l.productId));
}

function containsAll(cart: TriggerCart, scopeProductIds: string[]): boolean {
  if (scopeProductIds.length === 0) return false;
  const have = new Set(cart.lines.map((l) => l.productId));
  return scopeProductIds.every((id) => have.has(id));
}

/**
 * Whether an automatic trigger is satisfied. Codes do not use this.
 * Hierarchy of money offers is handled separately in pickBetterDiscount.
 */
export function evaluateTrigger(rule: TriggerRule, cart: TriggerCart): TriggerProgress {
  switch (rule.trigger) {
    case "MIN_SPEND": {
      const subtotal = cart.lines.reduce((sum, l) => sum + l.lineTotalCents, 0);
      const need = Math.max(0, rule.minOrderCents);
      if (need <= 0) return { met: true, ratio: 1, remainingLabel: null, thresholdLabel: null };
      const met = subtotal >= need;
      return {
        met,
        ratio: Math.min(1, subtotal / need),
        remainingLabel: met ? null : formatCentsGap(need - subtotal),
        thresholdLabel: formatCentsGap(need),
      };
    }
    case "MIN_QUANTITY": {
      const qty = scopedQty(cart, rule.scopeProductIds);
      const need = Math.max(1, rule.minQuantity);
      const met = qty >= need;
      return {
        met,
        ratio: Math.min(1, qty / need),
        remainingLabel: met ? null : `${need - qty} more`,
        thresholdLabel: `${need}`,
      };
    }
    case "CART_CONTAINS": {
      const met = containsAny(cart, rule.scopeProductIds);
      return { met, ratio: met ? 1 : 0, remainingLabel: met ? null : "Add a qualifying item", thresholdLabel: null };
    }
    case "BUNDLE": {
      const met = containsAll(cart, rule.scopeProductIds);
      const have = cart.lines.filter((l) => rule.scopeProductIds.includes(l.productId)).length;
      const need = rule.scopeProductIds.length;
      return {
        met,
        ratio: need ? Math.min(1, have / need) : 0,
        remainingLabel: met ? null : `${Math.max(0, need - have)} more bundle items`,
        thresholdLabel: need ? `${need} items` : null,
      };
    }
    case "RETURNING_CUSTOMER": {
      if (cart.hasPriorOrder == null) {
        return { met: false, ratio: 0, remainingLabel: "Enter email at checkout", thresholdLabel: null };
      }
      const met = cart.hasPriorOrder === true;
      return {
        met,
        ratio: met ? 1 : 0,
        remainingLabel: met ? null : "For returning customers",
        thresholdLabel: null,
      };
    }
    case "WEEKDAY": {
      if (rule.weekdays.length === 0) return { met: true, ratio: 1, remainingLabel: null, thresholdLabel: null };
      const met = rule.weekdays.includes(cart.weekday);
      return {
        met,
        ratio: met ? 1 : 0,
        remainingLabel: met ? null : "Available on offer days",
        thresholdLabel: null,
      };
    }
    case "FULFILMENT": {
      if (rule.fulfilment === "ANY") return { met: true, ratio: 1, remainingLabel: null, thresholdLabel: null };
      if (cart.fulfilment == null) {
        return {
          met: false,
          ratio: 0.25,
          remainingLabel: rule.fulfilment === "DELIVER" ? "Choose delivery" : "Choose pickup",
          thresholdLabel: null,
        };
      }
      const met = cart.fulfilment === rule.fulfilment;
      return {
        met,
        ratio: met ? 1 : 0,
        remainingLabel: met ? null : rule.fulfilment === "DELIVER" ? "Delivery only" : "Pickup only",
        thresholdLabel: null,
      };
    }
    default:
      return { met: false, ratio: 0, remainingLabel: null, thresholdLabel: null };
  }
}

/** Optional min spend still gates every automatic offer once the trigger is met. */
export function passesMinSpendGate(minOrderCents: number, cart: TriggerCart): boolean {
  if (minOrderCents <= 0) return true;
  const subtotal = cart.lines.reduce((sum, l) => sum + l.lineTotalCents, 0);
  return subtotal >= minOrderCents;
}

function formatCentsGap(cents: number): string {
  return `$${(Math.max(0, cents) / 100).toFixed(2)}`;
}

/** First-order-only codes/autos still require no prior order. */
export function passesFirstOrderGate(firstOrderOnly: boolean, hasPriorOrder: boolean | null): boolean {
  if (!firstOrderOnly) return true;
  if (hasPriorOrder == null) return false;
  return hasPriorOrder === false;
}
