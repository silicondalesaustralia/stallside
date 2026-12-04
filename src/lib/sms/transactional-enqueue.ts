import type { SmsAutomationKey, Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import { isAutomationEnabled } from "./automations";
import { isSmsSendingEnabled } from "./flags";
import { ownerAllowedForTransactionalSms } from "./transactional-allowlist";

export type EnqueueTransactionalSmsInput = {
  ownerId: string;
  orderId: string;
  automationKey: SmsAutomationKey;
  /** Stable key without timestamps — unique per owner. */
  idempotencyKey: string;
  customerId?: string | null;
  scheduledFor?: Date | null;
  payload?: Record<string, unknown> | null;
  /**
   * Manual practice-test rows skip the enabled-gate and use isolated ids.
   * Must never be set for genuine order events.
   */
  practiceTest?: boolean;
};

function isUniqueViolation(message: string): boolean {
  return /unique/i.test(message);
}

/**
 * Durable outbox enqueue. No-op when automation disabled (unless practiceTest).
 * Never backfills history — only called from live trusted events or isolated practice tests.
 * Failures must be caught by callers so checkout/ops/email continue.
 */
export async function enqueueTransactionalSms(
  input: EnqueueTransactionalSmsInput,
): Promise<{ ok: true; id: string | null; skipped?: string } | { ok: false; error: string }> {
  void isSmsSendingEnabled();

  try {
    if (!(await ownerAllowedForTransactionalSms(input.ownerId))) {
      return { ok: true, id: null, skipped: "owner_not_allowlisted" };
    }

    if (!input.practiceTest) {
      const enabled = await isAutomationEnabled(input.ownerId, input.automationKey);
      if (!enabled) return { ok: true, id: null, skipped: "disabled" };
    }

    const existing = await prisma.smsAutomationOutbox.findUnique({
      where: {
        ownerId_idempotencyKey: {
          ownerId: input.ownerId,
          idempotencyKey: input.idempotencyKey,
        },
      },
      select: { id: true, status: true },
    });
    if (existing) return { ok: true, id: existing.id, skipped: "duplicate" };

    const payload: Record<string, unknown> = {
      ...(input.payload ?? {}),
      ...(input.practiceTest
        ? { source: "practice_test" }
        : { source: (input.payload as { source?: string } | null)?.source ?? "automation" }),
    };

    const row = await prisma.smsAutomationOutbox.create({
      data: {
        ownerId: input.ownerId,
        orderId: input.orderId,
        customerId: input.customerId ?? null,
        automationKey: input.automationKey,
        idempotencyKey: input.idempotencyKey,
        status: "PENDING",
        scheduledFor: input.scheduledFor ?? null,
        payload: payload as Prisma.InputJsonValue,
        practiceMode: true,
      },
      select: { id: true },
    });
    return { ok: true, id: row.id };
  } catch (err) {
    const message = err instanceof Error ? err.message : "enqueue_failed";
    if (isUniqueViolation(message)) {
      return { ok: true, id: null, skipped: "duplicate_race" };
    }
    console.error("[sms-tx] enqueue failed", input.automationKey, input.orderId, err);
    return { ok: false, error: message };
  }
}

/**
 * Cancel pending outbox rows only (never PROCESSING — protects cancel vs worker races).
 * Practice-test rows are never cancelled by genuine order lifecycle.
 */
export async function cancelPendingTransactionalSms(input: {
  ownerId: string;
  orderId: string;
  automationKey: SmsAutomationKey;
  reason?: string;
}): Promise<number> {
  const pending = await prisma.smsAutomationOutbox.findMany({
    where: {
      ownerId: input.ownerId,
      orderId: input.orderId,
      automationKey: input.automationKey,
      status: "PENDING",
    },
    select: { id: true, payload: true },
  });

  const ids = pending
    .filter((row) => {
      const payload =
        row.payload && typeof row.payload === "object"
          ? (row.payload as Record<string, unknown>)
          : {};
      return payload.source !== "practice_test";
    })
    .map((row) => row.id);

  if (!ids.length) return 0;

  const res = await prisma.smsAutomationOutbox.updateMany({
    where: { id: { in: ids }, status: "PENDING" },
    data: {
      status: "CANCELLED",
      skipReason: input.reason ?? "superseded",
      claimToken: null,
      claimedAt: null,
    },
  });
  return res.count;
}

function collectionAtIso(collectionAt: Date): string {
  return collectionAt.toISOString();
}

/**
 * Schedule pickup reminder relative to collectionAt.
 * Unchanged collection time is idempotent (preserves valid pending reminders).
 * Only supersedes pending reminders when collection time genuinely changes.
 */
export async function schedulePickupReminderForOrder(input: {
  ownerId: string;
  orderId: string;
  collectionAt: Date;
  customerId?: string | null;
  payload?: Record<string, unknown> | null;
}): Promise<ReturnType<typeof enqueueTransactionalSms>> {
  const collectionMs = input.collectionAt.getTime();
  if (!Number.isFinite(collectionMs) || collectionMs <= Date.now()) {
    return { ok: true, id: null, skipped: "collection_past" };
  }

  const iso = collectionAtIso(input.collectionAt);
  const idempotencyKey = `tx:pickup_reminder:${input.orderId}:${iso}`;

  const same = await prisma.smsAutomationOutbox.findFirst({
    where: {
      ownerId: input.ownerId,
      orderId: input.orderId,
      automationKey: "pickup_reminder",
      idempotencyKey,
      status: { in: ["PENDING", "PROCESSING", "SENT"] },
    },
    select: { id: true, status: true },
  });
  if (same) {
    return { ok: true, id: same.id, skipped: "unchanged_collection" };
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

  // Atomically supersede only pending reminders for a different collection time.
  const others = await prisma.smsAutomationOutbox.findMany({
    where: {
      ownerId: input.ownerId,
      orderId: input.orderId,
      automationKey: "pickup_reminder",
      status: "PENDING",
      NOT: { idempotencyKey },
    },
    select: { id: true, payload: true },
  });
  const supersedeIds = others
    .filter((row) => {
      const payload =
        row.payload && typeof row.payload === "object"
          ? (row.payload as Record<string, unknown>)
          : {};
      return payload.source !== "practice_test";
    })
    .map((r) => r.id);
  if (supersedeIds.length) {
    await prisma.smsAutomationOutbox.updateMany({
      where: { id: { in: supersedeIds }, status: "PENDING" },
      data: {
        status: "CANCELLED",
        skipReason: "collection_rescheduled",
        claimToken: null,
        claimedAt: null,
      },
    });
  }

  return enqueueTransactionalSms({
    ownerId: input.ownerId,
    orderId: input.orderId,
    automationKey: "pickup_reminder",
    idempotencyKey,
    customerId: input.customerId,
    scheduledFor,
    payload: {
      ...(input.payload ?? {}),
      collectionAtIso: iso,
      source: "automation",
    },
  });
}
