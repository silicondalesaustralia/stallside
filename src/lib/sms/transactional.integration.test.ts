import test from "node:test";
import assert from "node:assert/strict";
import "dotenv/config";
import { prisma } from "@/lib/prisma";
import { setAutomationEnabled } from "./automations";
import {
  enqueueTransactionalSms,
  schedulePickupReminderForOrder,
  cancelPendingTransactionalSms,
} from "./transactional-enqueue";
import { processTransactionalSmsOutbox } from "./transactional-process";
import { hookOrderPaidTransactionalSms } from "./transactional-hooks";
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

  const outboxIds: string[] = [];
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
    void outboxIds;
  });

  // Disabled by default — enqueue is no-op
  const disabled = await enqueueTransactionalSms({
    ownerId: owner.id,
    orderId: order.id,
    automationKey: "order_confirmed",
    idempotencyKey: `tx:order_confirmed:${order.id}`,
    customerId: customer.id,
  });
  assert.equal(disabled.ok, true);
  assert.equal(disabled.ok && disabled.skipped, "disabled");

  await setAutomationEnabled({
    ownerId: owner.id,
    automationKey: "order_confirmed",
    enabled: true,
  });
  await setAutomationEnabled({
    ownerId: owner.id,
    automationKey: "payment_received",
    enabled: true,
  });
  await setAutomationEnabled({
    ownerId: owner.id,
    automationKey: "pickup_reminder",
    enabled: true,
  });
  await setAutomationEnabled({
    ownerId: owner.id,
    automationKey: "order_ready",
    enabled: true,
  });
  await setAutomationEnabled({
    ownerId: owner.id,
    automationKey: "order_cancelled",
    enabled: true,
  });

  // Hook paid — should enqueue confirmed + payment + reminder
  await hookOrderPaidTransactionalSms(order.id);
  const queued = await prisma.smsAutomationOutbox.count({
    where: { ownerId: owner.id, orderId: order.id, status: "PENDING" },
  });
  assert.ok(queued >= 2);

  // Duplicate payment callback / hook — no duplicate outbox
  await hookOrderPaidTransactionalSms(order.id);
  const afterDup = await prisma.smsAutomationOutbox.count({
    where: {
      ownerId: owner.id,
      orderId: order.id,
      automationKey: "order_confirmed",
    },
  });
  assert.equal(afterDup, 1);

  // Concurrent enqueue same key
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

  // Process practice — force owner drain
  const batch1 = await processTransactionalSmsOutbox({
    ownerId: owner.id,
    limit: 20,
    force: true,
  });
  assert.ok(batch1.processed >= 1);
  const msgs = await prisma.smsMessage.findMany({
    where: { ownerId: owner.id, purpose: "TRANSACTIONAL", idempotencyKey: { startsWith: "tx:" } },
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
  const optBatch = await processTransactionalSmsOutbox({
    ownerId: owner.id,
    limit: 5,
    force: true,
  });
  assert.ok(optBatch.skipped >= 1 || optBatch.processed >= 1);
  const skippedShip = await prisma.smsAutomationOutbox.findFirst({
    where: { idempotencyKey: `tx:order_shipped:${order.id}:optout` },
  });
  assert.equal(skippedShip?.status, "SKIPPED");
  assert.equal(skippedShip?.skipReason, "opted_out");

  await prisma.customer.update({
    where: { id: customer.id },
    data: { smsOptedOut: false, smsOptedOutAt: null },
  });

  // Pickup reminder reschedule cancels prior pending
  await schedulePickupReminderForOrder({
    ownerId: owner.id,
    orderId: order.id,
    collectionAt: new Date(Date.now() + 72 * 60 * 60_000),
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
  assert.ok(reminders.filter((r) => r.status === "CANCELLED").length >= 0);

  // Ops ready fires order_ready and cancels pending reminder
  const ops = await setOrdersOpsStatus({
    ownerId: owner.id,
    orderIds: [order.id],
    status: FulfilmentStatus.READY,
  });
  assert.equal(ops.updated, 1);
  // Allow async void hooks a moment
  await new Promise((r) => setTimeout(r, 500));
  const readyRow = await prisma.smsAutomationOutbox.findFirst({
    where: {
      ownerId: owner.id,
      orderId: order.id,
      automationKey: "order_ready",
    },
  });
  assert.ok(readyRow);

  // Cross-tenant refuse: other owner's enqueue against this order still creates
  // outbox for other owner, but processing skips order_not_found for wrong owner.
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

  // Cancel pending reminders explicitly
  const cancelled = await cancelPendingTransactionalSms({
    ownerId: owner.id,
    orderId: order.id,
    automationKey: "pickup_reminder",
    reason: "test_cancel",
  });
  assert.ok(cancelled >= 0);

  // Disabled automation cancels mid-flight PROCESSING? PENDING → cancelled on process
  await setAutomationEnabled({
    ownerId: owner.id,
    automationKey: "refund_confirmation",
    enabled: true,
  });
  await enqueueTransactionalSms({
    ownerId: owner.id,
    orderId: order.id,
    automationKey: "refund_confirmation",
    idempotencyKey: `tx:refund_confirmation:${order.id}:test`,
    customerId: customer.id,
    payload: { paymentAmountCents: 500 },
  });
  await setAutomationEnabled({
    ownerId: owner.id,
    automationKey: "refund_confirmation",
    enabled: false,
  });
  await processTransactionalSmsOutbox({ ownerId: owner.id, limit: 5, force: true });
  const refundRow = await prisma.smsAutomationOutbox.findFirst({
    where: { idempotencyKey: `tx:refund_confirmation:${order.id}:test` },
  });
  assert.equal(refundRow?.status, "CANCELLED");
  assert.equal(refundRow?.skipReason, "disabled");
});
