/**
 * Thin helpers that trusted order/email paths call after successful commits.
 * Public hook* helpers schedule via after() when possible so events are durable
 * under serverless without SMS failures interrupting checkout / ops / email.
 * run* helpers are awaitable (tests / recovery).
 */

import {
  enqueueTransactionalSms,
  schedulePickupReminderForOrder,
  cancelPendingTransactionalSms,
} from "./transactional-enqueue";
import { scheduleTransactionalWork } from "./transactional-schedule";
import { prisma } from "@/lib/prisma";

async function loadOrderBasics(orderId: string) {
  return prisma.order.findUnique({
    where: { id: orderId },
    select: {
      id: true,
      ownerId: true,
      customerId: true,
      orderNumber: true,
      paymentStatus: true,
      totalCents: true,
      collectionAt: true,
      handoverMode: true,
      isPreOrder: true,
    },
  });
}

export async function runOrderPaidTransactionalSms(orderId: string): Promise<void> {
  const order = await loadOrderBasics(orderId);
  if (!order) return;

  await enqueueTransactionalSms({
    ownerId: order.ownerId,
    orderId: order.id,
    automationKey: "order_confirmed",
    idempotencyKey: `tx:order_confirmed:${order.id}`,
    customerId: order.customerId,
  });

  if (order.paymentStatus === "PAID") {
    await enqueueTransactionalSms({
      ownerId: order.ownerId,
      orderId: order.id,
      automationKey: "payment_received",
      idempotencyKey: `tx:payment_received:${order.id}:PAID`,
      customerId: order.customerId,
      payload: { paymentAmountCents: order.totalCents },
    });
  }

  if (order.collectionAt && order.handoverMode !== "DELIVER") {
    await schedulePickupReminderForOrder({
      ownerId: order.ownerId,
      orderId: order.id,
      collectionAt: order.collectionAt,
      customerId: order.customerId,
    });
  }
}

export function hookOrderPaidTransactionalSms(orderId: string): void {
  scheduleTransactionalWork(`paid:${orderId}`, () => runOrderPaidTransactionalSms(orderId));
}

export async function runOrderFullyPaidTransactionalSms(orderId: string): Promise<void> {
  const order = await loadOrderBasics(orderId);
  if (!order || order.paymentStatus !== "PAID") return;
  await enqueueTransactionalSms({
    ownerId: order.ownerId,
    orderId: order.id,
    automationKey: "payment_received",
    idempotencyKey: `tx:payment_received:${order.id}:PAID`,
    customerId: order.customerId,
    payload: { paymentAmountCents: order.totalCents },
  });
}

export function hookOrderFullyPaidTransactionalSms(orderId: string): void {
  scheduleTransactionalWork(`fully-paid:${orderId}`, () =>
    runOrderFullyPaidTransactionalSms(orderId),
  );
}

export async function runOrderReadyTransactionalSms(
  ownerId: string,
  orderId: string,
): Promise<void> {
  await enqueueTransactionalSms({
    ownerId,
    orderId,
    automationKey: "order_ready",
    idempotencyKey: `tx:order_ready:${orderId}`,
  });
  // Do NOT auto-cancel pickup reminders merely because the order is marked ready.
}

export function hookOrderReadyTransactionalSms(ownerId: string, orderId: string): void {
  scheduleTransactionalWork(`ready:${orderId}`, () =>
    runOrderReadyTransactionalSms(ownerId, orderId),
  );
}

export async function runOrderCancelledTransactionalSms(
  ownerId: string,
  orderId: string,
): Promise<void> {
  await enqueueTransactionalSms({
    ownerId,
    orderId,
    automationKey: "order_cancelled",
    idempotencyKey: `tx:order_cancelled:${orderId}`,
  });
  await cancelPendingTransactionalSms({
    ownerId,
    orderId,
    automationKey: "pickup_reminder",
    reason: "order_cancelled",
  });
}

export function hookOrderCancelledTransactionalSms(ownerId: string, orderId: string): void {
  scheduleTransactionalWork(`cancelled:${orderId}`, () =>
    runOrderCancelledTransactionalSms(ownerId, orderId),
  );
}

export async function runOrderShippedTransactionalSms(orderId: string): Promise<void> {
  const order = await loadOrderBasics(orderId);
  if (!order) return;
  await enqueueTransactionalSms({
    ownerId: order.ownerId,
    orderId: order.id,
    automationKey: "order_shipped",
    idempotencyKey: `tx:order_shipped:${order.id}`,
    customerId: order.customerId,
  });
}

export function hookOrderShippedTransactionalSms(orderId: string): void {
  scheduleTransactionalWork(`shipped:${orderId}`, () =>
    runOrderShippedTransactionalSms(orderId),
  );
}

export async function runOrderRefundTransactionalSms(input: {
  orderId: string;
  refundedThisTimeCents: number;
  refundEventId: string;
}): Promise<void> {
  const { orderId, refundedThisTimeCents, refundEventId } = input;
  if (refundedThisTimeCents <= 0 || !refundEventId.trim()) return;
  const order = await loadOrderBasics(orderId);
  if (!order) return;
  await enqueueTransactionalSms({
    ownerId: order.ownerId,
    orderId: order.id,
    automationKey: "refund_confirmation",
    idempotencyKey: `tx:refund_confirmation:${order.id}:${refundEventId.trim()}`,
    customerId: order.customerId,
    payload: {
      paymentAmountCents: refundedThisTimeCents,
      refundEventId: refundEventId.trim(),
    },
  });
}

/**
 * Refund confirmation — keyed by trusted refund event id (not amount alone).
 * Independent of email delivery.
 */
export function hookOrderRefundTransactionalSms(input: {
  orderId: string;
  refundedThisTimeCents: number;
  refundEventId: string;
}): void {
  const { orderId, refundEventId } = input;
  scheduleTransactionalWork(`refund:${orderId}:${refundEventId}`, () =>
    runOrderRefundTransactionalSms(input),
  );
}
