import { test } from "node:test";
import assert from "node:assert/strict";
import { sellerRefundError } from "./seller-refund-error";

test("maps Stripe fee and size errors for sellers", () => {
  assert.match(
    sellerRefundError(new Error("The record ch_x has no application fee to refund.")),
    /Try again/,
  );
  assert.match(
    sellerRefundError(new Error("Refund amount_too_large: exceeds charge amount")),
    /more than is left/,
  );
  assert.match(sellerRefundError(new Error("mystery stripe code")), /didn't go through/);
});

test("maps PayPal authorization failures for sellers", () => {
  assert.match(
    sellerRefundError(new Error("PayPal /v2/payments/captures/x/refund failed: 403 NOT_AUTHORIZED")),
    /PayPal didn't allow/,
  );
});
