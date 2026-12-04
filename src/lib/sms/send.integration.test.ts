import test from "node:test";
import assert from "node:assert/strict";
import "dotenv/config";
import { prisma } from "@/lib/prisma";
import { sendOwnerSmsDryRun } from "./send";
import { loadSmsCreditSummary } from "./ledger";

const host = process.env.DATABASE_URL
  ? new URL(process.env.DATABASE_URL).hostname
  : "";

test("dry-run send + tenant isolation on empty-cell only", async (t) => {
  if (!host.startsWith("ep-empty-cell")) {
    t.skip("Refusing: not empty-cell DATABASE_URL");
    return;
  }

  const owner = await prisma.owner.findFirst({
    include: { user: true },
  });
  assert.ok(owner, "synthetic owner required");

  const probeEmail = `iso.probe.${Date.now()}@example.com`;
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

  const optedIn = await prisma.customer.create({
    data: {
      ownerId: owner.id,
      name: "SMS Opt-In",
      phone: "+61400000001",
      email: `sms.optin.${Date.now()}@example.com`,
      smsMarketingOptIn: true,
      smsMarketingOptInAt: new Date(),
    },
  });
  const optedOut = await prisma.customer.create({
    data: {
      ownerId: owner.id,
      name: "SMS Opt-Out",
      phone: "+61400000002",
      email: `sms.optout.${Date.now()}@example.com`,
      smsMarketingOptIn: true,
      smsOptedOut: true,
      smsOptedOutAt: new Date(),
    },
  });
  const foreign = await prisma.customer.create({
    data: {
      ownerId: otherOwner.id,
      name: "Foreign",
      phone: "+61400000003",
      email: `sms.foreign.${Date.now()}@example.com`,
      smsMarketingOptIn: true,
    },
  });

  t.after(async () => {
    await prisma.smsMessage.deleteMany({
      where: { OR: [{ ownerId: owner.id }, { ownerId: otherOwner.id }] },
    });
    await prisma.smsThread.deleteMany({
      where: { OR: [{ ownerId: owner.id }, { ownerId: otherOwner.id }] },
    });
    await prisma.smsCreditLedger.deleteMany({
      where: { OR: [{ ownerId: owner.id }, { ownerId: otherOwner.id }] },
    });
    await prisma.customer.deleteMany({
      where: { id: { in: [optedIn.id, optedOut.id, foreign.id] } },
    });
    await prisma.user.delete({ where: { id: otherOwner.userId } }).catch(() => undefined);
    await prisma.owner.delete({ where: { id: otherOwner.id } }).catch(() => undefined);
  });

  const blockedOut = await sendOwnerSmsDryRun({
    ownerId: owner.id,
    customerId: optedOut.id,
    body: "Should not send",
    purpose: "MARKETING",
    idempotencyKey: `test-out-${Date.now()}`,
  });
  assert.equal(blockedOut.ok, false);
  if (!blockedOut.ok) assert.equal(blockedOut.reason, "opted_out");

  const blockedTenant = await sendOwnerSmsDryRun({
    ownerId: owner.id,
    customerId: foreign.id,
    body: "Cross tenant",
    purpose: "MARKETING",
    idempotencyKey: `test-x-${Date.now()}`,
  });
  assert.equal(blockedTenant.ok, false);

  const key = `test-ok-${Date.now()}`;
  const ok = await sendOwnerSmsDryRun({
    ownerId: owner.id,
    customerId: optedIn.id,
    body: "Dry-run hello from Phase 1",
    purpose: "MARKETING",
    idempotencyKey: key,
  });
  assert.equal(ok.ok, true);
  if (!ok.ok) return;
  assert.equal(ok.provider, "DRY_RUN");
  assert.equal(ok.status, "DRY_RUN");

  const dup = await sendOwnerSmsDryRun({
    ownerId: owner.id,
    customerId: optedIn.id,
    body: "Dry-run hello from Phase 1",
    purpose: "MARKETING",
    idempotencyKey: key,
  });
  assert.equal(dup.ok, true);
  if (dup.ok) assert.equal(dup.messageId, ok.messageId);

  const row = await prisma.smsMessage.findFirst({
    where: { id: ok.messageId, ownerId: owner.id },
  });
  assert.ok(row);
  assert.equal(row?.provider, "DRY_RUN");
  assert.equal(row?.status, "DRY_RUN");

  const leaked = await prisma.smsMessage.findFirst({
    where: { ownerId: otherOwner.id, body: { contains: "Dry-run hello" } },
  });
  assert.equal(leaked, null);

  const summary = await loadSmsCreditSummary(owner.id, false);
  assert.ok(summary.allowanceUsed >= 1 || summary.purchased !== undefined);
});
