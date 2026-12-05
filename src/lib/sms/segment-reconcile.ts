import { prisma } from "@/lib/prisma";
import {
  consumeSmsCredits,
  DRY_RUN_REASON,
  TEST_REASON,
  type LedgerDb,
  type SmsCreditMode,
} from "./ledger";
import { smsCreditPeriodKey } from "./packs";
import { isPracticeSmsAttribution } from "./conversations";

function excessReleaseMeta(mode: SmsCreditMode): { source: string; reason: string } {
  if (mode === "test") return { source: "test_refund", reason: TEST_REASON };
  if (mode === "dry_run") return { source: "dry_run_refund", reason: DRY_RUN_REASON };
  return { source: "refund", reason: "allowance" };
}

/**
 * Derive credit accounting mode from the original SMS message so genuine and
 * practice/dry-run ledgers never cross-contaminate on reconcile.
 */
export function creditModeFromSmsMessage(message: {
  provider: string;
  status: string;
  attribution: string | null;
}): SmsCreditMode {
  if (
    message.provider === "DRY_RUN" ||
    message.status === "DRY_RUN" ||
    isPracticeSmsAttribution(message.attribution)
  ) {
    return "dry_run";
  }
  if (
    message.attribution === "test_send" ||
    message.attribution?.startsWith("test_")
  ) {
    return "test";
  }
  return "live";
}

/**
 * Reconcile reserved (immutable expectedSegments) vs provider num_segments.
 * - actual > reserved → charge delta exactly once (idempotent actionId)
 * - actual < reserved → credit excess exactly once (idempotent)
 * - providerSegments missing → leave pending (never mark applied)
 * - unresolved/failed stay pending|failed
 * Idempotent retries after applied are no-ops.
 * Accounting mode is always derived from the original SmsMessage (never caller override
 * that could mix practice vs genuine credits).
 */
export async function reconcileProviderSegments(input: {
  messageId: string;
  ownerId: string;
  actionId: string;
  expectedSegments: number;
  providerSegments: number | null | undefined;
  isPro: boolean;
  /** Ignored for ledger writes — mode is derived from the SMS record. Kept for call-site compat. */
  mode?: SmsCreditMode;
  db?: LedgerDb;
}): Promise<{ ok: boolean; status: string; mode?: SmsCreditMode }> {
  const run = async (db: LedgerDb) => {
    const message = await db.smsMessage.findUnique({
      where: { id: input.messageId },
      select: {
        id: true,
        ownerId: true,
        provider: true,
        status: true,
        attribution: true,
        idempotencyKey: true,
        segmentCount: true,
      },
    });
    if (!message) return { ok: false, status: "message_not_found" };
    if (message.ownerId && message.ownerId !== input.ownerId) {
      return { ok: false, status: "owner_mismatch" };
    }

    const mode = creditModeFromSmsMessage(message);

    const existing = await db.smsSegmentReconcile.findUnique({
      where: { messageId: input.messageId },
    });

    if (existing?.status === "applied") {
      return { ok: true, status: "applied", mode };
    }

    // Immutable actionId / expectedSegments from first durable row (VEN-16).
    const actionId = existing?.actionId ?? input.actionId;
    const expected = existing?.expectedSegments ?? input.expectedSegments;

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
          actionId,
          expectedSegments: expected,
          providerSegments: null,
          delta: null,
          status: "pending",
          lastError: "provider_segments_missing",
        },
        update: {
          // Never rewrite actionId / expectedSegments.
          providerSegments: null,
          delta: null,
          status: "pending",
          lastError: "provider_segments_missing",
        },
      });
      return { ok: false, status: "pending", mode };
    }

    const provider = input.providerSegments;
    const delta = provider - expected;

    const row = await db.smsSegmentReconcile.upsert({
      where: { messageId: input.messageId },
      create: {
        messageId: input.messageId,
        ownerId: input.ownerId,
        actionId,
        expectedSegments: expected,
        providerSegments: provider,
        delta,
        status: "pending",
      },
      update: {
        providerSegments: provider,
        delta,
        status: "pending",
        lastError: null,
      },
    });

    try {
      if (delta > 0) {
        await consumeSmsCredits({
          ownerId: input.ownerId,
          isPro: input.isPro,
          actionId: `${actionId}:seg-delta`,
          segments: delta,
          mode,
          db,
        });
      } else if (delta < 0) {
        const excess = -delta;
        const meta = excessReleaseMeta(mode);
        await db.smsCreditLedger.createMany({
          data: [
            {
              ownerId: input.ownerId,
              actionId: `${actionId}:seg-excess`,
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

      return { ok: true, status: "applied", mode };
    } catch (err) {
      const messageText = err instanceof Error ? err.message : String(err);
      await db.smsSegmentReconcile.update({
        where: { id: row.id },
        data: { status: "failed", lastError: messageText.slice(0, 500) },
      });
      return { ok: false, status: "failed", mode };
    }
  };

  if (input.db) return run(input.db);
  return prisma.$transaction(async (tx) => run(tx));
}

/**
 * How missing provider segment counts are retrieved in controlled live integration:
 * 1. Prefer Twilio status callback `NumSegments` / send response `num_segments` at send time.
 * 2. If still pending, recovery cron may accept a caller-supplied map (ops / status replay).
 * 3. After live GO: GET Twilio Message resource by `providerMessageSid` (`num_segments`) —
 *    never invent counts; leave pending until a provider value exists.
 *
 * expectedSegments and actionId remain immutable from the original request (VEN-16).
 * Credit mode is always re-derived from the SmsMessage record.
 */
export async function recoverPendingSegmentReconciles(input: {
  limit?: number;
  /** Optional fresh provider segment counts keyed by messageId. */
  providerSegmentsByMessageId?: Record<string, number>;
  isProByOwnerId?: Record<string, boolean>;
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
      actionId: row.actionId,
      expectedSegments: row.expectedSegments,
      providerSegments: provider,
      isPro: input.isProByOwnerId?.[row.ownerId] ?? false,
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
