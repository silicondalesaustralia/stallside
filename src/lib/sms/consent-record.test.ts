import test from "node:test";
import assert from "node:assert/strict";
import {
  resolveSmsConsentEventAt,
  smsMarketingOptInPatch,
  smsMarketingOptInUpdateForExisting,
} from "./consent-record";

test("smsMarketingOptInPatch: unchecked default yields empty patch", () => {
  assert.deepEqual(smsMarketingOptInPatch(undefined, "checkout"), {});
  assert.deepEqual(smsMarketingOptInPatch(false, "checkout"), {});
});

test("smsMarketingOptInPatch: explicit opt-in records source + timestamps", () => {
  const at = new Date("2026-12-05T01:00:00.000Z");
  const patch = smsMarketingOptInPatch(true, "checkout", at);
  assert.equal(patch.smsMarketingOptIn, true);
  assert.equal(patch.smsMarketingOptInAt, at);
  assert.equal(patch.smsConsentSource, "checkout");
  assert.equal(patch.smsConsentUpdatedAt, at);
});

test("smsMarketingOptInUpdateForExisting: never demotes; never auto-opts", () => {
  assert.deepEqual(
    smsMarketingOptInUpdateForExisting(false, undefined, "checkout"),
    {},
  );
  assert.deepEqual(
    smsMarketingOptInUpdateForExisting(false, false, "checkout"),
    {},
  );
  const at = new Date("2026-12-05T02:00:00.000Z");
  const promote = smsMarketingOptInUpdateForExisting(false, true, "dashboard", at);
  assert.equal(promote.smsMarketingOptIn, true);
  assert.equal(promote.smsConsentSource, "dashboard");

  const already = smsMarketingOptInUpdateForExisting(true, true, "checkout", at);
  assert.equal(already.smsMarketingOptIn, undefined);
  assert.equal(already.smsConsentSource, "checkout");
});

test("resolveSmsConsentEventAt: prefers Twilio DateSent for VEN-14 ordering", () => {
  const fallback = new Date("2026-12-05T12:00:00.000Z");
  const fromDateSent = resolveSmsConsentEventAt(
    { DateSent: "Thu, 04 Dec 2026 10:00:00 +0000" },
    fallback,
  );
  assert.equal(fromDateSent.toISOString(), "2026-12-04T10:00:00.000Z");

  const missing = resolveSmsConsentEventAt({}, fallback);
  assert.equal(missing.toISOString(), fallback.toISOString());

  const bad = resolveSmsConsentEventAt({ DateSent: "not-a-date" }, fallback);
  assert.equal(bad.toISOString(), fallback.toISOString());
});
