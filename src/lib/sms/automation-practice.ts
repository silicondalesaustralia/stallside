import { randomUUID } from "crypto";
import { prisma } from "@/lib/prisma";
import type { SmsAutomationKey } from "@/generated/prisma/client";
import { enqueueTransactionalSms } from "./transactional-enqueue";
import { processSingleTransactionalOutbox } from "./transactional-process";

/**
 * Isolated manual practice test. Never Twilio.
 * - Does NOT enable automations
 * - Does NOT drain unrelated pending outbox rows
 * - Does NOT cancel/reschedule genuine reminders
 * - Does NOT create/modify customers, order links, or order data
 */
export async function practiceTestAutomation(input: {
  ownerId: string;
  automationKey: SmsAutomationKey;
}): Promise<{ ok: true; message: string } | { ok: false; error: string }> {
  const practiceTestId = randomUUID();
  const key = input.automationKey;

  // Read-only sample context from latest eligible order (no writes).
  const order = await prisma.order.findFirst({
    where: {
      ownerId: input.ownerId,
      paymentStatus: {
        in: ["PAID", "DEPOSIT_PAID", "BALANCE_DUE", "CUSTOMER_CONFIRMED"],
      },
      customerId: { not: null },
    },
    orderBy: { createdAt: "desc" },
    select: {
      id: true,
      customerId: true,
      totalCents: true,
      orderNumber: true,
    },
  });
  if (!order?.customerId) {
    return {
      ok: false,
      error:
        "No recent paid order with a linked customer to practice against. Place a test order first.",
    };
  }

  const customer = await prisma.customer.findFirst({
    where: { id: order.customerId, ownerId: input.ownerId },
    select: { id: true, phone: true },
  });
  if (!customer?.phone) {
    return {
      ok: false,
      error: "That order’s customer has no phone number for a practice test.",
    };
  }

  const idempotencyKey = `tx:practice-test:${key}:${practiceTestId}`;
  const enqueued = await enqueueTransactionalSms({
    ownerId: input.ownerId,
    orderId: order.id,
    automationKey: key,
    idempotencyKey,
    customerId: customer.id,
    scheduledFor: new Date(),
    practiceTest: true,
    payload: {
      source: "practice_test",
      practiceTestId,
      paymentAmountCents:
        key === "payment_received" || key === "refund_confirmation"
          ? order.totalCents
          : undefined,
      sampleOrderRef: order.orderNumber,
    },
  });

  if (!enqueued.ok || !enqueued.id) {
    return {
      ok: false,
      error: enqueued.ok
        ? `Practice test not queued (${enqueued.skipped ?? "unknown"}).`
        : enqueued.error,
    };
  }

  const drained = await processSingleTransactionalOutbox(input.ownerId, enqueued.id);
  if (drained.sent > 0) {
    return {
      ok: true,
      message: `Practice completed for ${key.replaceAll("_", " ")} (sample order ${order.orderNumber}).`,
    };
  }
  if (drained.skipped > 0) {
    return {
      ok: false,
      error: "Practice test was skipped (phone, consent, or suppression). Automations were not changed.",
    };
  }
  return {
    ok: false,
    error: "Practice test did not complete. Automations were not changed.",
  };
}
