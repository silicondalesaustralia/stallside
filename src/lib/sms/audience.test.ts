import test from "node:test";
import assert from "node:assert/strict";
import {
  countSmsAudience,
  filterSmsAudience,
  searchSmsAudience,
  smsAudienceEligibility,
} from "./audience";

const base = {
  id: "1",
  name: "Amy Grower",
  email: "amy@farm.example",
  phone: "+61411111111",
  smsMarketingOptIn: true,
  smsOptedOut: false,
};

test("eligible marketing needs phone + opt-in + not opted out", () => {
  assert.equal(smsAudienceEligibility(base).eligibleMarketing, true);
  assert.equal(
    smsAudienceEligibility({ ...base, phone: null }).eligibleMarketing,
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
});

test("transactional allows opt-in false but not opted out / missing phone", () => {
  assert.equal(
    smsAudienceEligibility({ ...base, smsMarketingOptIn: false }).eligibleTransactional,
    true,
  );
  assert.equal(
    smsAudienceEligibility({ ...base, smsOptedOut: true }).eligibleTransactional,
    false,
  );
});

test("search and filters", () => {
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
  assert.deepEqual(counts, {
    all: 4,
    eligibleMarketing: 1,
    missingPhone: 1,
    optedOut: 1,
    noConsent: 1,
  });
});
