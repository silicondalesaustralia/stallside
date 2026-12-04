import test from "node:test";
import assert from "node:assert/strict";
import "dotenv/config";
import { prisma } from "@/lib/prisma";
import { setAutomationEnabled, isAutomationEnabled } from "./automations";
import {
  enqueueTransactionalSms,
  schedulePickupReminderForOrder,
  cancelPendingTransactionalSms,
} from "./transactional-enqueue";
import { processTransactionalSmsOutbox } from "./transactional-process";
import { runOrderPaidTransactionalSms } from "./transactional-hooks";
import { practiceTestAutomation } from "./automation-practice";
import { DRY_RUN_REASON } from "./ledger";
import { isSmsTransactionalCronEnabled } from "./flags";
import { setOrdersOpsStatus } from "@/lib/ops/board";
import { FulfilmentStatus } from "@/lib/ops/enums";

const host = process.env.DATABASE_URL ? new URL(process.env.DATABASE_URL).hostname : "";

test("phase5 transactional: enable, enqueue, idempotency, opt-out, cancel reminder, cross-tenant", async (t) => {
  if (!host.startsWith("ep-empty-cell")) {
    t.skip("Refusing: not empty-cell DATABASE_URL");
    return;
  }
  assert.equal(isSmsTransactionalCronEnabled(), false, "tx cron default OFF");

  const stamp = Date.now();
  const owner = await prisma.owner.findFirst({ include: { stands: { take: 1 } } });
  assert.ok(owner);
  const stand = owner.stands[0];
  assert.ok(stand);

  const otherOwner = await prisma.owner.findFirst({
    where: { id: { not: owner.id } },
  });

  const customer = await prisma.customer.create({
    data: {
      ownerId: owner.id,
      name: `Tx ${stamp} Person`,
      email: `tx.${stamp}@example.com`,
      phone: `+61455${String(stamp).slice(-6)}`,
      smsMarketingOptIn: true,
      smsMarketingOptInAt: new Date(),
    },
  });

  const order = await prisma.order.create({
    data: {
      ownerId: owner.id,
      standId: stand.id,
      orderNumber: `TX-${stamp}`,
      paymentMethod: "CARD",
      paymentStatus: "PAID",
      subtotalCents: 2500,
      totalCents: 2500,
      currency: "AUD",
      customerId: customer.id,
      customerName: customer.name,
      customerPhone: customer.phone,
      receiptEmail: customer.email,
      collectionAt: new Date(Date.now() + 48 * 60 * 60_000),
      handoverMode: "COLLECT",
      isPreOrder: true,
    },
  });

  t.after(async () => {
    await prisma.smsAutomationOutbox.deleteMany({
      where: { ownerId: owner.id, orderId: order.id },
    });
    await prisma.smsMessage.deleteMany({
      where: { ownerId: owner.id, idempotencyKey: { startsWith: "tx:" } },
    });
    await prisma.smsCreditLedger.deleteMany({
      where: {
        ownerId: owner.id,
        reason: DRY_RUN_REASON,
        actionId: { contains: `tx:` },
      },
    });
    await prisma.smsAutomationSetting.deleteMany({ where: { ownerId: owner.id } });
    await prisma.orderFulfilment.deleteMany({ where: { orderId: order.id } });
    await prisma.order.delete({ where: { id: order.id } });
    await prisma.customer.delete({ where: { id: customer.id } });
  });

  // Ensure OFF — enqueue is no-op when disabled (no row or enabled=false)
  await prisma.smsAutomationSetting.deleteMany({ where: { ownerId: owner.id } });
  const disabled = await enqueueTransactionalSms({
    ownerId: owner.id,
    orderId: order.id,
    automationKey: "order_confirmed",
    idempotencyKey: `tx:order_confirmed:${order.id}`,
    customerId: customer.id,
  });
  assert.equal(disabled.ok, true);
  assert.equal(disabled.ok && disabled.skipped, "disabled");

  for (const key of [
    "order_confirmed",
    "payment_received",
    "pickup_reminder",
    "order_ready",
    "order_cancelled",
  ] as const) {
    await setAutomationEnabled({ ownerId: owner.id, automationKey: key, enabled: true });
  }

  await runOrderPaidTransactionalSms(order.id);
  const queued = await prisma.smsAutomationOutbox.count({
    where: { ownerId: owner.id, orderId: order.id, status: "PENDING" },
  });
  assert.ok(queued >= 2);

  // Duplicate payment callback
  await runOrderPaidTransactionalSms(order.id);
  const afterDup = await prisma.smsAutomationOutbox.count({
    where: {
      ownerId: owner.id,
      orderId: order.id,
      automationKey: "order_confirmed",
    },
  });
  assert.equal(afterDup, 1);

  const [a, b] = await Promise.all([
    enqueueTransactionalSms({
      ownerId: owner.id,
      orderId: order.id,
      automationKey: "order_confirmed",
      idempotencyKey: `tx:order_confirmed:${order.id}`,
      customerId: customer.id,
    }),
    enqueueTransactionalSms({
      ownerId: owner.id,
      orderId: order.id,
      automationKey: "order_confirmed",
      idempotencyKey: `tx:order_confirmed:${order.id}`,
      customerId: customer.id,
    }),
  ]);
  assert.ok(a.ok && b.ok);

  const batch1 = await processTransactionalSmsOutbox({
    ownerId: owner.id,
    limit: 20,
    force: true,
  });
  assert.ok(batch1.processed >= 1);
  const msgs = await prisma.smsMessage.findMany({
    where: {
      ownerId: owner.id,
      purpose: "TRANSACTIONAL",
      idempotencyKey: { startsWith: "tx:" },
    },
  });
  assert.ok(msgs.length >= 1);
  assert.ok(msgs.every((m) => m.provider === "DRY_RUN"));

  // Opt-out → skip
  await prisma.customer.update({
    where: { id: customer.id },
    data: { smsOptedOut: true, smsOptedOutAt: new Date() },
  });
  await setAutomationEnabled({
    ownerId: owner.id,
    automationKey: "order_shipped",
    enabled: true,
  });
  await enqueueTransactionalSms({
    ownerId: owner.id,
    orderId: order.id,
    automationKey: "order_shipped",
    idempotencyKey: `tx:order_shipped:${order.id}:optout`,
    customerId: customer.id,
  });
  await processTransactionalSmsOutbox({ ownerId: owner.id, limit: 5, force: true });
  const skippedShip = await prisma.smsAutomationOutbox.findFirst({
    where: { idempotencyKey: `tx:order_shipped:${order.id}:optout` },
  });
  assert.equal(skippedShip?.status, "SKIPPED");
  assert.equal(skippedShip?.skipReason, "opted_out");

  await prisma.customer.update({
    where: { id: customer.id },
    data: { smsOptedOut: false, smsOptedOutAt: null },
  });

  // Unchanged collection scheduling is idempotent
  const collectionAt = new Date(Date.now() + 72 * 60 * 60_000);
  const first = await schedulePickupReminderForOrder({
    ownerId: owner.id,
    orderId: order.id,
    collectionAt,
    customerId: customer.id,
  });
  const second = await schedulePickupReminderForOrder({
    ownerId: owner.id,
    orderId: order.id,
    collectionAt,
    customerId: customer.id,
  });
  assert.equal(first.ok && first.id, second.ok && second.id);
  assert.equal(second.ok && second.skipped, "unchanged_collection");

  // Reschedule to a different time supersedes prior pending
  await schedulePickupReminderForOrder({
    ownerId: owner.id,
    orderId: order.id,
    collectionAt: new Date(Date.now() + 96 * 60 * 60_000),
    customerId: customer.id,
  });
  const reminders = await prisma.smsAutomationOutbox.findMany({
    where: {
      ownerId: owner.id,
      orderId: order.id,
      automationKey: "pickup_reminder",
    },
  });
  assert.ok(reminders.some((r) => r.status === "PENDING"));
  assert.ok(reminders.some((r) => r.status === "CANCELLED"));

  // Ops ready fires order_ready but does NOT cancel pickup reminders
  const pendingBeforeReady = await prisma.smsAutomationOutbox.count({
    where: {
      ownerId: owner.id,
      orderId: order.id,
      automationKey: "pickup_reminder",
      status: "PENDING",
    },
  });
  const ops = await setOrdersOpsStatus({
    ownerId: owner.id,
    orderIds: [order.id],
    status: FulfilmentStatus.READY,
  });
  assert.equal(ops.updated, 1);
  await new Promise((r) => setTimeout(r, 800));
  const readyRow = await prisma.smsAutomationOutbox.findFirst({
    where: {
      ownerId: owner.id,
      orderId: order.id,
      automationKey: "order_ready",
    },
  });
  assert.ok(readyRow);
  const pendingAfterReady = await prisma.smsAutomationOutbox.count({
    where: {
      ownerId: owner.id,
      orderId: order.id,
      automationKey: "pickup_reminder",
      status: "PENDING",
    },
  });
  assert.equal(pendingAfterReady, pendingBeforeReady);

  if (otherOwner) {
    await setAutomationEnabled({
      ownerId: otherOwner.id,
      automationKey: "order_confirmed",
      enabled: true,
    });
    await enqueueTransactionalSms({
      ownerId: otherOwner.id,
      orderId: order.id,
      automationKey: "order_confirmed",
      idempotencyKey: `tx:order_confirmed:xtenant:${order.id}`,
    });
    await processTransactionalSmsOutbox({
      ownerId: otherOwner.id,
      limit: 5,
      force: true,
    });
    const xt = await prisma.smsAutomationOutbox.findFirst({
      where: { idempotencyKey: `tx:order_confirmed:xtenant:${order.id}` },
    });
    assert.equal(xt?.status, "SKIPPED");
    assert.equal(xt?.skipReason, "order_not_found");
    await prisma.smsAutomationOutbox.deleteMany({
      where: { ownerId: otherOwner.id, idempotencyKey: { contains: "xtenant" } },
    });
    await prisma.smsAutomationSetting.deleteMany({
      where: { ownerId: otherOwner.id },
    });
  }

  await cancelPendingTransactionalSms({
    ownerId: owner.id,
    orderId: order.id,
    automationKey: "pickup_reminder",
    reason: "test_cancel",
  });

  await setAutomationEnabled({
    ownerId: owner.id,
    automationKey: "refund_confirmation",
    enabled: true,
  });
  await enqueueTransactionalSms({
    ownerId: owner.id,
    orderId: order.id,
    automationKey: "refund_confirmation",
    idempotencyKey: `tx:refund_confirmation:${order.id}:evt-a`,
    customerId: customer.id,
    payload: { paymentAmountCents: 500, refundEventId: "evt-a" },
  });
  // Equal-value second refund with different event id is allowed
  await enqueueTransactionalSms({
    ownerId: owner.id,
    orderId: order.id,
    automationKey: "refund_confirmation",
    idempotencyKey: `tx:refund_confirmation:${order.id}:evt-b`,
    customerId: customer.id,
    payload: { paymentAmountCents: 500, refundEventId: "evt-b" },
  });
  const refunds = await prisma.smsAutomationOutbox.count({
    where: {
      ownerId: owner.id,
      orderId: order.id,
      automationKey: "refund_confirmation",
    },
  });
  assert.equal(refunds, 2);

  await setAutomationEnabled({
    ownerId: owner.id,
    automationKey: "refund_confirmation",
    enabled: false,
  });
  await processTransactionalSmsOutbox({ ownerId: owner.id, limit: 5, force: true });
  const refundRow = await prisma.smsAutomationOutbox.findFirst({
    where: { idempotencyKey: `tx:refund_confirmation:${order.id}:evt-a` },
  });
  assert.equal(refundRow?.status, "CANCELLED");
  assert.equal(refundRow?.skipReason, "disabled");
});

