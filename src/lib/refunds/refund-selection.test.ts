import { test } from "node:test";
import assert from "node:assert/strict";
import {
  lineRefundCents,
  refundableQty,
  refundableShippingCents,
  suggestedRefundCents,
  validateRefundPicks,
  type RefundableLine,
} from "./refund-selection";

const soap: RefundableLine = {
  id: "i1",
  name: "Soap",
  options: null,
  quantity: 2,
  refundedQuantity: 0,
  unitPriceCents: 1100,
  lineTotalCents: 2200,
};

const eggs: RefundableLine = {
  id: "i2",
  name: "Eggs",
  options: "Dozen",
  quantity: 1,
  refundedQuantity: 0,
  unitPriceCents: 900,
  lineTotalCents: 800, // discounted
};

test("line refund keeps the discount share", () => {
  assert.equal(lineRefundCents(soap, 1), 1100);
  assert.equal(lineRefundCents(soap, 2), 2200);
  assert.equal(lineRefundCents(eggs, 1), 800);
  assert.equal(lineRefundCents({ ...soap, refundedQuantity: 1 }, 1), 1100);
  assert.equal(lineRefundCents({ ...soap, refundedQuantity: 2 }, 1), 0);
});

test("shipping-only and mixed suggestions cap at remaining", () => {
  const input = {
    lines: [soap, eggs],
    shippingCents: 500,
    refundedShippingCents: 0,
    remainingCents: 4000,
  };
  assert.equal(refundableShippingCents(input), 500);
  assert.equal(suggestedRefundCents(input, [], 500), 500);
  assert.equal(
    suggestedRefundCents(input, [{ orderItemId: "i1", quantity: 1 }], 500),
    1600,
  );
  assert.equal(
    suggestedRefundCents({ ...input, remainingCents: 1200 }, [{ orderItemId: "i1", quantity: 2 }], 500),
    1200,
  );
});

test("validateRefundPicks rejects over-shipping and over-qty", () => {
  const input = {
    lines: [soap],
    shippingCents: 500,
    refundedShippingCents: 200,
    remainingCents: 3000,
  };
  assert.equal(refundableQty(soap), 2);
  assert.deepEqual(validateRefundPicks(input, [{ orderItemId: "i1", quantity: 2 }], 300), {
    ok: true,
  });
  assert.equal(validateRefundPicks(input, [{ orderItemId: "i1", quantity: 3 }], 0).ok, false);
  assert.equal(validateRefundPicks(input, [], 400).ok, false);
});
