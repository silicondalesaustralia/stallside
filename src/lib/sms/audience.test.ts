import test from "node:test";
import assert from "node:assert/strict";
import {
  countSmsAudience,
  filterSmsAudience,
  searchSmsAudience,
  smsActivityMode,
  smsAudienceEligibility,
  sortSmsAudienceForCompose,
} from "./audience";

const base = {
  id: "1",
  name: "Amy Grower",
  email: "amy@farm.example",
  phone: "+61411111111",
  smsMarketingOptIn: true,
  smsOptedOut: false,
};

test("eligible marketing needs valid E.164 + opt-in + not opted out + not suppressed", () => {
  assert.equal(smsAudienceEligibility(base).eligibleMarketing, true);
  assert.equal(smsAudienceEligibility({ ...base, phone: null }).eligibleMarketing, false);
  assert.equal(
    smsAudienceEligibility({ ...base, phone: "not-a-phone" }).eligibleMarketing,
    false,
  );
  assert.equal(
    smsAudienceEligibility({ ...base, smsMarketingOptIn: false }).eligibleMarketing,
    false,
  );
  assert.equal(
    smsAudienceEligibility({ ...base, smsOptedOut: true }).eligibleMarketing,
    false,
  );
  assert.equal(
    smsAudienceEligibility({ ...base, platformSuppressed: true }).eligibleMarketing,
    false,
  );
  assert.match(
    smsAudienceEligibility({ ...base, platformSuppressed: true }).marketingBlockReason ?? "",
    /platform/i,
  );
});

test("transactional allows opt-in false but not opted out / invalid phone / suppressed", () => {
  assert.equal(
    smsAudienceEligibility({ ...base, smsMarketingOptIn: false }).eligibleTransactional,
    true,
  );
  assert.equal(
    smsAudienceEligibility({ ...base, smsOptedOut: true }).eligibleTransactional,
    false,
  );
  assert.equal(
    smsAudienceEligibility({ ...base, platformSuppressed: true }).eligibleTransactional,
    false,
  );
});

test("search, filters, sort eligible first", () => {
  const customers = [
    base,
    {
      id: "2",
      name: "Ben Baker",
      email: "ben@bakery.example",
      phone: null,
      smsMarketingOptIn: false,
      smsOptedOut: false,
    },
    {
      id: "3",
      name: "Cara",
      email: null,
      phone: "+61422222222",
      smsMarketingOptIn: false,
      smsOptedOut: false,
    },
    {
      id: "4",
      name: "Dan",
      email: "dan@ex.com",
      phone: "+61433333333",
      smsMarketingOptIn: true,
      smsOptedOut: true,
    },
  ];
  assert.equal(searchSmsAudience(customers, "baker").length, 1);
  assert.equal(filterSmsAudience(customers, "eligible_marketing").length, 1);
  assert.equal(filterSmsAudience(customers, "missing_phone").length, 1);
  assert.equal(filterSmsAudience(customers, "no_consent").length, 1);
  assert.equal(filterSmsAudience(customers, "opted_out").length, 1);
  const counts = countSmsAudience(customers);
  assert.equal(counts.eligibleMarketing, 1);
  assert.equal(counts.missingPhone, 1);
  const sorted = sortSmsAudienceForCompose(customers, "MARKETING");
  assert.equal(sorted[0]?.id, "1");
});

test("activity mode distinguishes practice / test / live / unknown", () => {
  assert.equal(smsActivityMode({ provider: "DRY_RUN" }), "practice");
  assert.equal(
    smsActivityMode({ provider: "TWILIO", attribution: "owner_outbound_test" }),
    "test",
  );
  assert.equal(smsActivityMode({ provider: "TWILIO", idempotencyKey: "test:abc" }), "test");
  assert.equal(
    smsActivityMode({ provider: "TWILIO", attribution: "owner_outbound" }),
    "live",
  );
  assert.equal(smsActivityMode({ provider: "OTHER", attribution: "legacy" }), "unknown");
});
