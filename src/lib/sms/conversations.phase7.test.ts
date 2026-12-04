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
  const createdNotificationIds: string[] = [];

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
    if (createdNotificationIds.length) {
      await prisma.notification.deleteMany({ where: { id: { in: createdNotificationIds } } });
    }
    await prisma.notification.deleteMany({
      where: { ownerId: { in: createdOwnerIds }, type: "SMS_INBOUND" },
    });
    if (createdMessageIds.length) {
      await prisma.smsMessage.deleteMany({ where: { id: { in: createdMessageIds } } });
    }
    await prisma.smsMessage.deleteMany({ where: { ownerId: { in: createdOwnerIds } } });
    if (createdThreadIds.length) {
      await prisma.smsThread.deleteMany({ where: { id: { in: createdThreadIds } } });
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

  // Practice inbound for A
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
  assert.equal(listedA.rows[0]!.unreadCount, 1);
  assert.match(listedA.rows[0]!.lastPreview ?? "", /pick up/);

  // Tenant isolation: B cannot see A's thread
  const listedB = await listOwnerSmsConversations(b.id, {});
  assert.equal(listedB.total, 0);
  const leaked = await getOwnerSmsConversation(b.id, inj.threadId);
  assert.equal(leaked, null);

  // Practice synthetic must NOT attribute live inbound
  const liveAttr = await attributeInboundSms({
    peerE164: peerA,
    platformToE164: process.env.TWILIO_SMS_FROM || "+61000000000",
  });
  assert.equal(liveAttr.kind, "unattributed");

  // Unattributed inbound message stays out of vendor inbox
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
  const stillA = await listOwnerSmsConversations(a.id, {});
  assert.equal(stillA.total, 1);

  // Mark read
  assert.equal(await markOwnerSmsConversationRead(a.id, inj.threadId), true);
  const afterRead = await getOwnerSmsConversation(a.id, inj.threadId);
  assert.equal(afterRead?.thread.unreadCount, 0);

  // Archive / restore
  assert.equal(await setOwnerSmsConversationArchived(a.id, inj.threadId, true), true);
  const archivedList = await listOwnerSmsConversations(a.id, {});
  assert.equal(archivedList.total, 0);
  const onlyArchived = await listOwnerSmsConversations(a.id, { archivedOnly: true });
  assert.equal(onlyArchived.total, 1);
  assert.equal(await setOwnerSmsConversationArchived(a.id, inj.threadId, false), true);

  // Reply eligibility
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
  assert.equal(detail!.messages.length >= 2, true);
  assert.equal(detail!.messages.at(-1)?.direction, "OUTBOUND");
  assert.equal(detail!.messages.at(-1)?.status, "DRY_RUN");

  // Ordering chronological
  const times = detail!.messages.map((m) => m.createdAt.getTime());
  assert.deepEqual(times, [...times].sort((x, y) => x - y));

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

  // Cross-owner practice inject rejected
  const cross = await injectPracticeInboundSms({
    ownerId: a.id,
    customerId: custB.id,
    body: "cross",
    requestId: `req${stamp}cross`,
  });
  assert.equal(cross.ok, false);

  // Search by customer name
  const search = await listOwnerSmsConversations(a.id, { q: "Alice" });
  assert.equal(search.total, 1);

  // Duplicate practice inbound idempotent
  const dup = await injectPracticeInboundSms({
    ownerId: a.id,
    customerId: custA.id,
    body: "Can I pick up at 4?",
    requestId: `req${stamp}a1`,
  });
  assert.equal(dup.ok, true);
  if (dup.ok) assert.equal(dup.messageId, inj.messageId);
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
    const list = await listOwnerSmsConversations(o.id, {});
    assert.equal(list.total, 0);
  }
});
