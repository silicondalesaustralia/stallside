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
    name: "Sam",
    orderRef: "42",
    business: "Green Valley",
  });
  assert.match(body, /Sam/);
  assert.match(body, /42/);
  assert.match(body, /Green Valley/);
});
