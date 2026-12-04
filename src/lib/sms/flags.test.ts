import test from "node:test";
import assert from "node:assert/strict";
import {
  canAttemptLiveTwilioSend,
  isSmsCreditEnforcementEnabled,
  isSmsFeatureVisible,
  isSmsFeatureVisibleForOwner,
  isSmsSendingEnabled,
  isSmsTestRecipientAllowed,
  parseSmsFeatureOwnerAllowlist,
  parseSmsTestRecipientAllowlist,
  smsTestSendDailyLimit,
} from "./flags";

const FLAG_KEYS = [
  "SMS_SENDING_ENABLED",
  "SMS_CREDIT_ENFORCEMENT",
  "SMS_FEATURE_VISIBLE",
  "SMS_FEATURE_OWNER_ALLOWLIST",
  "SMS_TEST_RECIPIENT_ALLOWLIST",
  "SMS_TEST_SEND_DAILY_LIMIT",
] as const;

function withEnv(values: Partial<Record<(typeof FLAG_KEYS)[number], string | undefined>>, fn: () => void) {
  const prev = Object.fromEntries(FLAG_KEYS.map((k) => [k, process.env[k]]));
  try {
    for (const k of FLAG_KEYS) {
      const v = values[k];
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
    fn();
  } finally {
    for (const k of FLAG_KEYS) {
      if (prev[k] === undefined) delete process.env[k];
      else process.env[k] = prev[k]!;
    }
  }
}

test("SMS flags default off when unset", () => {
  withEnv(
    {
      SMS_SENDING_ENABLED: undefined,
      SMS_CREDIT_ENFORCEMENT: undefined,
      SMS_FEATURE_VISIBLE: undefined,
      SMS_FEATURE_OWNER_ALLOWLIST: undefined,
      SMS_TEST_RECIPIENT_ALLOWLIST: undefined,
    },
    () => {
      assert.equal(isSmsSendingEnabled(), false);
      assert.equal(isSmsCreditEnforcementEnabled(), false);
      assert.equal(isSmsFeatureVisible(), false);
      assert.equal(
        isSmsFeatureVisibleForOwner({
          ownerId: "owner_a",
          contactEmail: "jonathan@csmgdigital.com",
        }),
        false,
      );
      assert.equal(canAttemptLiveTwilioSend("+61400000001").ok, false);
    },
  );
});

test("SMS flags accept 1/true/yes/on", () => {
  withEnv({ SMS_FEATURE_VISIBLE: undefined }, () => {
    for (const v of ["1", "true", "YES", "on"]) {
      process.env.SMS_FEATURE_VISIBLE = v;
      assert.equal(isSmsFeatureVisible(), true, v);
    }
    process.env.SMS_FEATURE_VISIBLE = "0";
    assert.equal(isSmsFeatureVisible(), false);
  });
});

test("owner allowlist matches id, email, or stand slug", () => {
  withEnv(
    {
      SMS_FEATURE_VISIBLE: undefined,
      SMS_FEATURE_OWNER_ALLOWLIST:
        "jonathan@csmgdigital.com, jono@silicondales.com, green-valley-baked-goods",
    },
    () => {
      assert.deepEqual(parseSmsFeatureOwnerAllowlist(), [
        "jonathan@csmgdigital.com",
        "jono@silicondales.com",
        "green-valley-baked-goods",
      ]);
      assert.equal(
        isSmsFeatureVisibleForOwner({
          ownerId: "cm_other",
          contactEmail: "Jonathan@CsmgDigital.com",
        }),
        true,
      );
      assert.equal(
        isSmsFeatureVisibleForOwner({
          ownerId: "cm_jono",
          userEmail: "jono@silicondales.com",
        }),
        true,
      );
      assert.equal(
        isSmsFeatureVisibleForOwner({
          ownerId: "cm_x",
          standSlugs: ["green-valley-baked-goods"],
        }),
        true,
      );
      assert.equal(
        isSmsFeatureVisibleForOwner({
          ownerId: "cm_random",
          contactEmail: "customer@example.com",
          standSlugs: ["someone-else"],
        }),
        false,
      );
    },
  );
});

test("global SMS_FEATURE_VISIBLE overrides allowlist for local dogfood", () => {
  withEnv(
    {
      SMS_FEATURE_VISIBLE: "1",
      SMS_FEATURE_OWNER_ALLOWLIST: "",
    },
    () => {
      assert.equal(
        isSmsFeatureVisibleForOwner({
          ownerId: "anyone",
          contactEmail: "anyone@example.com",
        }),
        true,
      );
    },
  );
});

test("test recipient allowlist gates Twilio while sending off", () => {
  withEnv(
    {
      SMS_SENDING_ENABLED: undefined,
      SMS_TEST_RECIPIENT_ALLOWLIST: "+61400111222, +61400333444",
      SMS_TEST_SEND_DAILY_LIMIT: "3",
    },
    () => {
      assert.deepEqual(parseSmsTestRecipientAllowlist(), ["+61400111222", "+61400333444"]);
      assert.equal(isSmsTestRecipientAllowed("+61400111222"), true);
      assert.equal(isSmsTestRecipientAllowed("+61400999999"), false);
      assert.equal(canAttemptLiveTwilioSend("+61400111222").mode, "test");
      assert.equal(canAttemptLiveTwilioSend("+61400999999").ok, false);
      assert.equal(smsTestSendDailyLimit(), 3);
    },
  );
});

test("kill-switch: sending off + empty test allowlist blocks live", () => {
  withEnv(
    {
      SMS_SENDING_ENABLED: undefined,
      SMS_TEST_RECIPIENT_ALLOWLIST: undefined,
    },
    () => {
      assert.equal(canAttemptLiveTwilioSend("+61400111222").reason, "sending_disabled");
    },
  );
});
