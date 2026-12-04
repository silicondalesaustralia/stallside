/**
 * Thin helpers that trusted order/email paths call after successful commits.
 * All enqueue failures are swallowed so checkout / ops / email never break.
 */

import {
  enqueueTransactionalSms,
  schedulePickupReminderForOrder,
  cancelPendingTransactionalSms,
} from "./transactional-enqueue";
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

/** After successful payment fulfilment — order confirmed (+ payment when fully paid). */
export async function hookOrderPaidTransactionalSms(orderId: string): Promise<void> {
  try {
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
  } catch (err) {
    console.error("[sms-tx] hookOrderPaid failed", orderId, err);
  }
}

/** When deposit later becomes fully paid (balance capture). */
export async function hookOrderFullyPaidTransactionalSms(orderId: string): Promise<void> {
  try {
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
  } catch (err) {
    console.error("[sms-tx] hookOrderFullyPaid failed", orderId, err);
  }
}

export async function hookOrderReadyTransactionalSms(
  ownerId: string,
  orderId: string,
): Promise<void> {
  try {
    await enqueueTransactionalSms({
      ownerId,
      orderId,
      automationKey: "order_ready",
      idempotencyKey: `tx:order_ready:${orderId}`,
    });
    await cancelPendingTransactionalSms({
      ownerId,
      orderId,
      automationKey: "pickup_reminder",
      reason: "ready_now",
    });
  } catch (err) {
    console.error("[sms-tx] hookOrderReady failed", orderId, err);
  }
}

export async function hookOrderCancelledTransactionalSms(
  ownerId: string,
  orderId: string,
): Promise<void> {
  try {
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
  } catch (err) {
    console.error("[sms-tx] hookOrderCancelled failed", orderId, err);
  }
}

export async function hookOrderShippedTransactionalSms(orderId: string): Promise<void> {
  try {
    const order = await loadOrderBasics(orderId);
    if (!order) return;
    await enqueueTransactionalSms({
      ownerId: order.ownerId,
      orderId: order.id,
      automationKey: "order_shipped",
      idempotencyKey: `tx:order_shipped:${order.id}`,
      customerId: order.customerId,
    });
  } catch (err) {
    console.error("[sms-tx] hookOrderShipped failed", orderId, err);
  }
}

export async function hookOrderRefundTransactionalSms(
  orderId: string,
  refundedThisTimeCents: number,
): Promise<void> {
  try {
    if (refundedThisTimeCents <= 0) return;
    const order = await loadOrderBasics(orderId);
    if (!order) return;
    await enqueueTransactionalSms({
      ownerId: order.ownerId,
      orderId: order.id,
      automationKey: "refund_confirmation",
      idempotencyKey: `tx:refund_confirmation:${order.id}:${refundedThisTimeCents}`,
      customerId: order.customerId,
      payload: { paymentAmountCents: refundedThisTimeCents },
    });
  } catch (err) {
    console.error("[sms-tx] hookOrderRefund failed", orderId, err);
  }
}
