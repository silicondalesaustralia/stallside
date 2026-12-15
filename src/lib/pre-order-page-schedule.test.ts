import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  applyPageScheduleToCard,
  productWithPageSchedule,
} from "./pre-order-page-schedule";
import type { PublicProductCard } from "./public-product";

const baseCard = {
  id: "p1",
  slug: "loaf",
  name: "Traditional Plain Sourdough",
  description: null,
  imageUrl: null,
  priceCents: 1200,
  stockQuantity: 3,
  label: "Available for Fri, 11 Dec",
  soldOut: false,
  isPreOrder: true,
  collectionAtMs: Date.parse("2026-12-10T22:00:00.000Z"),
  preOrderDetails: {
    ordersCloseLabel: "Wed, 9 Dec, 6:00 pm",
    collectionLabel: "Fri, 11 Dec",
    note: "Delivered direct to business",
  },
  optionGroups: [],
  variantOptionNames: [],
  variants: [],
  hasOptions: false,
  freshnessNote: null,
  priceTiers: [],
  images: [],
  imageAlts: [],
  fulfilment: "PICKUP" as const,
  shippingCents: null,
  handoverMode: "DELIVER" as const,
  paymentTiming: "PAY_UPFRONT" as const,
  paymentOptions: ["PAY_UPFRONT" as const],
  depositPercent: null,
  upsellProductId: null,
  upsellPriceCents: null,
  preOrderUpsellName: null,
  preOrderUpsellPriceCents: null,
  preOrderUpsellDiscountKind: null,
  preOrderUpsellDiscountValue: null,
  preOrderUpsellProductId: null,
} satisfies PublicProductCard;

describe("pre-order page schedule overlay", () => {
  it("productWithPageSchedule stamps page dates onto a product row", () => {
    const patched = productWithPageSchedule(
      {
        isPreOrder: true,
        orderByAt: new Date("2026-12-09T07:00:00.000Z"),
        collectionAt: new Date("2026-12-10T22:00:00.000Z"),
        collectionNote: "Business",
        handoverMode: "DELIVER" as const,
        paymentTiming: "PAY_UPFRONT",
        paymentOptions: ["PAY_UPFRONT"],
        depositPercent: null,
      },
      {
        id: "sat",
        orderByAt: new Date("2026-12-09T07:00:00.000Z"),
        collectionAt: new Date("2026-12-11T21:00:00.000Z"),
        collectionNote: "Local delivery",
        handoverMode: "DELIVER",
        paymentTiming: "PAY_UPFRONT",
        paymentOptions: ["PAY_UPFRONT"],
        depositPercent: null,
      },
    );
    assert.equal(patched.collectionAt?.toISOString(), "2026-12-11T21:00:00.000Z");
    assert.equal(patched.collectionNote, "Local delivery");
  });

  it("applyPageScheduleToCard rewrites cart labels to the page day", () => {
    const card = applyPageScheduleToCard(
      baseCard,
      {
        id: "sat",
        orderByAt: new Date("2026-12-09T07:00:00.000Z"),
        collectionAt: new Date("2026-12-11T21:00:00.000Z"),
        collectionNote: "Local delivery",
        handoverMode: "DELIVER",
        paymentTiming: "PAY_UPFRONT",
        paymentOptions: ["PAY_UPFRONT"],
        depositPercent: null,
      },
      "Australia/Melbourne",
      Date.parse("2026-12-07T00:00:00.000Z"),
    );
    assert.match(card.label, /Sat,\s*12\s*Dec/);
    assert.match(card.preOrderDetails?.collectionLabel ?? "", /Sat,\s*12\s*Dec/);
    assert.equal(card.preOrderDetails?.note, "Local delivery");
  });

  it("open page schedule revives stock when the shared product row is closed", () => {
    // Catalog mapped the product with stale closed dates → soldOut, but stock kept.
    const closedProductCard: PublicProductCard = {
      ...baseCard,
      stockQuantity: 4,
      soldOut: true,
      label: "Orders closed (Wed, 2 Dec, 6:00 pm)",
      collectionAtMs: Date.parse("2026-12-04T21:00:00.000Z"),
      preOrderDetails: {
        ordersCloseLabel: null,
        collectionLabel: "Fri, 4 Dec",
        note: "Delivered direct to business",
      },
    };
    const card = applyPageScheduleToCard(
      closedProductCard,
      {
        id: "fri",
        orderByAt: new Date("2026-12-16T07:00:00.000Z"),
        collectionAt: new Date("2026-12-17T22:00:00.000Z"),
        collectionNote: "Delivered direct to business",
        handoverMode: "DELIVER",
        paymentTiming: "PAY_UPFRONT",
        paymentOptions: ["PAY_UPFRONT"],
        depositPercent: null,
      },
      "Australia/Melbourne",
      Date.parse("2026-12-15T10:00:00.000Z"),
    );
    assert.equal(card.soldOut, false);
    assert.equal(card.stockQuantity, 4);
    assert.match(card.label, /Available for Fri,\s*18\s*Dec/);
  });
});
