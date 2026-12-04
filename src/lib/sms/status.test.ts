import test from "node:test";
import assert from "node:assert/strict";
import { canProgressSmsStatus, mapTwilioMessageStatus, SMS_STATUS } from "./status";

test("mapTwilioMessageStatus covers common Twilio values", () => {
  assert.equal(mapTwilioMessageStatus("queued"), SMS_STATUS.QUEUED);
  assert.equal(mapTwilioMessageStatus("sent"), SMS_STATUS.SENT);
  assert.equal(mapTwilioMessageStatus("delivered"), SMS_STATUS.DELIVERED);
  assert.equal(mapTwilioMessageStatus("undelivered"), SMS_STATUS.FAILED);
  assert.equal(mapTwilioMessageStatus("nope"), null);
});

test("status progression never regresses", () => {
  assert.equal(canProgressSmsStatus(SMS_STATUS.QUEUED, SMS_STATUS.SENT), true);
  assert.equal(canProgressSmsStatus(SMS_STATUS.SENT, SMS_STATUS.DELIVERED), true);
  assert.equal(canProgressSmsStatus(SMS_STATUS.DELIVERED, SMS_STATUS.SENT), false);
  assert.equal(canProgressSmsStatus(SMS_STATUS.DELIVERED, SMS_STATUS.FAILED), false);
  assert.equal(canProgressSmsStatus(SMS_STATUS.FAILED, SMS_STATUS.DELIVERED), false);
  assert.equal(canProgressSmsStatus(SMS_STATUS.UNCERTAIN, SMS_STATUS.DELIVERED), true);
});
