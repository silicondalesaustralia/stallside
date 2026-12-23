import assert from "node:assert/strict";
import { test } from "node:test";
import { isUndeliverableEmail } from "./undeliverable-email";

test("guest and reserved placeholder addresses are undeliverable", () => {
  assert.equal(isUndeliverableEmail("guest-abc@guest.invalid"), true);
  assert.equal(isUndeliverableEmail("anyone@shop.invalid"), true);
  assert.equal(isUndeliverableEmail("dev@example.com"), true);
  assert.equal(isUndeliverableEmail("qa@mail.test"), true);
  assert.equal(isUndeliverableEmail("owner@vendl.app"), false);
  assert.equal(isUndeliverableEmail("baker@gmail.com"), false);
});
