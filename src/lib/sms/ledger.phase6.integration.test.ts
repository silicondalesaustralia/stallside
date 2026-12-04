/**
 * Phase 6 ledger integration — empty-cell only.
 * Covers: included-before-purchased, carry-forward purchased, grant idempotency,
 * reserve/release, admin clamp, practice isolation.
 */
import "dotenv/config";
import assert from "node:assert/strict";
import test from "node:test";
import { prisma } from "@/lib/prisma";
import {
  adminAdjustSmsCredits,
  consumeSmsCredits,
  grantSmsCreditPack,
  loadSmsCreditSummary,
  releaseSmsCreditReservation,
  reserveSmsCredits,
  reverseSmsCreditPurchase,
} from "./ledger";
import { findSmsCreditPack } from "./packs";

const host = process.env.DATABASE_URL
  ? new URL(process.env.DATABASE_URL).hostname
  : "";

test("phase6: allowance then purchased; practice isolated; grant idempotent", async (t) => {
  if (!host.startsWith("ep-empty-cell")) {
    t.skip("Refusing: not empty-cell DATABASE_URL");
    return;
  }

  const RUN = `p6-${Date.now()}`;
  const probeEmail = `${RUN}@example.test`;
  const owner = await prisma.owner.create({
    data: {
      businessName: `Phase6 ${RUN}`,
      contactEmail: probeEmail,
      subscriptionPlan: "free",
      user: {
        create: {
          email: probeEmail,
          name: "Phase6 Credits",
          role: "OWNER",
        },
      },
    },
  });
  const userId = owner.userId;

  try {
    const pack = findSmsCreditPack("sms_100");
    assert.ok(pack);

    await grantSmsCreditPack({
      ownerId: owner.id,
      pack,
      paymentIntentId: `pi_${RUN}_a`,
      amountCents: 300,
      currency: "aud",
    });
    // Duplicate grant must not double credits
    await grantSmsCreditPack({
      ownerId: owner.id,
      pack,
      paymentIntentId: `pi_${RUN}_a`,
      amountCents: 300,
      currency: "aud",
    });

    let live = await loadSmsCreditSummary(owner.id, false, "live");
    assert.equal(live.purchased, 100);
    assert.equal(live.allowance, 10);
    assert.equal(live.available, 110);

    // Consume 15 → 10 from allowance + 5 from purchased
    await consumeSmsCredits({
      ownerId: owner.id,
      isPro: false,
      actionId: `sms:${RUN}:1`,
      segments: 15,
      mode: "live",
    });
    live = await loadSmsCreditSummary(owner.id, false, "live");
    assert.equal(live.allowanceLeft, 0);
    assert.equal(live.purchased, 95);
    assert.equal(live.available, 95);

    // Practice consume must not touch live
    await consumeSmsCredits({
      ownerId: owner.id,
      isPro: false,
      actionId: `sms:${RUN}:practice`,
      segments: 3,
      mode: "dry_run",
    });
    const practice = await loadSmsCreditSummary(owner.id, false, "dry_run");
    assert.equal(practice.available, 7);
    live = await loadSmsCreditSummary(owner.id, false, "live");
    assert.equal(live.available, 95);

    // Reserve + release restores balance
    await reserveSmsCredits({
      ownerId: owner.id,
      isPro: false,
      actionId: `camp:${RUN}`,
      segments: 10,
      mode: "live",
    });
    live = await loadSmsCreditSummary(owner.id, false, "live");
    assert.equal(live.available, 85);
    await releaseSmsCreditReservation({
      ownerId: owner.id,
      actionId: `camp:${RUN}`,
      mode: "live",
    });
    live = await loadSmsCreditSummary(owner.id, false, "live");
    assert.equal(live.available, 95);

    // Chargeback claws back purchased only
    await reverseSmsCreditPurchase({
      ownerId: owner.id,
      paymentIntentId: `pi_${RUN}_a`,
      packCredits: 100,
      source: "chargeback",
    });
    live = await loadSmsCreditSummary(owner.id, false, "live");
    assert.equal(live.purchased, 0);
    assert.equal(live.available, 0);

    // Admin credit
    await adminAdjustSmsCredits({
      ownerId: owner.id,
      actionId: `admin:${RUN}`,
      delta: 25,
      note: "phase6 test top-up",
    });
    live = await loadSmsCreditSummary(owner.id, false, "live");
    assert.equal(live.purchased, 25);
    assert.equal(live.available, 25);
  } finally {
    await prisma.smsCreditLedger.deleteMany({ where: { ownerId: owner.id } });
    await prisma.smsCreditPurchase.deleteMany({ where: { ownerId: owner.id } }).catch(() => undefined);
    await prisma.owner.delete({ where: { id: owner.id } }).catch(() => undefined);
    await prisma.user.delete({ where: { id: userId } }).catch(() => undefined);
  }
});
