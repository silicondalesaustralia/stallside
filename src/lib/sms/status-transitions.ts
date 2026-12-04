import { prisma } from "@/lib/prisma";
import type { LedgerDb } from "./ledger";
import { canProgressSmsStatus, smsStatusRank, SMS_STATUS } from "./status";

export type TransitionResult =
  | { ok: true; status: string; changed: boolean }
  | { ok: false; reason: string };

/**
 * Atomically apply a status transition that never regresses.
 * Optionally attach providerMessageSid when currently null (must agree if set).
 */
export async function applySmsStatusTransition(
  input: {
    messageId: string;
    nextStatus: string;
    providerMessageSid?: string | null;
    error?: string | null;
    segmentCount?: number | null;
    /** When both mid and sid present on caller side — verify agreement. */
    expectedSid?: string | null;
  },
  db: LedgerDb = prisma,
): Promise<TransitionResult> {
  const rows = await db.$queryRaw<
    Array<{
      id: string;
      status: string;
      providerMessageSid: string | null;
      toE164: string;
      fromE164: string | null;
    }>
  >`SELECT id, status, "providerMessageSid", "toE164", "fromE164"
    FROM "SmsMessage"
    WHERE id = ${input.messageId}
    FOR UPDATE`;

  const current = rows[0];
  if (!current) return { ok: false, reason: "not_found" };

  if (input.expectedSid && current.providerMessageSid && current.providerMessageSid !== input.expectedSid) {
    return { ok: false, reason: "sid_mismatch" };
  }
  if (
    input.providerMessageSid &&
    current.providerMessageSid &&
    current.providerMessageSid !== input.providerMessageSid
  ) {
    return { ok: false, reason: "sid_mismatch" };
  }

  const nextSid = current.providerMessageSid ?? input.providerMessageSid ?? null;
  const shouldChangeStatus = canProgressSmsStatus(current.status, input.nextStatus);
  const shouldAttachSid = !current.providerMessageSid && !!input.providerMessageSid;
  const shouldUpdateSegments =
    typeof input.segmentCount === "number" &&
    input.segmentCount > 0 &&
    // Only bump segments when not regressing delivery state awkwardly; always ok on same/progress.
    (shouldChangeStatus || current.status === input.nextStatus || shouldAttachSid);

  if (!shouldChangeStatus && !shouldAttachSid && input.segmentCount == null) {
    return { ok: true, status: current.status, changed: false };
  }

  const nextStatus = shouldChangeStatus ? input.nextStatus : current.status;
  const error =
    nextStatus === SMS_STATUS.FAILED
      ? (input.error ?? null)
      : shouldChangeStatus && nextStatus !== SMS_STATUS.FAILED
        ? null
        : undefined;

  await db.smsMessage.update({
    where: { id: input.messageId },
    data: {
      status: nextStatus,
      providerMessageSid: nextSid ?? undefined,
      ...(typeof input.segmentCount === "number" && shouldUpdateSegments
        ? { segmentCount: input.segmentCount }
        : {}),
      ...(error !== undefined ? { error } : {}),
    },
  });

  return {
    ok: true,
    status: nextStatus,
    changed: shouldChangeStatus || shouldAttachSid,
  };
}

/** Map provider API acceptance onto non-regressing status (QUEUED/UNCERTAIN → SENT only). */
export function apiAcceptanceStatus(providerStatus?: string | null): string {
  const raw = (providerStatus ?? "queued").toLowerCase();
  if (raw === "delivered" || raw === "read") return SMS_STATUS.DELIVERED;
  if (raw === "failed" || raw === "undelivered" || raw === "canceled" || raw === "cancelled") {
    return SMS_STATUS.FAILED;
  }
  if (raw === "sent" || raw === "sending") return SMS_STATUS.SENT;
  // accepted/queued/scheduled → SENT only if we got a SID (caller ensures); treat as SENT floor
  return SMS_STATUS.SENT;
}

export function statusRankSafe(status: string): number {
  return smsStatusRank(status);
}
