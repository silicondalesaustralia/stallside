import { prisma } from "@/lib/prisma";
import type { LedgerDb } from "./ledger";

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
 * Used for ambiguous STOP and provider OptOutType=STOP at shared-From scope.
 */
export async function upsertPlatformSuppression(
  input: {
    peerE164: string;
    reason: string;
    source: string;
    optOutType?: string | null;
  },
  db: LedgerDb = prisma,
): Promise<void> {
  await db.smsPlatformSuppression.upsert({
    where: { peerE164: input.peerE164 },
    create: {
      peerE164: input.peerE164,
      reason: input.reason,
      source: input.source,
      optOutType: input.optOutType ?? undefined,
    },
    update: {
      reason: input.reason,
      source: input.source,
      optOutType: input.optOutType ?? undefined,
      clearedAt: null,
    },
  });
}

/**
 * Clear platform suppression on attributed START only for this peer.
 * Does not mutate unrelated tenants' Customer.smsOptedOut rows.
 */
export async function clearPlatformSuppression(
  peerE164: string,
  db: LedgerDb = prisma,
): Promise<void> {
  await db.smsPlatformSuppression.updateMany({
    where: { peerE164, clearedAt: null },
    data: { clearedAt: new Date() },
  });
}
