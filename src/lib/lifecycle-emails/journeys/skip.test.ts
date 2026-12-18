import assert from "node:assert/strict";
import { afterEach, describe, it } from "node:test";
import { journeyEmail } from "./catalog";
import { journeySkipReason } from "./skip";
import type { Adoption } from "./types";

const KEYS = ["LIFECYCLE_DFY_LIVE"] as const;

const noAdoption: Adoption = {
  paymentsConnected: false,
  preOrdersOrSubscriptions: false,
  costingUsed: false,
  pricingUsed: false,
  websitePublished: false,
  socialConnected: false,
  videoUsed: false,
};

afterEach(() => {
  for (const key of KEYS) delete process.env[key];
});

describe("journeySkipReason", () => {
  it("skips DFY emails when DFY is off", () => {
    const email = journeyEmail("free_d48");
    assert.ok(email);
    assert.equal(journeySkipReason(email, null), "dfy_off");
    process.env.LIFECYCLE_DFY_LIVE = "1";
    assert.equal(journeySkipReason(email, null), null);
  });

  it("still sends Social coming-soon emails (no Social suppress gate)", () => {
    for (const key of ["free_d38", "free_d43", "pro_d23", "pro_d28"] as const) {
      const email = journeyEmail(key);
      assert.ok(email, key);
      assert.equal(journeySkipReason(email, noAdoption), null, key);
    }
  });
});
