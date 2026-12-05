/**
 * Phase 8A — consent, VEN-13–16 recovery, Option A reply class, synthetic journey.
 * empty-cell only. No live Twilio / real SMS.
 */
import "dotenv/config";
import assert from "node:assert/strict";
import test from "node:test";
import { prisma } from "@/lib/prisma";
import { ensureCustomer } from "@/lib/catalogue/customers";
import { assertCanSendSms } from "./consent";
import {
  LIVE_CONVERSATION_REPLY_PURPOSE,
  replyOwnerSmsConversationDryRun,
  replyOwnerSmsConversationLive,
} from "./conversations";
import { injectPracticeInboundSms } from "./practice-inbound";
import {
  claimSmsWebhookEvent,
  recoverAbandonedSmsWebhookClaims,
} from "./webhook-claim";
import { applyAttributedOptOut } from "./webhook-inbound";
import {
  reconcileProviderSegments,
  recoverPendingSegmentReconciles,
} from "./segment-reconcile";
import { smsAudienceEligibility } from "./audience";
import { consumeSmsCredits, loadSmsCreditSummary } from "./ledger";

const host = process.env.DATABASE_URL
  ? new URL(process.env.DATABASE_URL).hostname
  : "";

test("Phase 8A: consent never auto-opts historical; independent of email", async (t) => {
  if (!host.startsWith("ep-empty-cell")) {
    t.skip("Refusing: not empty-cell DATABASE_URL");
    return;
  }
  const stamp = Date.now();
  const email = `p8a.consent.${stamp}@example.com`;
  const owner = await prisma.owner.create({
    data: {
      businessName: `P8A Consent ${stamp}`,
      contactEmail: email,
      user: { create: { email, name: "P8A", role: "OWNER" } },
    },
  });
  t.after(async () => {
    await prisma.customer.deleteMany({ where: { ownerId: owner.id } });
    await prisma.owner.delete({ where: { id: owner.id } }).catch(() => undefined);
    await prisma.user.delete({ where: { id: owner.userId } }).catch(() => undefined);
  });

  const created = await ensureCustomer({
    ownerId: owner.id,
    email,
    name: "Hist",
    phone: `+61470${String(stamp).slice(-6)}`,
    source: "order",
    marketingConsent: true,
    // SMS unchecked
  });
  assert.ok(created);
  assert.equal(created!.smsMarketingOptIn, false);
  assert.equal(created!.marketingConsent, true);

  const again = await ensureCustomer({
    ownerId: owner.id,
    email,
    smsMarketingOptIn: false,
  });
  assert.equal(again!.smsMarketingOptIn, false);

  // Truthy-but-not-true must not opt in
  const truthy = await ensureCustomer({
    ownerId: owner.id,
    email,
    // @ts-expect-error intentional non-boolean
    smsMarketingOptIn: "true",
    phone: `+61470${String(stamp).slice(-6)}`,
  });
  assert.equal(truthy!.smsMarketingOptIn, false);

  const phone = `+61470${String(stamp).slice(-6)}`;
  const opted = await ensureCustomer({
    ownerId: owner.id,
    email,
    phone,
    smsMarketingOptIn: true,
    smsConsentSource: "checkout",
  });
  assert.equal(opted!.smsMarketingOptIn, true);
  assert.equal(opted!.smsConsentSource, "checkout");
  assert.equal(opted!.phone, phone);
  assert.ok(opted!.smsMarketingOptInAt);

  // STOP protection — checkout cannot override
  await prisma.customer.update({
    where: { id: opted!.id },
    data: { smsOptedOut: true, smsMarketingOptIn: false },
  });
  const afterStop = await ensureCustomer({
    ownerId: owner.id,
    email,
    phone,
    smsMarketingOptIn: true,
    smsConsentSource: "checkout",
  });
  assert.equal(afterStop!.smsMarketingOptIn, false);
  assert.equal(afterStop!.smsOptedOut, true);
});

