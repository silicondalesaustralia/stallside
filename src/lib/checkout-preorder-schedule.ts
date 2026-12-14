/** Resolve which pre-order page schedule a cart line should use at checkout. */

import type { HandoverMode, PaymentTiming } from "@/generated/prisma/client";
import type { PreOrderPaymentTiming } from "@/lib/pre-order";
import { payOptionsOf } from "@/lib/pre-order-pay-options";

export type CheckoutPreOrderPage = {
  id: string;
  orderByAt: Date;
  collectionAt: Date;
  collectionNote: string | null;
  handoverMode: HandoverMode;
  paymentTiming: PaymentTiming;
  paymentOptions: PaymentTiming[];
  depositPercent: number | null;
  productIds: Set<string>;
};

export type ResolvedPreOrderSchedule = {
  preOrderPageId: string | null;
  orderByAt: Date;
  collectionAt: Date;
  collectionNote: string | null;
  handoverMode: HandoverMode;
  paymentOptions: PreOrderPaymentTiming[];
  depositPercent: number | null;
};

const READD =
  "Open the pre-order page you want and add items to the cart again." as const;

/**
 * Prefer the stamped page id. Else a single page that lists the product.
 * Multiple pages without a stamp → ask the shopper to re-add (avoids wrong day).
 */
export function resolveCheckoutPreOrderSchedule(input: {
  productId: string;
  preOrderPageId: string | null;
  product: {
    orderByAt: Date | null;
    collectionAt: Date | null;
    collectionNote: string | null;
    handoverMode: HandoverMode;
    paymentTiming: string;
    paymentOptions: readonly string[] | null;
    depositPercent: number | null;
  };
  pagesById: Map<string, CheckoutPreOrderPage>;
  pagesForProduct: CheckoutPreOrderPage[];
}): { ok: true; schedule: ResolvedPreOrderSchedule } | { ok: false; error: string } {
  let page: CheckoutPreOrderPage | null = null;
  if (input.preOrderPageId) {
    page = input.pagesById.get(input.preOrderPageId) ?? null;
    if (!page) return { ok: false, error: READD };
    if (!page.productIds.has(input.productId)) {
      return { ok: false, error: "One or more products are not on that pre-order page." };
    }
  } else if (input.pagesForProduct.length === 1) {
    page = input.pagesForProduct[0];
  } else if (input.pagesForProduct.length > 1) {
    return { ok: false, error: READD };
  }

  if (page) {
    const paymentOptions = payOptionsOf({
      paymentTiming: page.paymentTiming,
      paymentOptions: page.paymentOptions,
    });
    return {
      ok: true,
      schedule: {
        preOrderPageId: page.id,
        orderByAt: page.orderByAt,
        collectionAt: page.collectionAt,
        collectionNote: page.collectionNote,
        handoverMode: page.handoverMode,
        paymentOptions,
        depositPercent: paymentOptions.includes("DEPOSIT_THEN_BALANCE")
          ? (page.depositPercent ?? 30)
          : null,
      },
    };
  }

  const { product } = input;
  if (!product.orderByAt || !product.collectionAt) {
    return { ok: false, error: "A pre-order product is misconfigured." };
  }
  const paymentOptions = payOptionsOf(product);
  return {
    ok: true,
    schedule: {
      preOrderPageId: null,
      orderByAt: product.orderByAt,
      collectionAt: product.collectionAt,
      collectionNote: product.collectionNote,
      handoverMode: product.handoverMode,
      paymentOptions,
      depositPercent: paymentOptions.includes("DEPOSIT_THEN_BALANCE")
        ? (product.depositPercent ?? 30)
        : null,
    },
  };
}
