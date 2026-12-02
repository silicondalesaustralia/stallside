import assert from "node:assert/strict";
import { test } from "node:test";
import { evaluateTrigger, type TriggerCart, type TriggerRule } from "./triggers";
import { pickPrimaryCta } from "./cta";

const baseCart = (over: Partial<TriggerCart> = {}): TriggerCart => ({
  lines: [
    { productId: "a", lineTotalCents: 2000 },
    { productId: "b", lineTotalCents: 1500 },
  ],
  quantities: [
    { productId: "a", quantity: 2 },
    { productId: "b", quantity: 1 },
  ],
  weekday: 5,
  fulfilment: null,
  hasPriorOrder: null,
  ...over,
});

const rule = (over: Partial<TriggerRule> = {}): TriggerRule => ({
  trigger: "MIN_SPEND",
  minOrderCents: 5000,
  minQuantity: 0,
  weekdays: [],
  fulfilment: "ANY",
  scopeProductIds: [],
  firstOrderOnly: false,
  ...over,
});

test("min spend progress", () => {
  const short = evaluateTrigger(rule(), baseCart());
  assert.equal(short.met, false);
  assert.ok((short.ratio ?? 0) > 0.5);
  assert.equal(evaluateTrigger(rule({ minOrderCents: 3000 }), baseCart()).met, true);
});

test("min quantity and bundle", () => {
  assert.equal(
    evaluateTrigger(rule({ trigger: "MIN_QUANTITY", minQuantity: 4 }), baseCart()).met,
    false,
  );
  assert.equal(
    evaluateTrigger(rule({ trigger: "MIN_QUANTITY", minQuantity: 3 }), baseCart()).met,
    true,
  );
  assert.equal(
    evaluateTrigger(rule({ trigger: "BUNDLE", scopeProductIds: ["a", "b"] }), baseCart()).met,
    true,
  );
  assert.equal(
    evaluateTrigger(rule({ trigger: "BUNDLE", scopeProductIds: ["a", "c"] }), baseCart()).met,
    false,
  );
});

test("weekday and returning", () => {
  assert.equal(
    evaluateTrigger(rule({ trigger: "WEEKDAY", weekdays: [1, 2] }), baseCart({ weekday: 5 })).met,
    false,
  );
  assert.equal(
    evaluateTrigger(rule({ trigger: "WEEKDAY", weekdays: [5] }), baseCart({ weekday: 5 })).met,
    true,
  );
  assert.equal(
    evaluateTrigger(rule({ trigger: "RETURNING_CUSTOMER" }), baseCart({ hasPriorOrder: true })).met,
    true,
  );
  assert.equal(
    evaluateTrigger(rule({ trigger: "RETURNING_CUSTOMER" }), baseCart({ hasPriorOrder: false })).met,
    false,
  );
});

test("primary CTA prefers in-progress offers", () => {
  const pick = pickPrimaryCta([
    { met: false, ratio: 0, offerCents: 900 },
    { met: false, ratio: 0.8, offerCents: 100 },
    { met: true, ratio: 1, offerCents: 500 },
  ]);
  assert.equal(pick?.ratio, 0.8);
});
