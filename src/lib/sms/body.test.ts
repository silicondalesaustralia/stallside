import test from "node:test";
import assert from "node:assert/strict";
import { composeFinalSmsBody } from "./body";
import { smsSegmentCount } from "./segments";

test("marketing body adds business identity and explicit unsubscribe footer", () => {
  const body = composeFinalSmsBody({
    purpose: "MARKETING",
    body: "Weekend specials are on! Don't stop believing",
    businessName: "Green Valley",
  });
  assert.match(body, /Green Valley/i);
  assert.match(body, /Reply STOP to unsubscribe/);
  // Arbitrary STOP substring in copy is not treated as compliant footer alone.
  assert.equal(body.includes("Reply STOP to unsubscribe"), true);
  assert.ok(smsSegmentCount(body) >= 1);
});

test("transactional body is left as provided", () => {
  const body = composeFinalSmsBody({
    purpose: "TRANSACTIONAL",
    body: "Order 12 is ready. — Green Valley",
    businessName: "Green Valley",
  });
  assert.equal(body, "Order 12 is ready. — Green Valley");
});
