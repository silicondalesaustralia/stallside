import test from "node:test";
import assert from "node:assert/strict";
import {
  canAttemptLiveTwilioSend,
  isSmsCreditEnforcementEnabled,
  isSmsCreditPurchaseEnabled,
  isSmsFeatureVisible,
  isSmsFeatureVisibleForOwner,
  isSmsLiveOwnerAllowlisted,
  isSmsSendingEnabled,
  isSmsTestModeEnabled,
  isSmsTestRecipientAllowed,
  parseSmsFeatureOwnerAllowlist,
  parseSmsTestRecipientAllowlist,
  smsTestSendDailyLimit,
} from "./flags";

const FLAG_KEYS = [
  "SMS_SENDING_ENABLED",
  "SMS_TEST_MODE_ENABLED",
  "SMS_CREDIT_ENFORCEMENT",
  "SMS_CREDIT_PURCHASE_ENABLED",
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

const owner = {
  ownerId: "owner_a",
  contactEmail: "jonathan@csmgdigital.com",
};
const phone = "+61400111222";

test("SMS flags default off when unset", () => {
  withEnv(
    {
      SMS_SENDING_ENABLED: undefined,
      SMS_TEST_MODE_ENABLED: undefined,
      SMS_CREDIT_ENFORCEMENT: undefined,
      SMS_CREDIT_PURCHASE_ENABLED: undefined,
      SMS_FEATURE_VISIBLE: undefined,
      SMS_FEATURE_OWNER_ALLOWLIST: undefined,
      SMS_TEST_RECIPIENT_ALLOWLIST: undefined,
    },
    () => {
      assert.equal(isSmsSendingEnabled(), false);
      assert.equal(isSmsTestModeEnabled(), false);
      assert.equal(isSmsCreditEnforcementEnabled(), false);
      assert.equal(isSmsCreditPurchaseEnabled(), false);
      assert.equal(isSmsFeatureVisible(), false);
      assert.equal(canAttemptLiveTwilioSend({ toE164: phone, owner }).ok, false);
      assert.equal(canAttemptLiveTwilioSend({ toE164: phone, owner }).reason, "sending_disabled");
    },
  );
});

test("master kill-switch blocks test recipients even when other flags on", () => {
  withEnv(
    {
      SMS_SENDING_ENABLED: undefined,
      SMS_TEST_MODE_ENABLED: "1",
      SMS_FEATURE_OWNER_ALLOWLIST: "jonathan@csmgdigital.com",
      SMS_TEST_RECIPIENT_ALLOWLIST: phone,
    },
    () => {
      assert.equal(canAttemptLiveTwilioSend({ toE164: phone, owner }).reason, "sending_disabled");
    },
  );
});

test("sending on without test mode still blocked", () => {
  withEnv(
    {
      SMS_SENDING_ENABLED: "1",
      SMS_TEST_MODE_ENABLED: undefined,
      SMS_FEATURE_OWNER_ALLOWLIST: "jonathan@csmgdigital.com",
      SMS_TEST_RECIPIENT_ALLOWLIST: phone,
    },
    () => {
      assert.equal(canAttemptLiveTwilioSend({ toE164: phone, owner }).reason, "test_mode_disabled");
    },
  );
});

test("both flags required plus owner + non-empty recipient allowlist", () => {
  withEnv(
    {
      SMS_SENDING_ENABLED: "1",
      SMS_TEST_MODE_ENABLED: "1",
      SMS_FEATURE_OWNER_ALLOWLIST: "jonathan@csmgdigital.com",
      SMS_TEST_RECIPIENT_ALLOWLIST: phone,
    },
    () => {
      const ok = canAttemptLiveTwilioSend({ toE164: phone, owner });
      assert.equal(ok.ok, true);
      assert.equal(ok.mode, "test");
    },
  );
});

test("empty recipient allowlist blocked even with both flags", () => {
  withEnv(
    {
      SMS_SENDING_ENABLED: "1",
      SMS_TEST_MODE_ENABLED: "1",
      SMS_FEATURE_OWNER_ALLOWLIST: "jonathan@csmgdigital.com",
      SMS_TEST_RECIPIENT_ALLOWLIST: undefined,
    },
    () => {
      assert.equal(
        canAttemptLiveTwilioSend({ toE164: phone, owner }).reason,
        "recipient_allowlist_required",
      );
    },
  );
});

test("owner not on allowlist blocked (no general customer sending)", () => {
  withEnv(
    {
      SMS_SENDING_ENABLED: "1",
      SMS_TEST_MODE_ENABLED: "1",
      SMS_FEATURE_VISIBLE: "1",
      SMS_FEATURE_OWNER_ALLOWLIST: "someone-else@example.com",
      SMS_TEST_RECIPIENT_ALLOWLIST: phone,
    },
    () => {
      assert.equal(isSmsFeatureVisibleForOwner(owner), true); // UI visible globally
      assert.equal(isSmsLiveOwnerAllowlisted(owner), false);
      assert.equal(
        canAttemptLiveTwilioSend({ toE164: phone, owner }).reason,
        "owner_not_allowlisted",
      );
    },
  );
});

test("recipient not on allowlist blocked", () => {
  withEnv(
    {
      SMS_SENDING_ENABLED: "1",
      SMS_TEST_MODE_ENABLED: "1",
      SMS_FEATURE_OWNER_ALLOWLIST: "jonathan@csmgdigital.com",
      SMS_TEST_RECIPIENT_ALLOWLIST: "+61400999999",
    },
    () => {
      assert.equal(
        canAttemptLiveTwilioSend({ toE164: phone, owner }).reason,
        "recipient_not_allowlisted",
      );
      assert.equal(isSmsTestRecipientAllowed("+61400999999"), true);
      assert.deepEqual(parseSmsTestRecipientAllowlist(), ["+61400999999"]);
      assert.equal(smsTestSendDailyLimit(), 5);
    },
  );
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
    },
  );
});
