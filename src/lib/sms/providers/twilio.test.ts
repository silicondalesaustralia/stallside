import test from "node:test";
import assert from "node:assert/strict";
import { createHmac } from "crypto";
import {
  buildSmsStatusCallbackUrl,
  parseTwilioFormBody,
  sendTwilioSms,
  twilioSignatureCandidateUrls,
  verifyTwilioSignature,
} from "./twilio";

function sign(authToken: string, url: string, params: Record<string, string>): string {
  const data = Object.keys(params)
    .sort()
    .reduce((acc, key) => acc + key + params[key], url);
  return createHmac("sha1", authToken).update(Buffer.from(data, "utf-8")).digest("base64");
}

test("Twilio signature validates against exact public URL", () => {
  const token = "auth_token_test";
  const url = "https://beta.vendl.app/api/webhooks/twilio/sms";
  const params = { From: "+61400000000", To: "+61411111111", Body: "STOP", MessageSid: "SM1" };
  const sig = sign(token, url, params);
  assert.equal(verifyTwilioSignature(token, sig, url, params), true);
  assert.equal(verifyTwilioSignature(token, sig, url + "?x=1", params), false);
  assert.equal(verifyTwilioSignature(token, "bad", url, params), false);
});

test("signature candidate URLs include https upgrade and forwarded host", () => {
  const urls = twilioSignatureCandidateUrls({
    requestUrl: "http://beta.vendl.app/api/webhooks/twilio/sms-status?mid=abc",
    canonicalUrl: "https://beta.vendl.app/api/webhooks/twilio/sms-status?mid=abc",
    forwardedProto: "https",
    forwardedHost: "beta.vendl.app",
  });
  assert.ok(urls.includes("https://beta.vendl.app/api/webhooks/twilio/sms-status?mid=abc"));
});

test("parseTwilioFormBody decodes plus and percent", () => {
  const params = parseTwilioFormBody("Body=Reply+STOP&From=%2B61400000000");
  assert.equal(params.Body, "Reply STOP");
  assert.equal(params.From, "+61400000000");
});

test("status callback URL embeds internal message id", () => {
  const url = buildSmsStatusCallbackUrl("https://beta.vendl.app", "msg_123");
  assert.equal(url, "https://beta.vendl.app/api/webhooks/twilio/sms-status?mid=msg_123");
});

test("sendTwilioSms definitive 4xx vs uncertain 5xx/timeout/malformed", async () => {
  const definitive = await sendTwilioSms(
    {
      accountSid: "ACxxx",
      authToken: "tok",
      toE164: "+61400000000",
      fromE164: "+61411111111",
      body: "hi",
    },
    async () => ({ status: 400, json: { message: "bad to", code: 21211 } }),
  );
  assert.equal(definitive.ok, false);
  if (!definitive.ok) assert.equal(definitive.kind, "definitive");

  const five = await sendTwilioSms(
    {
      accountSid: "ACxxx",
      authToken: "tok",
      toE164: "+61400000000",
      fromE164: "+61411111111",
      body: "hi",
    },
    async () => ({ status: 503, json: { message: "unavailable" } }),
  );
  assert.equal(five.ok, false);
  if (!five.ok) assert.equal(five.kind, "uncertain");

  const malformed = await sendTwilioSms(
    {
      accountSid: "ACxxx",
      authToken: "tok",
      toE164: "+61400000000",
      fromE164: "+61411111111",
      body: "hi",
    },
    async () => ({ status: 200, json: { status: "queued" } }),
  );
  assert.equal(malformed.ok, false);
  if (!malformed.ok) assert.equal(malformed.kind, "uncertain");

  const uncertain = await sendTwilioSms(
    {
      accountSid: "ACxxx",
      authToken: "tok",
      toE164: "+61400000000",
      fromE164: "+61411111111",
      body: "hi",
    },
    async () => {
      throw Object.assign(new Error("aborted"), { name: "AbortError", aborted: true });
    },
  );
  assert.equal(uncertain.ok, false);
  if (!uncertain.ok) assert.equal(uncertain.kind, "uncertain");
});
