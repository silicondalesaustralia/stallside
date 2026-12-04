import test from "node:test";
import assert from "node:assert/strict";
import "dotenv/config";
import { prisma } from "@/lib/prisma";
import { attributeInboundSms } from "./attribution";

const host = process.env.DATABASE_URL
  ? new URL(process.env.DATABASE_URL).hostname
  : "";

test("inbound attribution regressions on empty-cell only", async (t) => {
  if (!host.startsWith("ep-empty-cell")) {
    t.skip("Refusing: not empty-cell DATABASE_URL");
    return;
  }

  const stamp = Date.now();
  const peer = `+61499${String(stamp).slice(-6)}01`;
  const platform = "+61480000099";
  const otherPlatform = "+61480000100";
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

  // --- 1. Dry-run thread must NOT influence live inbound attribution ---
  const dryThread = await prisma.smsThread.create({
    data: { ownerId: a.id, peerE164: peer, customerId: custA.id },
  });
  createdThreadIds.push(dryThread.id);

  const dryMsg = await prisma.smsMessage.create({
    data: {
      ownerId: a.id,
      customerId: custA.id,
      threadId: dryThread.id,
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
  createdMessageIds.push(dryMsg.id);

  const unattrDryThread = await attributeInboundSms({
    peerE164: peer,
    platformToE164: platform,
  });
  assert.equal(unattrDryThread.kind, "unattributed");
  if (unattrDryThread.kind === "unattributed") {
    assert.equal(unattrDryThread.reason, "no_match");
  }

  // Dry-run outbound alone (no thread reliance) also fails closed
  const unattrDryMsg = await attributeInboundSms({
    peerE164: peer,
    platformToE164: platform,
  });
  assert.equal(unattrDryMsg.kind, "unattributed");

  // --- 5. Unknown / null sending numbers cannot false-match ---
  const nullFromLive = await prisma.smsMessage.create({
    data: {
      ownerId: a.id,
      customerId: custA.id,
      direction: "OUTBOUND",
      toE164: peer,
      fromE164: null,
      body: "null-from",
      purpose: "TRANSACTIONAL",
      provider: "TWILIO",
      providerMessageSid: `SMattr${stamp}null`,
      status: "SENT",
      segmentCount: 1,
      attribution: "owner_outbound",
    },
  });
  createdMessageIds.push(nullFromLive.id);

  const unattrNullFrom = await attributeInboundSms({
    peerE164: peer,
    platformToE164: platform,
  });
  assert.equal(unattrNullFrom.kind, "unattributed");
  if (unattrNullFrom.kind === "unattributed") {
    assert.equal(unattrNullFrom.reason, "no_match");
  }

  // Without platformToE164, null From still cannot false-match
  const unattrNullNoPlatform = await attributeInboundSms({ peerE164: peer });
  assert.equal(unattrNullNoPlatform.kind, "unattributed");

  // --- 4. Respect receiving platform number (wrong From ≠ match) ---
  const wrongPlatform = await prisma.smsMessage.create({
    data: {
      ownerId: a.id,
      customerId: custA.id,
      direction: "OUTBOUND",
      toE164: peer,
      fromE164: otherPlatform,
      body: "wrong-platform",
      purpose: "TRANSACTIONAL",
      provider: "TWILIO",
      providerMessageSid: `SMattr${stamp}wrong`,
      status: "SENT",
      segmentCount: 1,
      attribution: "owner_outbound",
    },
  });
  createdMessageIds.push(wrongPlatform.id);

  const unattrWrongPlatform = await attributeInboundSms({
    peerE164: peer,
    platformToE164: platform,
  });
  assert.equal(unattrWrongPlatform.kind, "unattributed");

  // QUEUED without MessageSid must not attribute
  const queuedNoSid = await prisma.smsMessage.create({
    data: {
      ownerId: a.id,
      customerId: custA.id,
      direction: "OUTBOUND",
      toE164: peer,
      fromE164: platform,
      body: "queued-no-sid",
      purpose: "MARKETING",
      provider: "TWILIO",
      status: "QUEUED",
      segmentCount: 1,
    },
  });
  createdMessageIds.push(queuedNoSid.id);
  const unattrQueued = await attributeInboundSms({ peerE164: peer, platformToE164: platform });
  assert.equal(unattrQueued.kind, "unattributed");

  // Definitive reject without SID must not attribute
  const failedNoSid = await prisma.smsMessage.create({
    data: {
      ownerId: a.id,
      customerId: custA.id,
      direction: "OUTBOUND",
      toE164: peer,
      fromE164: platform,
      body: "failed-no-sid",
      purpose: "MARKETING",
      provider: "TWILIO",
      status: "FAILED",
      segmentCount: 1,
      error: "rejected",
    },
  });
  createdMessageIds.push(failedNoSid.id);
  const unattrFailed = await attributeInboundSms({ peerE164: peer, platformToE164: platform });
  assert.equal(unattrFailed.kind, "unattributed");

  // --- Single live outbound on correct platform → attributed ---
  // Reuse owner A's existing thread (unique ownerId+peerE164); attach live evidence.
  const liveThread = dryThread;

  const live = await prisma.smsMessage.create({
    data: {
      ownerId: a.id,
      customerId: custA.id,
      threadId: liveThread.id,
      direction: "OUTBOUND",
      toE164: peer,
      fromE164: platform,
      body: "live",
      purpose: "TRANSACTIONAL",
      provider: "TWILIO",
      providerMessageSid: `SMattr${stamp}live`,
      status: "SENT",
      segmentCount: 1,
      attribution: "owner_outbound",
    },
  });
  createdMessageIds.push(live.id);

  const single = await attributeInboundSms({
    peerE164: peer,
    platformToE164: platform,
  });
  assert.equal(single.kind, "thread");
  if (single.kind === "thread") {
    assert.equal(single.ownerId, a.id);
    assert.equal(single.threadId, liveThread.id);
  }

  // --- 2+3. All eligible live owners considered; ambiguous fails closed ---
  const liveB = await prisma.smsMessage.create({
    data: {
      ownerId: b.id,
      direction: "OUTBOUND",
      toE164: peer,
      fromE164: platform,
      body: "live-b",
      purpose: "TRANSACTIONAL",
      provider: "TWILIO",
      providerMessageSid: `SMattr${stamp}liveb`,
      status: "SENT",
      segmentCount: 1,
      attribution: "owner_outbound",
    },
  });
  createdMessageIds.push(liveB.id);

  const amb = await attributeInboundSms({
    peerE164: peer,
    platformToE164: platform,
  });
  assert.equal(amb.kind, "unattributed");
  if (amb.kind === "unattributed") {
    assert.equal(amb.reason, "ambiguous_outbound_owners");
  }

  // --- 6. No arbitrary take/limit hiding owners: many messages still see 2nd owner ---
  const flood: string[] = [];
  for (let i = 0; i < 60; i++) {
    const row = await prisma.smsMessage.create({
      data: {
        ownerId: a.id,
        customerId: custA.id,
        direction: "OUTBOUND",
        toE164: peer,
        fromE164: platform,
        body: `flood-${i}`,
        purpose: "TRANSACTIONAL",
        provider: "TWILIO",
        providerMessageSid: `SMattr${stamp}flood${i}`,
        status: "SENT",
        segmentCount: 1,
        attribution: "owner_outbound",
      },
    });
    flood.push(row.id);
  }
  createdMessageIds.push(...flood);

  const stillAmb = await attributeInboundSms({
    peerE164: peer,
    platformToE164: platform,
  });
  assert.equal(stillAmb.kind, "unattributed");
  if (stillAmb.kind === "unattributed") {
    assert.equal(stillAmb.reason, "ambiguous_outbound_owners");
  }

  // Pure dry-run threads (SmsThread rows with only dry-run msgs) still ignored
  // after clearing live B — wait, we still have live A. Delete B live then
  // confirm dry-run-only thread for B does not create ambiguity or false match.
  await prisma.smsMessage.delete({ where: { id: liveB.id } });
  const idx = createdMessageIds.indexOf(liveB.id);
  if (idx >= 0) createdMessageIds.splice(idx, 1);

  const dryOnlyThreadB = await prisma.smsThread.create({
    data: { ownerId: b.id, peerE164: peer },
  });
  createdThreadIds.push(dryOnlyThreadB.id);
  const dryOnlyB = await prisma.smsMessage.create({
    data: {
      ownerId: b.id,
      threadId: dryOnlyThreadB.id,
      direction: "OUTBOUND",
      toE164: peer,
      fromE164: platform,
      body: "dry-b-only",
      purpose: "MARKETING",
      provider: "DRY_RUN",
      status: "DRY_RUN",
      segmentCount: 1,
    },
  });
  createdMessageIds.push(dryOnlyB.id);

  const onlyA = await attributeInboundSms({
    peerE164: peer,
    platformToE164: platform,
  });
  assert.equal(onlyA.kind, "thread");
  if (onlyA.kind === "thread") assert.equal(onlyA.ownerId, a.id);
});
