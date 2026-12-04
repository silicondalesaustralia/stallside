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
  assert.match(body, / - /);
});

test("unicode first names preserved in templates", () => {
  const body = renderTransactionalSmsTemplate("order_confirmed", {
    firstName: "日本語",
    orderRef: "A1",
    businessName: "Café",
  });
  assert.match(body, /日本語/);
  assert.match(body, /Café/);
});
