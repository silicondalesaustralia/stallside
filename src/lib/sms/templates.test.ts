import test from "node:test";
import assert from "node:assert/strict";
import {
  isApprovedTransactionalTemplateId,
  renderTransactionalSmsTemplate,
} from "./templates";

test("only approved transactional template ids", () => {
  assert.equal(isApprovedTransactionalTemplateId("order_ready"), true);
  assert.equal(isApprovedTransactionalTemplateId("free_form"), false);
});

test("renderTransactionalSmsTemplate fills tokens", () => {
  const body = renderTransactionalSmsTemplate("order_ready", {
    firstName: "Sam",
    orderRef: "42",
    businessName: "Green Valley",
    pickupLocation: " at the farm gate",
  });
  assert.match(body, /Sam/);
  assert.match(body, /42/);
  assert.match(body, /Green Valley/);
  assert.match(body, /farm gate/);
});
