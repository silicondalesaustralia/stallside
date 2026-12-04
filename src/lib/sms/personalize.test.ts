import assert from "node:assert/strict";
import test from "node:test";
import {
  customerFirstName,
  personalizeSmsBody,
  previewPersonalizedSmsBody,
} from "./personalize";

test("customerFirstName uses first token or there", () => {
  assert.equal(customerFirstName("Alex Smith"), "Alex");
  assert.equal(customerFirstName("  Jordan  "), "Jordan");
  assert.equal(customerFirstName(null), "there");
  assert.equal(customerFirstName(""), "there");
});

test("personalizeSmsBody replaces firstName token", () => {
  assert.equal(
    personalizeSmsBody("Hi {{firstName}}, welcome!", { firstName: "Sam" }),
    "Hi Sam, welcome!",
  );
  assert.equal(
    personalizeSmsBody("Hi {{ firstName }}, welcome!", { firstName: "Sam" }),
    "Hi Sam, welcome!",
  );
  assert.equal(previewPersonalizedSmsBody("Hi {{firstName}}"), "Hi Alex");
});
