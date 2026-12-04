import test from "node:test";
import assert from "node:assert/strict";
import {
  assertCanSendSms,
  canReceiveMarketingSms,
  canReceiveTransactionalSms,
} from "./consent";

const base = {
  id: "c1",
  ownerId: "o1",
  name: "Sam",
  phone: "+61412345678",
  smsMarketingOptIn: true,
  smsOptedOut: false,
};

test("marketing requires opt-in and not opted out", () => {
  assert.equal(canReceiveMarketingSms(base), true);
  assert.equal(canReceiveMarketingSms({ ...base, smsMarketingOptIn: false }), false);
  assert.equal(canReceiveMarketingSms({ ...base, smsOptedOut: true }), false);
});

test("transactional allows without marketing opt-in", () => {
  assert.equal(
    canReceiveTransactionalSms({ ...base, smsMarketingOptIn: false }),
    true,
  );
  assert.equal(canReceiveTransactionalSms({ ...base, smsOptedOut: true }), false);
});

test("assertCanSendSms reasons", () => {
  assert.equal(assertCanSendSms(base, "MARKETING").ok, true);
  assert.equal(
    assertCanSendSms({ ...base, smsMarketingOptIn: false }, "MARKETING").ok,
    false,
  );
  assert.equal(
    (assertCanSendSms({ ...base, smsMarketingOptIn: false }, "MARKETING") as { reason: string })
      .reason,
    "no_marketing_consent",
  );
  assert.equal(assertCanSendSms({ ...base, phone: null }, "TRANSACTIONAL").ok, false);
});
