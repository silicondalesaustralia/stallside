import test from "node:test";
import assert from "node:assert/strict";
import "dotenv/config";
import { prisma } from "@/lib/prisma";
import { attributeInboundSms } from "./attribution";

const host = process.env.DATABASE_URL
  ? new URL(process.env.DATABASE_URL).hostname
  : "";

test("multi-owner / dry-run attribution on empty-cell only", async (t) => {
  if (!host.startsWith("ep-empty-cell")) {
    t.skip("Refusing: not empty-cell DATABASE_URL");
    return;
  }

  const stamp = Date.now();
  const peer = `+61499${String(stamp).slice(-6)}01`;
  const platform = "+61480000099";
  const createdOwnerIds: string[] = [];
  const createdUserIds: string[] = [];
  const createdCustomerIds: string[] = [];
  const createdMessageIds: string[] = [];
  const createdThreadIds: string[] = [];

  async function makeOwner(label: string) {
    const email = `attr.${label}.${stamp}@example.com`;
    const owner = await prisma.owner.create({
      data: {
        businessName: `Attr ${label}`,
        contactEmail: email,
        user: { create: { email, name: label, role: "OWNER" } },
      },
    });
    createdOwnerIds.push(owner.id);
    createdUserIds.push(owner.userId);
    return owner;
  }

  t.after(async () => {
    if (createdMessageIds.length) {
      await prisma.smsMessage.deleteMany({ where: { id: { in: createdMessageIds } } });
    }
    if (createdThreadIds.length) {
      await prisma.smsThread.deleteMany({ where: { id: { in: createdThreadIds } } });
    }
    if (createdCustomerIds.length) {
      await prisma.customer.deleteMany({ where: { id: { in: createdCustomerIds } } });
    }
    for (const id of createdOwnerIds) {
      await prisma.owner.delete({ where: { id } }).catch(() => undefined);
    }
    for (const id of createdUserIds) {
      await prisma.user.delete({ where: { id } }).catch(() => undefined);
    }
  });

  const a = await makeOwner("a");
  const b = await makeOwner("b");

  const custA = await prisma.customer.create({
    data: {
      ownerId: a.id,
      name: "Attr A",
      phone: peer,
      email: `attr.a.${stamp}@example.com`,
      smsMarketingOptIn: true,
    },
  });
  createdCustomerIds.push(custA.id);

  // Dry-run outbound must NOT drive live inbound attribution.
  const dry = await prisma.smsMessage.create({
    data: {
      ownerId: a.id,
      customerId: custA.id,
      direction: "OUTBOUND",
      toE164: peer,
      fromE164: platform,
      body: "dry",
      purpose: "MARKETING",
      provider: "DRY_RUN",
      status: "DRY_RUN",
      segmentCount: 1,
      attribution: "owner_outbound",
    },
  });
  createdMessageIds.push(dry.id);

  const unattrDry = await attributeInboundSms({ peerE164: peer, platformToE164: platform });
  assert.equal(unattrDry.kind, "unattributed");

  // Single live outbound → attributed
  const live = await prisma.smsMessage.create({
    data: {
      ownerId: a.id,
      customerId: custA.id,
      direction: "OUTBOUND",
      toE164: peer,
      fromE164: platform,
      body: "live",
      purpose: "TRANSACTIONAL",
      provider: "TWILIO",
      status: "SENT",
      segmentCount: 1,
      attribution: "owner_outbound",
    },
  });
  createdMessageIds.push(live.id);

  const single = await attributeInboundSms({ peerE164: peer, platformToE164: platform });
  assert.equal(single.kind, "recent_outbound");
  if (single.kind === "recent_outbound") assert.equal(single.ownerId, a.id);

  // Second owner also has live outbound → ambiguous → unattributed
  const liveB = await prisma.smsMessage.create({
    data: {
      ownerId: b.id,
      direction: "OUTBOUND",
      toE164: peer,
      fromE164: platform,
      body: "live-b",
      purpose: "TRANSACTIONAL",
      provider: "TWILIO",
      status: "SENT",
      segmentCount: 1,
      attribution: "owner_outbound",
    },
  });
  createdMessageIds.push(liveB.id);

  const amb = await attributeInboundSms({ peerE164: peer, platformToE164: platform });
  assert.equal(amb.kind, "unattributed");
  if (amb.kind === "unattributed") assert.equal(amb.reason, "ambiguous_outbound_owners");

  // Clean outbound noise then test thread ambiguity
  await prisma.smsMessage.deleteMany({ where: { id: { in: createdMessageIds } } });
  createdMessageIds.length = 0;

  const tA = await prisma.smsThread.create({
    data: { ownerId: a.id, peerE164: peer, customerId: custA.id },
  });
  const tB = await prisma.smsThread.create({
    data: { ownerId: b.id, peerE164: peer },
  });
  createdThreadIds.push(tA.id, tB.id);

  const ambThread = await attributeInboundSms({ peerE164: peer });
  assert.equal(ambThread.kind, "unattributed");
  if (ambThread.kind === "unattributed") assert.equal(ambThread.reason, "ambiguous_thread_owners");
});
