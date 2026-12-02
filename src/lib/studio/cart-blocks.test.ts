import assert from "node:assert/strict";
import { test } from "node:test";
import {
  DEFAULT_CART_BLOCK_LAYOUT,
  moveCartBlock,
  parseCartBlockLayout,
} from "./cart-blocks";

test("defaults to the full cart order", () => {
  assert.deepEqual(parseCartBlockLayout(undefined), DEFAULT_CART_BLOCK_LAYOUT);
});

test("keeps each block once and appends missing ones", () => {
  assert.deepEqual(parseCartBlockLayout(["total", "lines", "bogus", "lines"]), [
    "total",
    "lines",
    "discountCta",
    "upsell",
    "code",
  ]);
});

test("moves a block to a new index", () => {
  const moved = moveCartBlock(DEFAULT_CART_BLOCK_LAYOUT, "discountCta", 0);
  assert.equal(moved[0], "discountCta");
  assert.ok(!moved.slice(1).includes("discountCta"));
});
