import test from "node:test";
import assert from "node:assert/strict";
import { isE164, normalizeToE164 } from "./phone";

test("normalizeToE164 AU mobile", () => {
  assert.equal(normalizeToE164("0412 345 678"), "+61412345678");
  assert.equal(normalizeToE164("+61 412 345 678"), "+61412345678");
  assert.equal(normalizeToE164("412345678"), "+61412345678");
  assert.equal(normalizeToE164("61412345678"), "+61412345678");
});

test("normalizeToE164 rejects garbage", () => {
  assert.equal(normalizeToE164(""), null);
  assert.equal(normalizeToE164("123"), null);
  assert.equal(normalizeToE164(null), null);
  assert.equal(normalizeToE164("not-a-phone"), null);
  assert.equal(normalizeToE164("user@example.com"), null);
  assert.equal(normalizeToE164("+0123"), null);
  assert.equal(normalizeToE164("+61"), null);
});

test("normalizeToE164 US", () => {
  assert.equal(normalizeToE164("4155552671", "US"), "+14155552671");
  assert.equal(normalizeToE164("+1 415 555 2671", "US"), "+14155552671");
});

test("isE164", () => {
  assert.equal(isE164("+61412345678"), true);
  assert.equal(isE164("0412345678"), false);
  assert.equal(isE164("+061412345678"), false);
});
