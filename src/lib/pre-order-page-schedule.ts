/** Apply a pre-order page's schedule onto products so cart/checkout follow the page, not a shared product row. */

import type { PublicProductCard } from "@/lib/public-product";
import {
  formatCollectionLabel,
  formatOrderByLabel,
  type HandoverModeValue,
  type PreOrderPaymentTiming,
} from "@/lib/pre-order";
import { payOptionsOf } from "@/lib/pre-order-pay-options";

export type PreOrderPageScheduleFields = {
  id: string;
  orderByAt: Date;
  collectionAt: Date;
  collectionNote: string | null;
  handoverMode: HandoverModeValue;
  paymentTiming: PreOrderPaymentTiming;
  paymentOptions: PreOrderPaymentTiming[];
  depositPercent: number | null;
  showExactStock?: boolean;
};

/** Patch DB product fields before mapPublicProduct so labels/dates match the page. */
export function productWithPageSchedule<
  T extends {
    isPreOrder?: boolean;
    orderByAt?: Date | null;
    collectionAt?: Date | null;
    collectionNote?: string | null;
    handoverMode?: HandoverModeValue | string;
    paymentTiming?: string;
    paymentOptions?: readonly string[] | null;
    depositPercent?: number | null;
    showExactStock?: boolean;
  },
>(product: T, page: PreOrderPageScheduleFields): T {
  return {
    ...product,
    isPreOrder: true,
    orderByAt: page.orderByAt,
    collectionAt: page.collectionAt,
    collectionNote: page.collectionNote,
    handoverMode: page.handoverMode,
    paymentTiming: page.paymentTiming,
    paymentOptions: page.paymentOptions,
    depositPercent: page.depositPercent,
    showExactStock: page.showExactStock ?? product.showExactStock,
  };
}

/** Client cart: re-stamp a mapped card with a page schedule already loaded for checkout UI. */
export function applyPageScheduleToCard(
  card: PublicProductCard,
  page: PreOrderPageScheduleFields,
  timeZone: string,
  now = Date.now(),
): PublicProductCard {
  const closed = page.orderByAt.getTime() <= now;
  const qty = closed ? 0 : card.stockQuantity;
  const collectionLabel = formatCollectionLabel(page.collectionAt, timeZone);
  let label: string;
  if (qty <= 0) {
    label =
      closed && card.stockQuantity > 0
        ? `Orders closed (${formatOrderByLabel(page.orderByAt, timeZone)})`
        : `Sold out for ${collectionLabel}`;
  } else if (card.label.includes("Only") || card.label.includes("left")) {
    label = card.label.replace(/for .+$/, `for ${collectionLabel}`);
    if (!label.includes(collectionLabel)) {
      label = `${qty} left for ${collectionLabel}`;
    }
  } else {
    label = `Available for ${collectionLabel}`;
  }
  if (closed && card.stockQuantity > 0) {
    label = `Orders closed (${formatOrderByLabel(page.orderByAt, timeZone)})`;
  }
  const paymentOptions = payOptionsOf({
    paymentTiming: page.paymentTiming,
    paymentOptions: page.paymentOptions,
  });
  return {
    ...card,
    isPreOrder: true,
    stockQuantity: qty,
    soldOut: qty <= 0,
    label,
    variants: card.variants.map((v) => ({
      ...v,
      stockQuantity: closed ? 0 : v.stockQuantity,
    })),
    collectionAtMs: page.collectionAt.getTime(),
    preOrderDetails: {
      ordersCloseLabel: closed
        ? null
        : formatOrderByLabel(page.orderByAt, timeZone),
      collectionLabel,
      note: page.collectionNote,
    },
    handoverMode: page.handoverMode,
    paymentOptions,
    paymentTiming: paymentOptions[0] ?? "PAY_UPFRONT",
    depositPercent: paymentOptions.includes("DEPOSIT_THEN_BALANCE")
      ? (page.depositPercent ?? 30)
      : null,
  };
}

/** Cart prop shape: enough for the client to overlay schedule per line. */
export type CartPreOrderPageSchedule = {
  id: string;
  collectionAtMs: number;
  orderByAtMs: number;
  collectionNote: string | null;
  handoverMode: HandoverModeValue;
  paymentTiming: PreOrderPaymentTiming;
  paymentOptions: PreOrderPaymentTiming[];
  depositPercent: number | null;
  productIds: string[];
};

export function cartScheduleToFields(
  page: CartPreOrderPageSchedule,
): PreOrderPageScheduleFields {
  return {
    id: page.id,
    orderByAt: new Date(page.orderByAtMs),
    collectionAt: new Date(page.collectionAtMs),
    collectionNote: page.collectionNote,
    handoverMode: page.handoverMode,
    paymentTiming: page.paymentTiming,
    paymentOptions: page.paymentOptions,
    depositPercent: page.depositPercent,
  };
}
