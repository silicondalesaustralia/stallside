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