test("Phase 8A VEN-13: abandoned processing claims reaped then reclaimable", async (t) => {
  if (!host.startsWith("ep-empty-cell")) {
    t.skip("Refusing: not empty-cell DATABASE_URL");
    return;
  }
  const stamp = Date.now();
  const sid = `SMp8a13${stamp}`;

  t.after(async () => {
    await prisma.smsWebhookEvent.deleteMany({
      where: { providerMessageSid: sid },
    });
  });

  const claim = await claimSmsWebhookEvent({
    providerMessageSid: sid,
    eventKind: "inbound",
  });
  assert.equal(claim.kind, "claimed");
  if (claim.kind !== "claimed") return;

  // Simulate abandoned handler: backdate updatedAt while still processing.
  await prisma.smsWebhookEvent.update({
    where: { id: claim.eventId },
    data: { updatedAt: new Date(Date.now() - 10 * 60 * 1000) },
  });

  const busy = await claimSmsWebhookEvent({
    providerMessageSid: sid,
    eventKind: "inbound",
  });
  assert.equal(busy.kind, "busy");

  const recovered = await recoverAbandonedSmsWebhookClaims({
    olderThanMs: 5 * 60 * 1000,
  });
  assert.ok(recovered.reaped >= 1);

  const row = await prisma.smsWebhookEvent.findUniqueOrThrow({
    where: {
      providerMessageSid_eventKind: {
        providerMessageSid: sid,
        eventKind: "inbound",
      },
    },
  });
  assert.equal(row.processingStatus, "failed");
  assert.equal(row.lastError, "abandoned_processing_reaped");

  const retry = await claimSmsWebhookEvent({
    providerMessageSid: sid,
    eventKind: "inbound",
  });
  assert.equal(retry.kind, "claimed");
});

test("Phase 8A VEN-14: delayed STOP does not overwrite newer START", async (t) => {
  if (!host.startsWith("ep-empty-cell")) {
    t.skip("Refusing: not empty-cell DATABASE_URL");
    return;
  }
  const stamp = Date.now();
  const email = `p8a.ven14.${stamp}@example.com`;
  const peer = `+61471${String(stamp).slice(-6)}`;
  const owner = await prisma.owner.create({
    data: {
      businessName: `P8A V14 ${stamp}`,
      contactEmail: email,
      user: { create: { email, name: "V14", role: "OWNER" } },
    },
  });
  const customer = await prisma.customer.create({
    data: {
      ownerId: owner.id,
      email,
      phone: peer,
      smsMarketingOptIn: true,
      smsOptedOut: false,
    },
  });
  t.after(async () => {
    await prisma.customer.deleteMany({ where: { id: customer.id } });
    await prisma.owner.delete({ where: { id: owner.id } }).catch(() => undefined);
    await prisma.user.delete({ where: { id: owner.userId } }).catch(() => undefined);
  });

  const startAt = new Date("2026-12-05T10:00:00.000Z");
  const stopAt = new Date("2026-12-05T09:00:00.000Z"); // earlier event, delayed delivery

  await applyAttributedOptOut({
    ownerId: owner.id,
    customerId: customer.id,
    peerE164: peer,
    optOutType: "START",
    eventAt: startAt,
  });
  let row = await prisma.customer.findUniqueOrThrow({ where: { id: customer.id } });
  assert.equal(row.smsOptedOut, false);
  assert.equal(row.smsConsentSource, "inbound_start");

  await applyAttributedOptOut({
    ownerId: owner.id,
    customerId: customer.id,
    peerE164: peer,
    optOutType: "STOP",
    eventAt: stopAt,
  });
  row = await prisma.customer.findUniqueOrThrow({ where: { id: customer.id } });
  assert.equal(row.smsOptedOut, false, "older STOP must not overwrite newer START");
  assert.equal(row.smsConsentSource, "inbound_start");

  // Missing event time fails closed
  const unavailable = await applyAttributedOptOut({
    ownerId: owner.id,
    customerId: customer.id,
    peerE164: peer,
    optOutType: "STOP",
  });
  assert.equal(unavailable, "ordering_unavailable");
  row = await prisma.customer.findUniqueOrThrow({ where: { id: customer.id } });
  assert.equal(row.smsOptedOut, false);

  // A later STOP does apply
  await applyAttributedOptOut({
    ownerId: owner.id,
    customerId: customer.id,
    peerE164: peer,
    optOutType: "STOP",
    eventAt: new Date("2026-12-05T11:00:00.000Z"),
  });
  row = await prisma.customer.findUniqueOrThrow({ where: { id: customer.id } });
  assert.equal(row.smsOptedOut, true);
  assert.equal(row.smsConsentSource, "inbound_stop");
});

