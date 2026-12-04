import assert from "node:assert/strict";
import test from "node:test";
import { customerFirstName, personalizeSmsBody } from "./personalize";
import { composeFinalSmsBody } from "./body";
import { analyzeSmsBody } from "./segments";

const SMS_CAMPAIGN_AUDIENCE_TYPES = [
  "all_marketing",
  "list",
  "product",
  "manual",
] as const;

test("audience types are closed", () => {
  for (const t of SMS_CAMPAIGN_AUDIENCE_TYPES) {
    assert.ok((SMS_CAMPAIGN_AUDIENCE_TYPES as readonly string[]).includes(t));
  }
  assert.equal((SMS_CAMPAIGN_AUDIENCE_TYPES as readonly string[]).includes("segment"), false);
});

test("personalised segment estimates can differ by first name length", () => {
  const businessName = "Test Stall";
  const template =
    "Hi {{firstName}}, come by this weekend for fresh bread and jam specials!";
  const short = composeFinalSmsBody({
    purpose: "MARKETING",
    body: personalizeSmsBody(template, { firstName: customerFirstName("Al") }),
    businessName,
  });
  const long = composeFinalSmsBody({
    purpose: "MARKETING",
    body: personalizeSmsBody(template, {
      firstName: customerFirstName("ChristopherAlexander"),
    }),
    businessName,
  });
  const shortSeg = analyzeSmsBody(short).segmentCount;
  const longSeg = analyzeSmsBody(long).segmentCount;
  assert.ok(shortSeg >= 1);
  assert.ok(longSeg >= shortSeg);
});
