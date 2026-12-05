import test from "node:test";
import assert from "node:assert/strict";
import "dotenv/config";
import { prisma } from "@/lib/prisma";
import { attributeInboundSms } from "./attribution";
import {
  getOwnerSmsConversation,
  listOwnerSmsConversations,
  markOwnerSmsConversationRead,
  replyOwnerSmsConversationDryRun,
  setOwnerSmsConversationArchived,
} from "./conversations";
import { injectPracticeInboundSms } from "./practice-inbound";
import { upsertPlatformSuppression, clearPlatformSuppression } from "./suppression";
import { SMS_STATUS } from "./status";

const host = process.env.DATABASE_URL
  ? new URL(process.env.DATABASE_URL).hostname
  : "";

test("Phase 7 conversations: isolation, practice inbound, unread, archive, reply", async (t) => {
  if (!host.startsWith("ep-empty-cell")) {
    t.skip("Refusing: not empty-cell DATABASE_URL");
    return;
  }

  const stamp = Date.now();
  const createdOwnerIds: string[] = [];
  const createdUserIds: string[] = [];
  const createdCustomerIds: string[] = [];
  const createdMessageIds: string[] = [];
  const createdThreadIds: string[] = [];

  async function makeOwner(label: string) {
    const email = `p7.${label}.${stamp}@example.com`;
    const owner = await prisma.owner.create({
      data: {
        businessName: `P7 ${label}`,
        contactEmail: email,
        user: { create: { email, name: label, role: "OWNER" } },
      },
    });
    createdOwnerIds.push(owner.id);
    createdUserIds.push(owner.userId);
    return owner;
  }

  t.after(async () => {
    await prisma.notification.deleteMany({
      where: { ownerId: { in: createdOwnerIds }, type: "SMS_INBOUND" },
    });
    await prisma.smsMessage.deleteMany({ where: { ownerId: { in: createdOwnerIds } } });
    if (createdMessageIds.length) {
      await prisma.smsMessage.deleteMany({ where: { id: { in: createdMessageIds } } });
    }
    await prisma.smsThread.deleteMany({ where: { ownerId: { in: createdOwnerIds } } });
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
  const peerA = `+61488${String(stamp).slice(-6)}01`;
  const peerB = `+61488${String(stamp).slice(-6)}02`;

  const custA = await prisma.customer.create({
    data: {
      ownerId: a.id,
      name: "P7 Alice",
      phone: peerA,
      email: `p7.a.${stamp}@example.com`,
      smsMarketingOptIn: true,
    },
  });
  createdCustomerIds.push(custA.id);

  const custB = await prisma.customer.create({
    data: {
      ownerId: b.id,
      name: "P7 Bob",
      phone: peerB,
      email: `p7.b.${stamp}@example.com`,
      smsMarketingOptIn: true,
    },
  });
  createdCustomerIds.push(custB.id);

  // Practice inbound for A — must NOT bump genuine unread
  const inj = await injectPracticeInboundSms({
    ownerId: a.id,
    customerId: custA.id,
    body: "Can I pick up at 4?",
    requestId: `req${stamp}a1`,
  });
  assert.equal(inj.ok, true);
  if (!inj.ok) return;
  createdMessageIds.push(inj.messageId);
  createdThreadIds.push(inj.threadId);

  const listedA = await listOwnerSmsConversations(a.id, {});
  assert.equal(listedA.total, 1);
  assert.equal(listedA.rows[0]!.unreadCount, 0);
  assert.match(listedA.rows[0]!.lastPreview ?? "", /practice|pick up/i);

  // Tenant isolation
  const listedB = await listOwnerSmsConversations(b.id, {});
  assert.equal(listedB.total, 0);
  assert.equal(await getOwnerSmsConversation(b.id, inj.threadId), null);

  // Practice must NOT attribute live inbound
  const liveAttr = await attributeInboundSms({
    peerE164: peerA,
    platformToE164: process.env.TWILIO_SMS_FROM || "+61000000000",
  });
  assert.equal(liveAttr.kind, "unattributed");

  // Unattributed inbound stays out of vendor inbox
  const una = await prisma.smsMessage.create({
    data: {
      ownerId: null,
      direction: "INBOUND",
      toE164: "+61480000099",
      fromE164: peerA,
      body: "orphan",
      purpose: "SYSTEM",
      provider: "TWILIO",
      providerMessageSid: `SM_unattr_${stamp}`,
      status: "RECEIVED",
      attribution: "unattributed:no_match",
    },
  });
  createdMessageIds.push(una.id);
  assert.equal((await listOwnerSmsConversations(a.id, {})).total, 1);

  // Archive / restore (practice must not have forced unarchive)
  assert.equal(await setOwnerSmsConversationArchived(a.id, inj.threadId, true), true);
  assert.equal((await listOwnerSmsConversations(a.id, {})).total, 0);
  assert.equal((await listOwnerSmsConversations(a.id, { archivedOnly: true })).total, 1);
  // Practice inject while archived must not restore
  const inj2 = await injectPracticeInboundSms({
    ownerId: a.id,
    customerId: custA.id,
    body: "Still archived?",
    requestId: `req${stamp}a2`,
  });
  assert.equal(inj2.ok, true);
  if (inj2.ok) createdMessageIds.push(inj2.messageId);
  const stillArchived = await prisma.smsThread.findFirst({
    where: { id: inj.threadId, ownerId: a.id },
  });
  assert.ok(stillArchived?.archivedAt);
  assert.equal(await setOwnerSmsConversationArchived(a.id, inj.threadId, false), true);

  // Reply requires marketing consent (not transactional bypass)
  const reply = await replyOwnerSmsConversationDryRun({
    ownerId: a.id,
    threadId: inj.threadId,
    body: "Yes — see you at 4.",
    businessName: a.businessName,
    idempotencyKey: `conv-reply:p7${stamp}`,
    isPro: false,
  });
  assert.equal(reply.ok, true);
  if (reply.ok) createdMessageIds.push(reply.messageId);

  const detail = await getOwnerSmsConversation(a.id, inj.threadId);
  assert.ok(detail);
  assert.equal(detail!.messages.at(0)?.direction, "OUTBOUND"); // newest first
  assert.equal(detail!.messages.at(0)?.status, "DRY_RUN");
  assert.equal(detail!.messages.at(0)?.isPractice, true);

  // Newest-first ordering
  const times = detail!.messages.map((m) => m.createdAt.getTime());
  assert.deepEqual(
    times,
    [...times].sort((x, y) => y - x),
  );

  // Platform suppression blocks reply
  const suppressAt = new Date();
  await upsertPlatformSuppression({
    peerE164: peerA,
    reason: "test",
    source: "phase7_test",
    optOutType: "STOP",
    eventAt: suppressAt,
  });
  const suppressed = await replyOwnerSmsConversationDryRun({
    ownerId: a.id,
    threadId: inj.threadId,
    body: "Should fail suppress",
    businessName: a.businessName,
    idempotencyKey: `conv-reply:p7${stamp}supp`,
    isPro: false,
  });
  assert.equal(suppressed.ok, false);
  if (!suppressed.ok) assert.equal(suppressed.reason, "platform_suppressed");
  await clearPlatformSuppression(peerA, prisma, new Date(suppressAt.getTime() + 1000));

  // Opted-out blocks reply
  await prisma.customer.update({
    where: { id: custA.id },
    data: { smsOptedOut: true },
  });
  const blocked = await replyOwnerSmsConversationDryRun({
    ownerId: a.id,
    threadId: inj.threadId,
    body: "Should fail",
    businessName: a.businessName,
    idempotencyKey: `conv-reply:p7${stamp}blocked`,
    isPro: false,
  });
  assert.equal(blocked.ok, false);
  if (!blocked.ok) assert.equal(blocked.reason, "opted_out");
  await prisma.customer.update({
    where: { id: custA.id },
    data: { smsOptedOut: false },
  });

  // No marketing consent blocks (transactional bypass forbidden)
  await prisma.customer.update({
    where: { id: custA.id },
    data: { smsMarketingOptIn: false },
  });
  const noMkt = await replyOwnerSmsConversationDryRun({
    ownerId: a.id,
    threadId: inj.threadId,
    body: "Should fail mkt",
    businessName: a.businessName,
    idempotencyKey: `conv-reply:p7${stamp}nomkt`,
    isPro: false,
  });
  assert.equal(noMkt.ok, false);
  if (!noMkt.ok) assert.equal(noMkt.reason, "no_marketing_consent");
  await prisma.customer.update({
    where: { id: custA.id },
    data: { smsMarketingOptIn: true },
  });

  // Cross-owner practice inject rejected
  const cross = await injectPracticeInboundSms({
    ownerId: a.id,
    customerId: custB.id,
    body: "cross",
    requestId: `req${stamp}cross`,
  });
  assert.equal(cross.ok, false);

  // Search by historical message body
  const search = await listOwnerSmsConversations(a.id, { q: "pick up at 4" });
  assert.equal(search.total >= 1, true);

  // Preview backfill
  await prisma.smsThread.update({
    where: { id: inj.threadId },
    data: { lastPreview: null },
  });
  const listedBackfill = await listOwnerSmsConversations(a.id, {});
  assert.ok(listedBackfill.rows[0]!.lastPreview);

  // Duplicate practice inbound idempotent
  const dup = await injectPracticeInboundSms({
    ownerId: a.id,
    customerId: custA.id,
    body: "Can I pick up at 4?",
    requestId: `req${stamp}a1`,
  });
  assert.equal(dup.ok, true);
  if (dup.ok) assert.equal(dup.messageId, inj.messageId);

  // List pagination
  const page1 = await listOwnerSmsConversations(a.id, { take: 1, skip: 0 });
  assert.equal(page1.rows.length, 1);
  assert.equal(page1.page, 1);

  assert.equal(await markOwnerSmsConversationRead(a.id, inj.threadId), true);
});

test("Phase 7 ambiguous live attribution stays fail-closed (no vendor inbox)", async (t) => {
  if (!host.startsWith("ep-empty-cell")) {
    t.skip("Refusing: not empty-cell DATABASE_URL");
    return;
  }

  const stamp = Date.now() + 7;
  const peer = `+61477${String(stamp).slice(-6)}09`;
  const platform = "+61480000099";
  const ownerIds: string[] = [];
  const userIds: string[] = [];
  const msgIds: string[] = [];

  t.after(async () => {
    if (msgIds.length) await prisma.smsMessage.deleteMany({ where: { id: { in: msgIds } } });
    for (const id of ownerIds) await prisma.owner.delete({ where: { id } }).catch(() => undefined);
    for (const id of userIds) await prisma.user.delete({ where: { id } }).catch(() => undefined);
  });

  async function owner(label: string) {
    const email = `p7.amb.${label}.${stamp}@example.com`;
    const o = await prisma.owner.create({
      data: {
        businessName: label,
        contactEmail: email,
        user: { create: { email, name: label, role: "OWNER" } },
      },
    });
    ownerIds.push(o.id);
    userIds.push(o.userId);
    return o;
  }

  const o1 = await owner("amb1");
  const o2 = await owner("amb2");
  for (const o of [o1, o2]) {
    const m = await prisma.smsMessage.create({
      data: {
        ownerId: o.id,
        direction: "OUTBOUND",
        toE164: peer,
        fromE164: platform,
        body: "hello",
        purpose: "MARKETING",
        provider: "TWILIO",
        providerMessageSid: `SM_${o.id.slice(0, 8)}_${stamp}`,
        status: "DELIVERED",
        attribution: "owner_outbound",
      },
    });
    msgIds.push(m.id);
  }

  const attr = await attributeInboundSms({ peerE164: peer, platformToE164: platform });
  assert.equal(attr.kind, "unattributed");
  assert.equal((attr as { reason?: string }).reason, "ambiguous_outbound_owners");

  for (const o of [o1, o2]) {
    assert.equal((await listOwnerSmsConversations(o.id, {})).total, 0);
  }
});

test("Phase 7 genuine inbound unread + duplicate MessageSid does not double unread", async (t) => {
  if (!host.startsWith("ep-empty-cell")) {
    t.skip("Refusing: not empty-cell DATABASE_URL");
    return;
  }

  const stamp = Date.now() + 11;
  const peer = `+61466${String(stamp).slice(-6)}03`;
  const platform = "+61480000099";
  let ownerId = "";
  let userId = "";
  let customerId = "";
  let threadId = "";

  t.after(async () => {
    await prisma.notification.deleteMany({ where: { ownerId, type: "SMS_INBOUND" } });
    await prisma.smsMessage.deleteMany({ where: { ownerId } });
    if (threadId) await prisma.smsThread.deleteMany({ where: { id: threadId } });
    if (customerId) await prisma.customer.deleteMany({ where: { id: customerId } });
    if (ownerId) await prisma.owner.delete({ where: { id: ownerId } }).catch(() => undefined);
    if (userId) await prisma.user.delete({ where: { id: userId } }).catch(() => undefined);
  });

  const email = `p7.dup.${stamp}@example.com`;
  const owner = await prisma.owner.create({
    data: {
      businessName: "Dup",
      contactEmail: email,
      user: { create: { email, name: "Dup", role: "OWNER" } },
    },
  });
  ownerId = owner.id;
  userId = owner.userId;
  const cust = await prisma.customer.create({
    data: {
      ownerId,
      name: "Dup Cust",
      phone: peer,
      email: `p7.dupc.${stamp}@example.com`,
      smsMarketingOptIn: true,
    },
  });
  customerId = cust.id;

  // Seed live outbound so attribution would work
  await prisma.smsMessage.create({
    data: {
      ownerId,
      customerId,
      direction: "OUTBOUND",
      toE164: peer,
      fromE164: platform,
      body: "seed",
      purpose: "MARKETING",
      provider: "TWILIO",
      providerMessageSid: `SM_seed_${stamp}`,
      status: "DELIVERED",
      attribution: "owner_outbound",
    },
  });

  const thread = await prisma.smsThread.create({
    data: { ownerId, customerId, peerE164: peer, unreadCount: 0 },
  });
  threadId = thread.id;

  const sid = `SM_dup_${stamp}`;
  // Simulate webhook create path once
  await prisma.$transaction(async (tx) => {
    await tx.smsMessage.create({
      data: {
        ownerId,
        customerId,
        threadId,
        direction: "INBOUND",
        toE164: platform,
        fromE164: peer,
        body: "hello genuine",
        purpose: "SYSTEM",
        provider: "TWILIO",
        providerMessageSid: sid,
        status: SMS_STATUS.RECEIVED,
        attribution: "recent_outbound",
      },
    });
    await tx.smsThread.update({
      where: { id: threadId },
      data: { unreadCount: { increment: 1 }, lastPreview: "hello genuine" },
    });
  });

  const afterFirst = await prisma.smsThread.findUnique({ where: { id: threadId } });
  assert.equal(afterFirst?.unreadCount, 1);

  // Duplicate sid present — unread must stay 1 if we refuse second bump
  const existing = await prisma.smsMessage.findUnique({ where: { providerMessageSid: sid } });
  assert.ok(existing);
  // Second insert of same sid must fail uniqueness; unread unchanged
  await assert.rejects(() =>
    prisma.smsMessage.create({
      data: {
        ownerId,
        customerId,
        threadId,
        direction: "INBOUND",
        toE164: platform,
        fromE164: peer,
        body: "hello genuine",
        purpose: "SYSTEM",
        provider: "TWILIO",
        providerMessageSid: sid,
        status: SMS_STATUS.RECEIVED,
        attribution: "recent_outbound",
      },
    }),
  );
  const afterDup = await prisma.smsThread.findUnique({ where: { id: threadId } });
  assert.equal(afterDup?.unreadCount, 1);

  // Message pagination newest-first
  await prisma.smsMessage.create({
    data: {
      ownerId,
      customerId,
      threadId,
      direction: "INBOUND",
      toE164: platform,
      fromE164: peer,
      body: "second",
      purpose: "SYSTEM",
      provider: "TWILIO",
      providerMessageSid: `SM_second_${stamp}`,
      status: SMS_STATUS.RECEIVED,
      attribution: "recent_outbound",
    },
  });
  const page = await getOwnerSmsConversation(ownerId, threadId, { take: 1 });
  assert.equal(page?.messages.length, 1);
  assert.equal(page?.messages[0]?.body, "second");
  assert.equal(page?.hasOlder, true);
});
