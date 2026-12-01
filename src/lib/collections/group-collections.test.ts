import assert from "node:assert/strict";
import test from "node:test";
import {
  HandoverMode,
  PaymentStatus,
  PaymentTiming,
} from "@/generated/prisma/client";
import { dayMakeListMeta, type CollectionOrderView } from "./group-collections";

function order(
  items: CollectionOrderView["items"],
  handoverMode: HandoverMode = HandoverMode.COLLECT,
): CollectionOrderView {
  return {
    id: "o1",
    orderNumber: "FS-1",
    customerName: "A",
    customerPhone: null,
    receiptEmail: null,
    collectionAt: new Date("2026-12-01T00:00:00Z"),
    collectionNote: null,
    collectionStatus: null,
    paymentStatus: PaymentStatus.PAID,
    paymentTiming: PaymentTiming.PAY_IN_FULL,
    handoverMode,
    deliveryAddressLine1: null,
    deliverySuburb: handoverMode === HandoverMode.DELIVER ? "Adelaide" : null,
    deliveryPostcode: null,
    balanceCents: null,
    depositCents: null,
    totalCents: 1000,
    currency: "AUD",
    stand: { name: "Stand" },
    items,
  };
}

test("dayMakeListMeta keeps productId and merges same SKU lines", () => {
  const { skus, suburbs } = dayMakeListMeta([
    order([
      {
        id: "i1",
        productId: "p1",
        quantity: 2,
        productNameSnapshot: "Loaf",
        optionsSnapshot: null,
      },
      {
        id: "i2",
        productId: "p1",
        quantity: 1,
        productNameSnapshot: "Loaf",
        optionsSnapshot: "Sliced",
      },
    ]),
    order(
      [
        {
          id: "i3",
          productId: "p1",
          quantity: 3,
          productNameSnapshot: "Loaf",
          optionsSnapshot: null,
        },
      ],
      HandoverMode.DELIVER,
    ),
  ]);

  assert.deepEqual(skus, [
    { name: "Loaf", qty: 5, productId: "p1" },
    { name: "Loaf (Sliced)", qty: 1, productId: "p1" },
  ]);
  assert.deepEqual(suburbs, [{ name: "Adelaide", count: 1 }]);
});
