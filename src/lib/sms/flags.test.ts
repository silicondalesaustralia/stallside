import test from "node:test";
import assert from "node:assert/strict";
import {
  isSmsCreditEnforcementEnabled,
  isSmsFeatureVisible,
  isSmsSendingEnabled,
} from "./flags";

test("SMS flags default off when unset", () => {
  const keys = ["SMS_SENDING_ENABLED", "SMS_CREDIT_ENFORCEMENT", "SMS_FEATURE_VISIBLE"] as const;
  const prev = Object.fromEntries(keys.map((k) => [k, process.env[k]]));
  try {
    for (const k of keys) delete process.env[k];
    assert.equal(isSmsSendingEnabled(), false);
    assert.equal(isSmsCreditEnforcementEnabled(), false);
    assert.equal(isSmsFeatureVisible(), false);
  } finally {
    for (const k of keys) {
      if (prev[k] === undefined) delete process.env[k];
      else process.env[k] = prev[k]!;
    }
  }
});

test("SMS flags accept 1/true/yes/on", () => {
  const prev = process.env.SMS_FEATURE_VISIBLE;
  try {
    for (const v of ["1", "true", "YES", "on"]) {
      process.env.SMS_FEATURE_VISIBLE = v;
      assert.equal(isSmsFeatureVisible(), true, v);
    }
    process.env.SMS_FEATURE_VISIBLE = "0";
    assert.equal(isSmsFeatureVisible(), false);
  } finally {
    if (prev === undefined) delete process.env.SMS_FEATURE_VISIBLE;
    else process.env.SMS_FEATURE_VISIBLE = prev;
  }
});
