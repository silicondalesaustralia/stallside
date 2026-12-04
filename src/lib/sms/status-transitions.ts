import { prisma } from "@/lib/prisma";
import type { LedgerDb } from "./ledger";
import { canProgressSmsStatus, smsStatusRank, SMS_STATUS } from "./status";

export type TransitionResult =
  | { ok: true; status: string; changed: boolean; fromE164?: string | null }
  | { ok: false; reason: string };

export type SmsStatusTransitionInput = {
  messageId: string;
  nextStatus: string;
  providerMessageSid?: string | null;
  error?: string | null;
  /** Provider-confirmed segment count — does not replace reserved until reconcile applies. */
  providerSegmentCount?: number | null;
  /** Persist validated provider From (Messaging Service pool number). */
  providerFromE164?: string | null;
  expectedSid?: string | null;
};

async function runTransition(
  input: SmsStatusTransitionInput,
  db: LedgerDb,
): Promise<TransitionResult> {
  // FOR UPDATE is only valid inside a real transaction — callers must pass tx
  // or use the public wrapper which opens one.
  const rows = await db.$queryRaw<
    Array<{
      id: string;
      status: string;
      providerMessageSid: string | null;
      toE164: string;
      fromE164: string | null;
      segmentCount: number;
    }>
  >`SELECT id, status, "providerMessageSid", "toE164", "fromE164", "segmentCount"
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
  const shouldUpdateFrom =
    !!input.providerFromE164 &&
    (!current.fromE164 || current.fromE164 !== input.providerFromE164);

  if (!shouldChangeStatus && !shouldAttachSid && !shouldUpdateFrom && input.providerSegmentCount == null) {
    return { ok: true, status: current.status, changed: false, fromE164: current.fromE164 };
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
      ...(shouldUpdateFrom ? { fromE164: input.providerFromE164! } : {}),
      ...(error !== undefined ? { error } : {}),
    },
  });

  return {
    ok: true,
    status: nextStatus,
    changed: shouldChangeStatus || shouldAttachSid || shouldUpdateFrom,
    fromE164: shouldUpdateFrom ? input.providerFromE164 : current.fromE164,
  };
}

/**
 * Atomically apply a non-regressing status transition.
 * Always runs inside a transaction so SELECT FOR UPDATE is valid.
 * Pass `db` when already inside an interactive transaction.
 */
export async function applySmsStatusTransition(
  input: SmsStatusTransitionInput,
  db?: LedgerDb,
): Promise<TransitionResult> {
  if (db) return runTransition(input, db);
  return prisma.$transaction(async (tx) => runTransition(input, tx));
}

/**
 * Map Twilio create response status.
 * accepted/queued/scheduled stay QUEUED (SID attached separately) — do not promote to SENT.
 */
export function apiAcceptanceStatus(providerStatus?: string | null): string {
  const raw = (providerStatus ?? "queued").toLowerCase();
  if (raw === "delivered" || raw === "read") return SMS_STATUS.DELIVERED;
  if (raw === "failed" || raw === "undelivered" || raw === "canceled" || raw === "cancelled") {
    return SMS_STATUS.FAILED;
  }
  if (raw === "sent" || raw === "sending") return SMS_STATUS.SENT;
  return SMS_STATUS.QUEUED;
}

/** True if message already shows provider acceptance (do not refund). */
export function hasProviderAcceptanceEvidence(row: {
  status: string;
  providerMessageSid: string | null;
}): boolean {
  if (row.providerMessageSid) return true;
  return row.status === SMS_STATUS.SENT || row.status === SMS_STATUS.DELIVERED;
}

export function statusRankSafe(status: string): number {
  return smsStatusRank(status);
}
