import test from "node:test";
import assert from "node:assert/strict";
import { composeFinalSmsBody } from "./body";
import { smsSegmentCount } from "./segments";

test("marketing body adds business identity and STOP", () => {
  const body = composeFinalSmsBody({
    purpose: "MARKETING",
    body: "Weekend specials are on!",
    businessName: "Green Valley",
  });
  assert.match(body, /Green Valley/i);
  assert.match(body, /STOP/i);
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
