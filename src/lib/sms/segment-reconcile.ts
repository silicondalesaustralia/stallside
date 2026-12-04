import { prisma } from "@/lib/prisma";
import { consumeSmsCredits, type LedgerDb, type SmsCreditMode } from "./ledger";

/**
 * Persist provider segment delta. Never silently discard failures —
 * leave a durable pending/failed SmsSegmentReconcile row for recovery.
 */
export async function reconcileProviderSegments(input: {
  messageId: string;
  ownerId: string;
  actionId: string;
  expectedSegments: number;
  providerSegments: number;
  isPro: boolean;
  mode: SmsCreditMode;
  db?: LedgerDb;
}): Promise<{ ok: boolean; status: string }> {
  const delta = input.providerSegments - input.expectedSegments;
  const db = input.db ?? prisma;

  const row = await db.smsSegmentReconcile.upsert({
    where: { messageId: input.messageId },
    create: {
      messageId: input.messageId,
      ownerId: input.ownerId,
      actionId: input.actionId,
      expectedSegments: input.expectedSegments,
      providerSegments: input.providerSegments,
      delta,
      status: delta === 0 ? "applied" : "pending",
    },
    update: {
      providerSegments: input.providerSegments,
      delta,
      status: delta === 0 ? "applied" : "pending",
      lastError: null,
    },
  });

  if (delta <= 0) {
    await db.smsSegmentReconcile.update({
      where: { id: row.id },
      data: { status: "applied", lastError: null },
    });
    return { ok: true, status: "applied" };
  }

  try {
    await consumeSmsCredits({
      ownerId: input.ownerId,
      isPro: input.isPro,
      actionId: `${input.actionId}:seg-delta`,
      segments: delta,
      mode: input.mode,
      db: input.db,
    });
    await db.smsSegmentReconcile.update({
      where: { id: row.id },
      data: { status: "applied", lastError: null },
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
}