test("Phase 8A VEN-15/16: pending reconcile recovery; expectedSegments + actionId immutable", async (t) => {
  if (!host.startsWith("ep-empty-cell")) {
    t.skip("Refusing: not empty-cell DATABASE_URL");
    return;
  }
  const stamp = Date.now();
  const email = `p8a.ven15.${stamp}@example.com`;
  const owner = await prisma.owner.create({
    data: {
      businessName: `P8A V15 ${stamp}`,
      contactEmail: email,
      user: { create: { email, name: "V15", role: "OWNER" } },
    },
  });
  const peer = `+61472${String(stamp).slice(-6)}`;
  const customer = await prisma.customer.create({
    data: {
      ownerId: owner.id,
      email,
      phone: peer,
      smsMarketingOptIn: true,
    },
  });
  const message = await prisma.smsMessage.create({
    data: {
      ownerId: owner.id,
      customerId: customer.id,
      direction: "OUTBOUND",
      toE164: peer,
      body: "hi",
      purpose: "MARKETING",
      provider: "DRY_RUN",
      status: "DRY_RUN",
      segmentCount: 1,
      idempotencyKey: `p8a-seg-${stamp}`,
    },
  });
  t.after(async () => {
    await prisma.smsSegmentReconcile.deleteMany({ where: { messageId: message.id } });
    await prisma.smsCreditLedger.deleteMany({
      where: { ownerId: owner.id, actionId: { startsWith: `sms:p8a-seg-${stamp}` } },
    });
    await prisma.smsMessage.deleteMany({ where: { id: message.id } });
    await prisma.customer.deleteMany({ where: { id: customer.id } });
    await prisma.owner.delete({ where: { id: owner.id } }).catch(() => undefined);
    await prisma.user.delete({ where: { id: owner.userId } }).catch(() => undefined);
  });

  const actionId = `sms:p8a-seg-${stamp}`;
  const pending = await reconcileProviderSegments({
    messageId: message.id,
    ownerId: owner.id,
    actionId,
    expectedSegments: 1,
    providerSegments: null,
    isPro: false,
    mode: "dry_run",
  });
  assert.equal(pending.status, "pending");

  // Attempt with different expectedSegments must keep original (VEN-16).
  await reconcileProviderSegments({
    messageId: message.id,
    ownerId: owner.id,
    actionId: `${actionId}:tampered`,
    expectedSegments: 99,
    providerSegments: null,
    isPro: false,
    mode: "dry_run",
  });
  let row = await prisma.smsSegmentReconcile.findUniqueOrThrow({
    where: { messageId: message.id },
  });
  assert.equal(row.expectedSegments, 1);
  assert.equal(row.actionId, actionId);

  const recovered = await recoverPendingSegmentReconciles({
    providerSegmentsByMessageId: { [message.id]: 2 },
  });
  assert.ok(recovered.applied >= 1);

  row = await prisma.smsSegmentReconcile.findUniqueOrThrow({
    where: { messageId: message.id },
  });
  assert.equal(row.status, "applied");
  assert.equal(row.expectedSegments, 1);
  assert.equal(row.actionId, actionId);
  assert.equal(row.providerSegments, 2);
  assert.equal(row.delta, 1);

  // Idempotent re-apply — mode derived from DRY_RUN message (not caller)
  const again = await reconcileProviderSegments({
    messageId: message.id,
    ownerId: owner.id,
    actionId,
    expectedSegments: 1,
    providerSegments: 2,
    isPro: false,
    mode: "live", // must be ignored — message is DRY_RUN
  });
  assert.equal(again.status, "applied");
  assert.equal(again.mode, "dry_run");
});

