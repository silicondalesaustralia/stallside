import { prisma } from "@/lib/prisma";
import type { LedgerDb } from "./ledger";
import {
  encodeSuppressionSource,
  parseSuppressionEventAt,
} from "./consent-record";

/** Active platform-level suppression (shared number / Advanced Opt-Out). */
export async function isPeerPlatformSuppressed(
  peerE164: string,
  db: LedgerDb = prisma,
): Promise<boolean> {
  const row = await db.smsPlatformSuppression.findUnique({
    where: { peerE164 },
    select: { clearedAt: true },
  });
  return !!row && row.clearedAt == null;
}

/**
 * Persist platform suppression without guessing a tenant owner.
 * When eventAt is provided, older events do not overwrite newer suppression state.
 * When eventAt is missing, fails closed (no write) — receipt time is not used.
 */
export async function upsertPlatformSuppression(
  input: {
    peerE164: string;
    reason: string;
    source: string;
    optOutType?: string | null;
    /** Genuine provider event time — required for ordered writes. */
    eventAt?: Date | null;
  },
  db: LedgerDb = prisma,
): Promise<"applied" | "skipped_stale" | "skipped_no_event_time"> {
  if (!input.eventAt) return "skipped_no_event_time";

  const existing = await db.smsPlatformSuppression.findUnique({
    where: { peerE164: input.peerE164 },
    select: { source: true, clearedAt: true },
  });
  const priorAt = parseSuppressionEventAt(existing?.source);
  if (priorAt && priorAt.getTime() > input.eventAt.getTime()) {
    return "skipped_stale";
  }

  const source = encodeSuppressionSource(input.source, input.eventAt);
  await db.smsPlatformSuppression.upsert({
    where: { peerE164: input.peerE164 },
    create: {
      peerE164: input.peerE164,
      reason: input.reason,
      source,
      optOutType: input.optOutType ?? undefined,
    },
    update: {
      reason: input.reason,
      source,
      optOutType: input.optOutType ?? undefined,
      clearedAt: null,
    },
  });
  return "applied";
}

/**
 * Clear platform suppression on attributed START only for this peer.
 * Requires genuine eventAt; older START does not clear a newer STOP.
 */
export async function clearPlatformSuppression(
  peerE164: string,
  db: LedgerDb = prisma,
  eventAt?: Date | null,
): Promise<"applied" | "skipped_stale" | "skipped_no_event_time"> {
  if (!eventAt) return "skipped_no_event_time";

  const existing = await db.smsPlatformSuppression.findUnique({
    where: { peerE164 },
    select: { source: true, clearedAt: true },
  });
  if (!existing || existing.clearedAt) return "applied";
  const priorAt = parseSuppressionEventAt(existing.source);
  if (priorAt && priorAt.getTime() > eventAt.getTime()) {
    return "skipped_stale";
  }

  await db.smsPlatformSuppression.updateMany({
    where: { peerE164, clearedAt: null },
    data: {
      clearedAt: eventAt,
      source: encodeSuppressionSource("inbound_start_clear", eventAt),
    },
  });
  return "applied";
}