test("phase5 hardening: practice isolation + defaults off", async (t) => {
  if (!host.startsWith("ep-empty-cell")) {
    t.skip("Refusing: not empty-cell DATABASE_URL");
    return;
  }

  const stamp = Date.now();
  const owner = await prisma.owner.findFirst({ include: { stands: { take: 1 } } });
  assert.ok(owner);
  const stand = owner.stands[0];
  assert.ok(stand);

  const customer = await prisma.customer.create({
    data: {
      ownerId: owner.id,
      name: `Pr ${stamp}`,
      email: `pr.${stamp}@example.com`,
      phone: `+61466${String(stamp).slice(-6)}`,
    },
  });
  const order = await prisma.order.create({
    data: {
      ownerId: owner.id,
      standId: stand.id,
      orderNumber: `PR-${stamp}`,
      paymentMethod: "CARD",
      paymentStatus: "PAID",
      subtotalCents: 1200,
      totalCents: 1200,
      currency: "AUD",
      customerId: customer.id,
      customerName: customer.name,
      customerPhone: customer.phone,
      receiptEmail: customer.email,
      collectionAt: new Date(Date.now() + 50 * 60 * 60_000),
      handoverMode: "COLLECT",
      isPreOrder: true,
    },
  });

  // Genuine pending reminder that practice must not touch
  await setAutomationEnabled({
    ownerId: owner.id,
    automationKey: "pickup_reminder",
    enabled: true,
  });
  const reminder = await schedulePickupReminderForOrder({
    ownerId: owner.id,
    orderId: order.id,
    collectionAt: order.collectionAt!,
    customerId: customer.id,
  });
  assert.ok(reminder.ok && reminder.id);

  // Ensure order_confirmed stays OFF
  assert.equal(await isAutomationEnabled(owner.id, "order_confirmed"), false);

  const practice = await practiceTestAutomation({
    ownerId: owner.id,
    automationKey: "order_confirmed",
  });
  assert.equal(practice.ok, true);
  assert.match(practice.ok ? practice.message : "", /Practice completed/i);

  // Practice must NOT enable the automation
  assert.equal(await isAutomationEnabled(owner.id, "order_confirmed"), false);

  // Genuine reminder still pending
  const reminderRow = await prisma.smsAutomationOutbox.findUnique({
    where: { id: reminder.id! },
  });
  assert.equal(reminderRow?.status, "PENDING");

  const practiceRows = await prisma.smsAutomationOutbox.findMany({
    where: {
      ownerId: owner.id,
      idempotencyKey: { startsWith: "tx:practice-test:" },
    },
  });
  assert.ok(practiceRows.length >= 1);
  assert.ok(
    practiceRows.every((r) => {
      const p = r.payload && typeof r.payload === "object" ? (r.payload as Record<string, unknown>) : {};
      return p.source === "practice_test";
    }),
  );

  t.after(async () => {
    await prisma.smsAutomationOutbox.deleteMany({
      where: { ownerId: owner.id, OR: [{ orderId: order.id }, { idempotencyKey: { startsWith: "tx:practice-test:" } }] },
    });
    await prisma.smsMessage.deleteMany({
      where: {
        ownerId: owner.id,
        OR: [
          { idempotencyKey: { startsWith: "tx:practice-test:" } },
          { idempotencyKey: { startsWith: `tx:pickup_reminder:${order.id}` } },
        ],
      },
    });
    await prisma.smsAutomationSetting.deleteMany({ where: { ownerId: owner.id } });
    await prisma.order.delete({ where: { id: order.id } });
    await prisma.customer.delete({ where: { id: customer.id } });
  });
});
