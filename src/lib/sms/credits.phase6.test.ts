import "dotenv/config";
import assert from "node:assert/strict";
import test from "node:test";
import {
  creditCurrency,
  configuredFreeMonthlySms,
  configuredProMonthlySms,
  placeholderSmsPackPrices,
  smsLowCreditWarnThreshold,
} from "./commercial-config";
import {
  findSmsCreditPack,
  formatSmsAllowanceResetDate,
  formatSmsPackPrice,
  monthlySmsAllowance,
  nextSmsAllowanceResetAt,
  smsCreditPackName,
  smsCreditPacks,
  smsCreditPeriodKey,
} from "./packs";
import { isSmsCreditPurchaseEnabled } from "./flags";

test("commercial placeholders are configurable and marked non-final", () => {
  assert.equal(configuredFreeMonthlySms(), 10);
  assert.equal(configuredProMonthlySms(), 100);
  assert.equal(monthlySmsAllowance(false), 10);
  assert.equal(monthlySmsAllowance(true), 100);
  assert.equal(smsLowCreditWarnThreshold(), 20);
  const packs = smsCreditPacks();
  assert.deepEqual(
    packs.map((p) => p.credits),
    [100, 500, 2000],
  );
  const prices = placeholderSmsPackPrices();
  assert.ok(prices.sms_100.AUD > 0);
  assert.equal(findSmsCreditPack("sms_500")?.credits, 500);
  assert.equal(findSmsCreditPack("nope"), null);
  assert.equal(smsCreditPackName(packs[0]!), "100 SMS credits");
  assert.equal(formatSmsPackPrice(packs[0]!, "AUD").startsWith("A$"), true);
  assert.equal(creditCurrency("usd"), "USD");
  assert.equal(creditCurrency("NZD"), "AUD");
});

test("purchase kill-switch defaults OFF", () => {
  const prev = process.env.SMS_CREDIT_PURCHASE_ENABLED;
  delete process.env.SMS_CREDIT_PURCHASE_ENABLED;
  try {
    assert.equal(isSmsCreditPurchaseEnabled(), false);
  } finally {
    if (prev === undefined) delete process.env.SMS_CREDIT_PURCHASE_ENABLED;
    else process.env.SMS_CREDIT_PURCHASE_ENABLED = prev;
  }
});

test("period key and next allowance reset use Adelaide calendar", () => {
  assert.equal(smsCreditPeriodKey(new Date("2026-10-31T14:00:00Z")), "2026-11");
  assert.equal(smsCreditPeriodKey(new Date("2026-10-31T13:00:00Z")), "2026-10");
  const reset = nextSmsAllowanceResetAt(new Date("2026-11-15T00:00:00Z"));
  assert.equal(smsCreditPeriodKey(reset), "2026-12");
  assert.ok(formatSmsAllowanceResetDate(new Date("2026-11-15T00:00:00Z")).length > 0);
});

test("insufficient / low credit helpers", async () => {
  const { smsInsufficientCredits } = await import("./ledger");
  const summary = {
    allowance: 100,
    allowanceUsed: 90,
    allowanceLeft: 10,
    purchased: 5,
    available: 15,
    lowCredit: true,
    nextAllowanceResetAt: new Date(),
    nextAllowanceResetLabel: "1 Dec 2026",
  };
  const soft = smsInsufficientCredits(summary, 20, { enforce: false });
  assert.equal(soft.ok, true);
  assert.equal(soft.warn, true);
  assert.ok(soft.message);

  const hard = smsInsufficientCredits(summary, 20, { enforce: true });
  assert.equal(hard.ok, false);
  assert.equal(hard.warn, true);

  const ok = smsInsufficientCredits(
    { ...summary, available: 50, lowCredit: false, allowanceLeft: 45, purchased: 5 },
    10,
    { enforce: true },
  );
  assert.equal(ok.ok, true);
});
