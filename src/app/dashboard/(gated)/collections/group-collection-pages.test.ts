import assert from "node:assert/strict";
import test from "node:test";
import {
  HandoverMode,
  PaymentStatus,
  PaymentTiming,
} from "@/generated/prisma/client";
import type { CollectionOrderView } from "./group-collections";
import { groupCollectionPages } from "./group-collection-pages";

function order(
  overrides: Partial<CollectionOrderView> & { id: string },
): CollectionOrderView {
  return {
    orderNumber: overrides.id,
    customerName: "A",
    customerPhone: null,
    receiptEmail: null,
    collectionAt: new Date("2026-12-10T22:00:00.000Z"),
    collectionNote: null,
    collectionStatus: null,
    paymentStatus: PaymentStatus.PAID,
    paymentTiming: PaymentTiming.PAY_UPFRONT,
    handoverMode: HandoverMode.DELIVER,
    deliveryAddressLine1: null,
    deliverySuburb: null,
    deliveryPostcode: null,
    balanceCents: null,
    depositCents: null,
    totalCents: 1000,
    currency: "AUD",
    stand: { name: "Stand" },
    items: [
      {
        id: "i1",
        productId: "loaf",
        quantity: 1,
        productNameSnapshot: "Loaf",
        optionsSnapshot: null,
      },
    ],
    ...overrides,
  };
}

test("groupCollectionPages prefers stamped preOrderPageId over product day match", () => {
  const friday = {
    id: "friday",
    title: "Friday Business Deliveries",
    collectionAt: new Date("2026-12-10T22:00:00.000Z"),
    orderByAt: new Date("2026-12-09T07:00:00.000Z"),
    productIds: ["loaf"],
    upsellProductId: null,
  };
  const saturday = {
    id: "saturday",
    title: "Saturday 8am-10am free delivery",
    collectionAt: new Date("2026-12-11T21:00:00.000Z"),
    orderByAt: new Date("2026-12-09T07:00:00.000Z"),
    productIds: ["loaf"],
    upsellProductId: null,
  };
  const groups = groupCollectionPages(
    [
      order({
        id: "from-sat-qr",
        preOrderPageId: "saturday",
        // Stale product-row date that previously made this look like Friday.
        collectionAt: friday.collectionAt,
      }),
    ],
    [friday, saturday],
  );
  assert.equal(groups.length, 1);
  assert.equal(groups[0]?.key, "saturday");
  assert.equal(groups[0]?.orders[0]?.id, "from-sat-qr");
});
