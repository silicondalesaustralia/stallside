import test from "node:test";
import assert from "node:assert/strict";
import "dotenv/config";
import { prisma } from "@/lib/prisma";
import { sendOwnerSmsDryRun } from "./send";
import { DRY_RUN_REASON, loadSmsCreditSummary } from "./ledger";

const host = process.env.DATABASE_URL
  ? new URL(process.env.DATABASE_URL).hostname
  : "";

test("dry-run send: isolation, concurrent idempotency, credit reconciliation", async (t) => {
  if (!host.startsWith("ep-empty-cell")) {
    t.skip("Refusing: not empty-cell DATABASE_URL");
    return;
  }

  const stamp = Date.now();
  const createdCustomerIds: string[] = [];
  const createdMessageIds: string[] = [];
  const createdThreadIds: string[] = [];
  const createdLedgerIds: string[] = [];
  let otherOwnerId: string | null = null;
  let otherUserId: string | null = null;

  const owner = await prisma.owner.findFirst({ include: { user: true } });
  assert.ok(owner, "synthetic owner required");

  const probeEmail = `iso.probe.${stamp}@example.com`;
  const otherOwner = await prisma.owner.create({
    data: {
      businessName: "Isolation Probe Stand",
      contactEmail: probeEmail,
      user: {
        create: {
          email: probeEmail,
          name: "Iso Probe",
          role: "OWNER",
        },
      },
    },
  });
  otherOwnerId = otherOwner.id;
  otherUserId = otherOwner.userId;

  const optedIn = await prisma.customer.create({
    data: {
      ownerId: owner.id,
      name: "SMS Opt-In",
      phone: `+61400${String(stamp).slice(-6)}01`,
      email: `sms.optin.${stamp}@example.com`,
      smsMarketingOptIn: true,
      smsMarketingOptInAt: new Date(),
    },
  });
  const optedOut = await prisma.customer.create({
    data: {
      ownerId: owner.id,
      name: "SMS Opt-Out",
      phone: `+61400${String(stamp).slice(-6)}02`,
      email: `sms.optout.${stamp}@example.com`,
      smsMarketingOptIn: true,
      smsOptedOut: true,
      smsOptedOutAt: new Date(),
    },
  });
  const foreign = await prisma.customer.create({
    data: {
      ownerId: otherOwner.id,
      name: "Foreign",
      phone: `+61400${String(stamp).slice(-6)}03`,
      email: `sms.foreign.${stamp}@example.com`,
      smsMarketingOptIn: true,
    },
  });
  createdCustomerIds.push(optedIn.id, optedOut.id, foreign.id);

  t.after(async () => {
    // Cleanup ONLY records created by this run (by collected ids / stamp-scoped keys).
    if (createdMessageIds.length) {
      await prisma.smsMessage.deleteMany({ where: { id: { in: createdMessageIds } } });
    }
    await prisma.smsMessage.deleteMany({
      where: {
        ownerId: { in: [owner.id, otherOwner.id].filter(Boolean) as string[] },
        idempotencyKey: { startsWith: `test-${stamp}` },
      },
    });
    if (createdThreadIds.length) {
      await prisma.smsThread.deleteMany({ where: { id: { in: createdThreadIds } } });
    }
    await prisma.smsThread.deleteMany({
      where: {
        ownerId: { in: [owner.id, otherOwner.id] },
        peerE164: {
          in: [optedIn.phone, optedOut.phone, foreign.phone].filter(Boolean) as string[],
        },
      },
    });
    if (createdLedgerIds.length) {
      await prisma.smsCreditLedger.deleteMany({ where: { id: { in: createdLedgerIds } } });
    }
    await prisma.smsCreditLedger.deleteMany({
      where: {
        ownerId: { in: [owner.id, otherOwner.id] },
        actionId: { startsWith: `sms:test-${stamp}` },
      },
    });
    await prisma.customer.deleteMany({ where: { id: { in: createdCustomerIds } } });
    if (otherUserId) await prisma.user.delete({ where: { id: otherUserId } }).catch(() => undefined);
    if (otherOwnerId) await prisma.owner.delete({ where: { id: otherOwnerId } }).catch(() => undefined);
  });

  const liveBefore = await loadSmsCreditSummary(owner.id, false, "live");
  const dryBefore = await loadSmsCreditSummary(owner.id, false, "dry_run");

  const blockedOut = await sendOwnerSmsDryRun({
    ownerId: owner.id,
    customerId: optedOut.id,
    body: "Should not send",
    purpose: "MARKETING",
    businessName: owner.businessName,
    idempotencyKey: `test-${stamp}-out`,
  });
  assert.equal(blockedOut.ok, false);
  if (!blockedOut.ok) assert.equal(blockedOut.reason, "opted_out");

  const blockedTenant = await sendOwnerSmsDryRun({
    ownerId: owner.id,
    customerId: foreign.id,
    body: "Cross tenant",
    purpose: "MARKETING",
    businessName: owner.businessName,
    idempotencyKey: `test-${stamp}-x`,
  });
  assert.equal(blockedTenant.ok, false);

  const key = `test-${stamp}-ok`;
  const body = "Dry-run hello from Phase 1";
  const ok = await sendOwnerSmsDryRun({
    ownerId: owner.id,
    customerId: optedIn.id,
    body,
    purpose: "MARKETING",
    businessName: owner.businessName,
    idempotencyKey: key,
  });
  assert.equal(ok.ok, true);
  if (!ok.ok) return;
  assert.equal(ok.provider, "DRY_RUN");
  assert.equal(ok.status, "DRY_RUN");
  createdMessageIds.push(ok.messageId);

  const dup = await sendOwnerSmsDryRun({
    ownerId: owner.id,
    customerId: optedIn.id,
    body,
    purpose: "MARKETING",
    businessName: owner.businessName,
    idempotencyKey: key,
  });
  assert.equal(dup.ok, true);
  if (dup.ok) {
    assert.equal(dup.messageId, ok.messageId);
    assert.equal(dup.replayed, true);
  }

  // Same key, different payload → conflict
  const conflict = await sendOwnerSmsDryRun({
    ownerId: owner.id,
    customerId: optedIn.id,
    body: "Different body for same key",
    purpose: "MARKETING",
    businessName: owner.businessName,
    idempotencyKey: key,
  });
  assert.equal(conflict.ok, false);
  if (!conflict.ok) assert.equal(conflict.reason, "idempotency_conflict");

  const row = await prisma.smsMessage.findFirst({
    where: { id: ok.messageId, ownerId: owner.id },
  });
  assert.ok(row);
  assert.equal(row?.provider, "DRY_RUN");
  assert.ok(row?.body.includes("Reply STOP to unsubscribe"));
  assert.ok(row?.body.toLowerCase().includes(owner.businessName.toLowerCase()) || row?.body.includes(body));

  const msgCount = await prisma.smsMessage.count({
    where: { ownerId: owner.id, idempotencyKey: key },
  });
  assert.equal(msgCount, 1);

  const ledgerConsume = await prisma.smsCreditLedger.findMany({
    where: { ownerId: owner.id, actionId: `sms:${key}` },
  });
  createdLedgerIds.push(...ledgerConsume.map((r) => r.id));
  assert.equal(ledgerConsume.length, 1);
  assert.equal(ledgerConsume[0]?.reason, DRY_RUN_REASON);
  assert.equal(ledgerConsume[0]?.delta, -ok.segmentCount);

  // Live customer credits must be unchanged by dry-run.
  const liveAfter = await loadSmsCreditSummary(owner.id, false, "live");
  assert.equal(liveAfter.available, liveBefore.available);
  assert.equal(liveAfter.allowanceUsed, liveBefore.allowanceUsed);
  assert.equal(liveAfter.purchased, liveBefore.purchased);

  const dryAfter = await loadSmsCreditSummary(owner.id, false, "dry_run");
  assert.equal(dryAfter.available, dryBefore.available - ok.segmentCount);
  assert.equal(dryAfter.allowanceUsed, dryBefore.allowanceUsed + ok.segmentCount);

  // Concurrent duplicates: one message, one debit, no refund rows.
  const concurrentKey = `test-${stamp}-concurrent`;
  const concurrentBody = "Concurrent dry-run body";
  const results = await Promise.all(
    Array.from({ length: 8 }, () =>
      sendOwnerSmsDryRun({
        ownerId: owner.id,
        customerId: optedIn.id,
        body: concurrentBody,
        purpose: "MARKETING",
        businessName: owner.businessName,
        idempotencyKey: concurrentKey,
      }),
    ),
  );
  assert.ok(results.every((r) => r.ok));
  const ids = new Set(results.map((r) => (r.ok ? r.messageId : "")));
  assert.equal(ids.size, 1);
  const concurrentId = [...ids][0]!;
  createdMessageIds.push(concurrentId);

  const concurrentMsgs = await prisma.smsMessage.count({
    where: { ownerId: owner.id, idempotencyKey: concurrentKey },
  });
  assert.equal(concurrentMsgs, 1);

  const concurrentLedger = await prisma.smsCreditLedger.findMany({
    where: { ownerId: owner.id, actionId: `sms:${concurrentKey}` },
  });
  createdLedgerIds.push(...concurrentLedger.map((r) => r.id));
  const debit = concurrentLedger.filter((r) => r.delta < 0);
  const refund = concurrentLedger.filter((r) => r.source.includes("refund") || r.delta > 0);
  assert.equal(debit.length, 1);
  assert.equal(refund.length, 0);
  assert.equal(
    debit.reduce((s, r) => s + r.delta, 0),
    -1 * (results[0]!.ok ? results[0].segmentCount : 1),
  );

  const liveFinal = await loadSmsCreditSummary(owner.id, false, "live");
  assert.equal(liveFinal.available, liveBefore.available);

  const leaked = await prisma.smsMessage.findFirst({
    where: { ownerId: otherOwner.id, body: { contains: "Dry-run hello" } },
  });
  assert.equal(leaked, null);
});
