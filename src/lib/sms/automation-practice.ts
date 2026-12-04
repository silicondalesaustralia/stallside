import { prisma } from "@/lib/prisma";
import type { SmsAutomationKey } from "@/generated/prisma/client";
import { setAutomationEnabled } from "./automations";
import {
  enqueueTransactionalSms,
  schedulePickupReminderForOrder,
} from "./transactional-enqueue";
import { drainOwnerTransactionalPractice } from "./transactional-process";

/** Practice-test an automation against the owner's latest eligible order. No Twilio. */
export async function practiceTestAutomation(input: {
  ownerId: string;
  automationKey: SmsAutomationKey;
}): Promise<{ ok: true; message: string } | { ok: false; error: string }> {
  await setAutomationEnabled({
    ownerId: input.ownerId,
    automationKey: input.automationKey,
    enabled: true,
  });

  const order = await prisma.order.findFirst({
    where: {
      ownerId: input.ownerId,
      paymentStatus: {
        in: ["PAID", "DEPOSIT_PAID", "BALANCE_DUE", "CUSTOMER_CONFIRMED"],
      },
    },
    orderBy: { createdAt: "desc" },
    select: {
      id: true,
      customerId: true,
      collectionAt: true,
      totalCents: true,
    },
  });
  if (!order) {
    return {
      ok: false,
      error: "No recent paid order to practice against. Place a test order first.",
    };
  }

  const stamp = Date.now();
  const key = input.automationKey;

  if (key === "pickup_reminder") {
    const collectionAt =
      order.collectionAt && order.collectionAt.getTime() > Date.now() + 3_600_000
        ? order.collectionAt
        : new Date(Date.now() + 26 * 60 * 60_000);
    await schedulePickupReminderForOrder({
      ownerId: input.ownerId,
      orderId: order.id,
      collectionAt,
      customerId: order.customerId,
    });
    await prisma.smsAutomationOutbox.updateMany({
      where: {
        ownerId: input.ownerId,
        orderId: order.id,
        automationKey: "pickup_reminder",
        status: "PENDING",
      },
      data: { scheduledFor: new Date() },
    });
  } else {
    await enqueueTransactionalSms({
      ownerId: input.ownerId,
      orderId: order.id,
      automationKey: key,
      idempotencyKey: `tx:practice:${key}:${order.id}:${stamp}`,
      customerId: order.customerId,
      payload:
        key === "payment_received" || key === "refund_confirmation"
          ? { paymentAmountCents: order.totalCents }
          : null,
    });
  }

  const drained = await drainOwnerTransactionalPractice(input.ownerId, 8);
  return {
    ok: true,
    message: `Practice run finished · processed ${drained.processed} · sent ${drained.sent}`,
  };
}
