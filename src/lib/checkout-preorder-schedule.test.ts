import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { HandoverMode, PaymentTiming } from "@/generated/prisma/client";
import { resolveCheckoutPreOrderSchedule } from "./checkout-preorder-schedule";

const product = {
  orderByAt: new Date("2026-12-09T07:00:00.000Z"),
  collectionAt: new Date("2026-12-10T22:00:00.000Z"),
  collectionNote: "Delivered direct to business",
  handoverMode: HandoverMode.DELIVER,
  paymentTiming: "PAY_UPFRONT",
  paymentOptions: ["PAY_UPFRONT"] as string[],
  depositPercent: null as number | null,
};

const friday = {
  id: "friday",
  orderByAt: new Date("2026-12-09T07:00:00.000Z"),
  collectionAt: new Date("2026-12-10T22:00:00.000Z"),
  collectionNote: "Delivered direct to business",
  handoverMode: HandoverMode.DELIVER,
  paymentTiming: PaymentTiming.PAY_UPFRONT,
  paymentOptions: [PaymentTiming.PAY_UPFRONT],
  depositPercent: null,
  productIds: new Set(["loaf"]),
};

const saturday = {
  id: "saturday",
  orderByAt: new Date("2026-12-09T07:00:00.000Z"),
  collectionAt: new Date("2026-12-11T21:00:00.000Z"),
  collectionNote: "Local delivery",
  handoverMode: HandoverMode.DELIVER,
  paymentTiming: PaymentTiming.PAY_UPFRONT,
  paymentOptions: [PaymentTiming.PAY_UPFRONT],
  depositPercent: null,
  productIds: new Set(["loaf"]),
};

describe("resolveCheckoutPreOrderSchedule", () => {
  it("uses the stamped Saturday page even when the product row still has Friday", () => {
    const pagesById = new Map([
      ["friday", friday],
      ["saturday", saturday],
    ]);
    const resolved = resolveCheckoutPreOrderSchedule({
      productId: "loaf",
      preOrderPageId: "saturday",
      product,
      pagesById,
      pagesForProduct: [friday, saturday],
    });
    assert.equal(resolved.ok, true);
    if (!resolved.ok) return;
    assert.equal(resolved.schedule.preOrderPageId, "saturday");
    assert.equal(
      resolved.schedule.collectionAt.toISOString(),
      saturday.collectionAt.toISOString(),
    );
    assert.equal(resolved.schedule.collectionNote, "Local delivery");
  });

  it("asks the shopper to re-add when the product is on two pages and no page was stamped", () => {
    const resolved = resolveCheckoutPreOrderSchedule({
      productId: "loaf",
      preOrderPageId: null,
      product,
      pagesById: new Map([
        ["friday", friday],
        ["saturday", saturday],
      ]),
      pagesForProduct: [friday, saturday],
    });
    assert.equal(resolved.ok, false);
  });
});