test("Phase 8A journey: consent → reply Option A → campaign gate → STOP blocks marketing", async (t) => {
  if (!host.startsWith("ep-empty-cell")) {
    t.skip("Refusing: not empty-cell DATABASE_URL");
    return;
  }
  const stamp = Date.now();
  const email = `p8a.journey.${stamp}@example.com`;
  const peer = `+61473${String(stamp).slice(-6)}`;
  const owner = await prisma.owner.create({
    data: {
      businessName: `P8A Journey ${stamp}`,
      contactEmail: email,
      user: { create: { email, name: "Journey", role: "OWNER" } },
    },
  });

  const createdIds = {
    customerIds: [] as string[],
    messageIds: [] as string[],
    threadIds: [] as string[],
  };

  t.after(async () => {
    await prisma.notification.deleteMany({
      where: { ownerId: owner.id, type: "SMS_INBOUND" },
    });
    await prisma.smsMessage.deleteMany({ where: { ownerId: owner.id } });
    await prisma.smsThread.deleteMany({ where: { ownerId: owner.id } });
    await prisma.smsCreditLedger.deleteMany({ where: { ownerId: owner.id } });
    await prisma.customer.deleteMany({ where: { ownerId: owner.id } });
    await prisma.owner.delete({ where: { id: owner.id } }).catch(() => undefined);
    await prisma.user.delete({ where: { id: owner.userId } }).catch(() => undefined);
  });

  assert.equal(LIVE_CONVERSATION_REPLY_PURPOSE, "MARKETING");

  // Order → optional SMS consent (synthetic)
  const customer = await ensureCustomer({
    ownerId: owner.id,
    email,
    name: "Journey Shopper",
    phone: peer,
    source: "order",
    smsMarketingOptIn: true,
    smsConsentSource: "checkout",
  });
  assert.ok(customer);
  createdIds.customerIds.push(customer!.id);
  assert.equal(customer!.smsMarketingOptIn, true);

  // Transactional eligible without marketing? Still need not opted out.
  const txnGate = assertCanSendSms(customer!, "TRANSACTIONAL");
  assert.equal(txnGate.ok, true);

  // Campaign / marketing eligible
  const aud = smsAudienceEligibility({
    phone: customer!.phone,
    smsMarketingOptIn: customer!.smsMarketingOptIn,
    smsOptedOut: customer!.smsOptedOut,
    platformSuppressed: false,
    e164: peer,
  });
  assert.equal(aud.eligibleMarketing, true);

  // Simulated customer reply (practice) → business Conversations reply
  const inj = await injectPracticeInboundSms({
    ownerId: owner.id,
    customerId: customer!.id,
    body: "What time is pickup?",
    requestId: `p8a-j-${stamp}`,
  });
  assert.equal(inj.ok, true);
  if (!inj.ok) return;
  createdIds.messageIds.push(inj.messageId);
  createdIds.threadIds.push(inj.threadId);

  const reply = await replyOwnerSmsConversationDryRun({
    ownerId: owner.id,
    threadId: inj.threadId,
    body: "We open at 9am. See you then!",
    businessName: "P8A Journey",
    idempotencyKey: `p8a-reply-${stamp}`,
  });
  assert.equal(reply.ok, true);
  if (reply.ok) {
    assert.match(reply.finalBody, /STOP/i);
    createdIds.messageIds.push(reply.messageId);
  }

  // Live reply Option A: blocked while kill-switch OFF
  const live = await replyOwnerSmsConversationLive({
    ownerId: owner.id,
    threadId: inj.threadId,
    body: "live would send",
    businessName: "P8A Journey",
    idempotencyKey: `p8a-live-${stamp}`,
  });
  assert.equal(live.ok, false);
  if (!live.ok) assert.equal(live.reason, "sending_disabled");

  // Credit integrity smoke (dry-run consume)
  await consumeSmsCredits({
    ownerId: owner.id,
    isPro: false,
    actionId: `sms:p8a-j-credit-${stamp}`,
    segments: 1,
    mode: "dry_run",
  });
  const summary = await loadSmsCreditSummary(owner.id, false, "dry_run");
  assert.ok(summary.available >= 0);

  // Opt-out → subsequent marketing blocked
  await applyAttributedOptOut({
    ownerId: owner.id,
    customerId: customer!.id,
    peerE164: peer,
    optOutType: "STOP",
    eventAt: new Date("2026-12-05T12:00:00.000Z"),
  });
  const afterStop = await prisma.customer.findUniqueOrThrow({
    where: { id: customer!.id },
  });
  assert.equal(afterStop.smsOptedOut, true);
  const mktBlocked = assertCanSendSms(afterStop, "MARKETING");
  assert.equal(mktBlocked.ok, false);
  assert.equal(mktBlocked.ok === false && mktBlocked.reason, "opted_out");

  const blockedReply = await replyOwnerSmsConversationDryRun({
    ownerId: owner.id,
    threadId: inj.threadId,
    body: "Should not send",
    businessName: "P8A Journey",
    idempotencyKey: `p8a-reply-blocked-${stamp}`,
  });
  assert.equal(blockedReply.ok, false);
});
