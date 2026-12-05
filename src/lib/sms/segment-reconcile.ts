import { prisma } from "@/lib/prisma";
import {
  consumeSmsCredits,
  DRY_RUN_REASON,
  TEST_REASON,
  type LedgerDb,
  type SmsCreditMode,
} from "./ledger";
import { smsCreditPeriodKey } from "./packs";

function excessReleaseMeta(mode: SmsCreditMode): { source: string; reason: string } {
  if (mode === "test") return { source: "test_refund", reason: TEST_REASON };
  if (mode === "dry_run") return { source: "dry_run_refund", reason: DRY_RUN_REASON };
  return { source: "refund", reason: "allowance" };
}

/**
 * Reconcile reserved (immutable expectedSegments) vs provider num_segments.
 * - actual > reserved → charge delta exactly once (idempotent actionId)
 * - actual < reserved → credit excess exactly once (idempotent)
 * - providerSegments missing → leave pending (never mark applied)
 * - unresolved/failed stay pending|failed
 * Idempotent retries after applied are no-ops.
 */
export async function reconcileProviderSegments(input: {
  messageId: string;
  ownerId: string;
  actionId: string;
  expectedSegments: number;
  providerSegments: number | null | undefined;
  isPro: boolean;
  mode: SmsCreditMode;
  db?: LedgerDb;
}): Promise<{ ok: boolean; status: string }> {
  const run = async (db: LedgerDb) => {
    const existing = await db.smsSegmentReconcile.findUnique({
      where: { messageId: input.messageId },
    });

    if (existing?.status === "applied") {
      return { ok: true, status: "applied" };
    }

    if (
      input.providerSegments == null ||
      !Number.isFinite(input.providerSegments) ||
      input.providerSegments <= 0
    ) {
      await db.smsSegmentReconcile.upsert({
        where: { messageId: input.messageId },
        create: {
          messageId: input.messageId,
          ownerId: input.ownerId,
          actionId: input.actionId,
          expectedSegments: input.expectedSegments,
          providerSegments: null,
          delta: null,
          status: "pending",
          lastError: "provider_segments_missing",
        },
        update: {
          providerSegments: null,
          delta: null,
          status: "pending",
          lastError: "provider_segments_missing",
        },
      });
      return { ok: false, status: "pending" };
    }

    // expectedSegments is immutable after first create.
    const expected = existing?.expectedSegments ?? input.expectedSegments;
    const provider = input.providerSegments;
    const delta = provider - expected;

    const row = await db.smsSegmentReconcile.upsert({
      where: { messageId: input.messageId },
      create: {
        messageId: input.messageId,
        ownerId: input.ownerId,
        actionId: input.actionId,
        expectedSegments: expected,
        providerSegments: provider,
        delta,
        status: "pending",
      },
      update: {
        providerSegments: provider,
        delta,
        status: existing?.status === "failed" ? "pending" : "pending",
        lastError: null,
      },
    });

    try {
      if (delta > 0) {
        await consumeSmsCredits({
          ownerId: input.ownerId,
          isPro: input.isPro,
          actionId: `${input.actionId}:seg-delta`,
          segments: delta,
          mode: input.mode,
          db,
        });
      } else if (delta < 0) {
        const excess = -delta;
        const meta = excessReleaseMeta(input.mode);
        await db.smsCreditLedger.createMany({
          data: [
            {
              ownerId: input.ownerId,
              actionId: `${input.actionId}:seg-excess`,
              source: meta.source,
              reason: meta.reason,
              delta: excess,
              periodKey: smsCreditPeriodKey(),
              segments: excess,
            },
          ],
          skipDuplicates: true,
        });
      }

      await db.smsSegmentReconcile.update({
        where: { id: row.id },
        data: { status: "applied", lastError: null },
      });

      await db.smsMessage.update({
        where: { id: input.messageId },
        data: { segmentCount: provider },
      });

      return { ok: true, status: "applied" };
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      await db.smsSegmentReconcile.update({
        where: { id: row.id },
        data: { status: "failed", lastError: message.slice(0, 500) },
      });
      return { ok: false, status: "failed" };
    }
  };

  if (input.db) return run(input.db);
  return prisma.$transaction(async (tx) => run(tx));
}

/**
 * Retry pending/failed segment reconciles when provider segments are now known (VEN-15).
 * expectedSegments and actionId remain immutable from the original row (VEN-16).
 * Does not invent provider segments — only retries rows that already have providerSegments
 * or when a caller supplies a fresh providerSegments map keyed by messageId.
 */
export async function recoverPendingSegmentReconciles(input: {
  limit?: number;
  /** Optional fresh provider segment counts keyed by messageId. */
  providerSegmentsByMessageId?: Record<string, number>;
  isPro?: boolean;
  mode?: SmsCreditMode;
}): Promise<{ attempted: number; applied: number; stillPending: number; failed: number }> {
  const limit = Math.min(Math.max(input.limit ?? 50, 1), 200);
  const rows = await prisma.smsSegmentReconcile.findMany({
    where: { status: { in: ["pending", "failed"] } },
    orderBy: { updatedAt: "asc" },
    take: limit,
    select: {
      messageId: true,
      ownerId: true,
      actionId: true,
      expectedSegments: true,
      providerSegments: true,
      status: true,
    },
  });

  let applied = 0;
  let stillPending = 0;
  let failed = 0;

  for (const row of rows) {
    const fresh = input.providerSegmentsByMessageId?.[row.messageId];
    const provider =
      fresh != null && Number.isFinite(fresh) && fresh > 0
        ? fresh
        : row.providerSegments;

    const result = await reconcileProviderSegments({
      messageId: row.messageId,
      ownerId: row.ownerId,
      // Immutable actionId from original request (VEN-16).
      actionId: row.actionId,
      // Immutable expectedSegments from original request (VEN-16).
      expectedSegments: row.expectedSegments,
      providerSegments: provider,
      isPro: input.isPro ?? false,
      mode: input.mode ?? "dry_run",
    });

    if (result.status === "applied") applied += 1;
    else if (result.status === "pending") stillPending += 1;
    else failed += 1;
  }

  return {
    attempted: rows.length,
    applied,
    stillPending,
    failed,
  };
}
