import test from "node:test";
import assert from "node:assert/strict";
import { smsSegmentCount } from "./segments";

test("gsm single segment", () => {
  assert.equal(smsSegmentCount("Hello world"), 1);
});

test("gsm multi segment", () => {
  const body = "a".repeat(161);
  assert.equal(smsSegmentCount(body), 2);
});

test("ucs-2 emoji needs more segments", () => {
  assert.equal(smsSegmentCount("你好"), 1);
  const long = "😀".repeat(71);
  assert.ok(smsSegmentCount(long) >= 2);
});
