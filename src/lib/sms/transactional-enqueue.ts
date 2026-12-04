import type { SmsAutomationKey, Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import { isAutomationEnabled } from "./automations";
import { isSmsSendingEnabled } from "./flags";

export type EnqueueTransactionalSmsInput = {
  ownerId: string;
  orderId: string;
  automationKey: SmsAutomationKey;
  /** Stable key without timestamps — unique per owner. */
  idempotencyKey: string;
  customerId?: string | null;
  scheduledFor?: Date | null;
  payload?: Record<string, unknown> | null;
};

/**
 * Durable outbox enqueue. No-op when automation disabled.
 * Never backfills history — only called from live trusted events.
 * Failures must be caught by callers so checkout/ops/email continue.
 */
export async function enqueueTransactionalSms(
  input: EnqueueTransactionalSmsInput,
): Promise<{ ok: true; id: string | null; skipped?: string } | { ok: false; error: string }> {
  void isSmsSendingEnabled();

  try {
    const enabled = await isAutomationEnabled(input.ownerId, input.automationKey);
    if (!enabled) return { ok: true, id: null, skipped: "disabled" };

    const existing = await prisma.smsAutomationOutbox.findUnique({
      where: {
        ownerId_idempotencyKey: {
          ownerId: input.ownerId,
          idempotencyKey: input.idempotencyKey,
        },
      },
      select: { id: true },
    });
    if (existing) return { ok: true, id: existing.id, skipped: "duplicate" };

    const row = await prisma.smsAutomationOutbox.create({
      data: {
        ownerId: input.ownerId,
        orderId: input.orderId,
        customerId: input.customerId ?? null,
        automationKey: input.automationKey,
        idempotencyKey: input.idempotencyKey,
        status: "PENDING",
        scheduledFor: input.scheduledFor ?? null,
        payload: (input.payload ?? undefined) as Prisma.InputJsonValue | undefined,
        practiceMode: true,
      },
      select: { id: true },
    });
    return { ok: true, id: row.id };
  } catch (err) {
    const message = err instanceof Error ? err.message : "enqueue_failed";
    // Unique race → treat as duplicate success.
    if (/unique/i.test(message)) {
      return { ok: true, id: null, skipped: "duplicate_race" };
    }
    console.error("[sms-tx] enqueue failed", input.automationKey, input.orderId, err);
    return { ok: false, error: message };
  }
}

/** Cancel pending/scheduled outbox rows for an order + automation (e.g. reschedule pickup). */
export async function cancelPendingTransactionalSms(input: {
  ownerId: string;
  orderId: string;
  automationKey: SmsAutomationKey;
  reason?: string;
}): Promise<number> {
  const res = await prisma.smsAutomationOutbox.updateMany({
    where: {
      ownerId: input.ownerId,
      orderId: input.orderId,
      automationKey: input.automationKey,
      status: { in: ["PENDING", "PROCESSING"] },
    },
    data: {
      status: "CANCELLED",
      skipReason: input.reason ?? "superseded",
      claimToken: null,
      claimedAt: null,
    },
  });
  return res.count;
}

/** Schedule pickup reminder relative to collectionAt; cancels prior pending reminders. */
export async function schedulePickupReminderForOrder(input: {
  ownerId: string;
  orderId: string;
  collectionAt: Date;
  customerId?: string | null;
  payload?: Record<string, unknown> | null;
}): Promise<ReturnType<typeof enqueueTransactionalSms>> {
  await cancelPendingTransactionalSms({
    ownerId: input.ownerId,
    orderId: input.orderId,
    automationKey: "pickup_reminder",
    reason: "rescheduled",
  });

  const collectionMs = input.collectionAt.getTime();
  if (!Number.isFinite(collectionMs) || collectionMs <= Date.now()) {
    return { ok: true, id: null, skipped: "collection_past" };
  }

  // Prefer ~24h before; if closer, 2h before; never schedule in the past.
  const dayBefore = collectionMs - 24 * 60 * 60_000;
  const twoHoursBefore = collectionMs - 2 * 60 * 60_000;
  let scheduledFor = new Date(dayBefore > Date.now() ? dayBefore : twoHoursBefore);
  if (scheduledFor.getTime() <= Date.now()) {
    scheduledFor = new Date(Date.now() + 60_000);
  }
  if (scheduledFor.getTime() >= collectionMs) {
    return { ok: true, id: null, skipped: "too_soon" };
  }

  const idempotencyKey = `tx:pickup_reminder:${input.orderId}:${input.collectionAt.toISOString()}`;
  return enqueueTransactionalSms({
    ownerId: input.ownerId,
    orderId: input.orderId,
    automationKey: "pickup_reminder",
    idempotencyKey,
    customerId: input.customerId,
    scheduledFor,
    payload: input.payload,
  });
}

/**
 * Fire-and-forget safe wrapper — never throws to callers.
 * Use from after() / ops / shipping / refund paths.
 */
export function safeEnqueueTransactionalSms(
  input: EnqueueTransactionalSmsInput,
): void {
  void enqueueTransactionalSms(input).catch((err) => {
    console.error("[sms-tx] safe enqueue error", err);
  });
}
