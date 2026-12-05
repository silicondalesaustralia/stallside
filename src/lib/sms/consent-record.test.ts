import test from "node:test";
import assert from "node:assert/strict";
import {
  isExplicitSmsMarketingOptIn,
  resolveSmsConsentEventAt,
  smsMarketingOptInPatch,
  smsMarketingOptInUpdateForExisting,
} from "./consent-record";

test("isExplicitSmsMarketingOptIn: only boolean true", () => {
  assert.equal(isExplicitSmsMarketingOptIn(true), true);
  assert.equal(isExplicitSmsMarketingOptIn(false), false);
  assert.equal(isExplicitSmsMarketingOptIn(1), false);
  assert.equal(isExplicitSmsMarketingOptIn("true"), false);
  assert.equal(isExplicitSmsMarketingOptIn("on"), false);
  assert.equal(isExplicitSmsMarketingOptIn(undefined), false);
});

test("smsMarketingOptInPatch: requires explicit true + normalised phone", () => {
  assert.deepEqual(smsMarketingOptInPatch(undefined, "checkout", "+61400000000"), {});
  assert.deepEqual(smsMarketingOptInPatch(false, "checkout", "+61400000000"), {});
  assert.deepEqual(smsMarketingOptInPatch(true, "checkout", "not-a-phone"), {});
  const at = new Date("2026-12-05T01:00:00.000Z");
  const patch = smsMarketingOptInPatch(true, "checkout", "+61 400 000 000", at);
  assert.equal(patch.smsMarketingOptIn, true);
  assert.equal(patch.phone, "+61400000000");
  assert.equal(patch.smsConsentSource, "checkout");
});

test("smsMarketingOptInUpdateForExisting: STOP blocks; phone association", () => {
  assert.deepEqual(
    smsMarketingOptInUpdateForExisting(
      { smsMarketingOptIn: false, smsOptedOut: true, phone: "+61400000001" },
      true,
      "checkout",
      "+61400000001",
    ),
    {},
  );

  const at = new Date("2026-12-05T02:00:00.000Z");
  const switched = smsMarketingOptInUpdateForExisting(
    { smsMarketingOptIn: false, smsOptedOut: false, phone: "+61400000001" },
    true,
    "checkout",
    "+61400000002",
    at,
  );
  assert.equal(switched.smsMarketingOptIn, true);
  assert.equal(switched.phone, "+61400000002");
});

test("resolveSmsConsentEventAt: no receipt-time fallback", () => {
  const fromDateSent = resolveSmsConsentEventAt({
    DateSent: "Thu, 04 Dec 2026 10:00:00 +0000",
  });
  assert.equal(fromDateSent?.toISOString(), "2026-12-04T10:00:00.000Z");
  assert.equal(resolveSmsConsentEventAt({}), null);
  assert.equal(resolveSmsConsentEventAt({ DateSent: "not-a-date" }), null);
});
