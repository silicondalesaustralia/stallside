import { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import { isSmsCreditEnforcementEnabled } from "./flags";
import { monthlySmsAllowance, smsCreditPeriodKey } from "./packs";

export const ALLOWANCE_REASON = "allowance";
export const PURCHASED_REASON = "credits";

export type SmsCreditSummary = {
  allowance: number;
  allowanceUsed: number;
  allowanceLeft: number;
  purchased: number;
  available: number;
};

export class SmsCreditsExhaustedError extends Error {
  constructor(
    readonly needed: number,
    readonly available: number,
  ) {
    super(`Need ${needed} SMS credits but only ${available} available.`);
    this.name = "SmsCreditsExhaustedError";
  }
}

export type LedgerDb = Prisma.TransactionClient;

export async function summaryWithDb(
  db: LedgerDb,
  ownerId: string,
  isPro: boolean,
): Promise<SmsCreditSummary> {
  const [allowanceRows, creditRows] = await Promise.all([
    db.smsCreditLedger.aggregate({
      where: { ownerId, reason: ALLOWANCE_REASON, periodKey: smsCreditPeriodKey() },
      _sum: { delta: true },
    }),
    db.smsCreditLedger.aggregate({
      where: { ownerId, reason: { not: ALLOWANCE_REASON } },
      _sum: { delta: true },
    }),
  ]);
  const allowance = monthlySmsAllowance(isPro);
  const allowanceUsed = Math.max(0, -(allowanceRows._sum.delta ?? 0));
  const allowanceLeft = Math.max(0, allowance - allowanceUsed);
  const purchased = Math.max(0, creditRows._sum.delta ?? 0);
  return {
    allowance,
    allowanceUsed,
    allowanceLeft,
    purchased,
    available: allowanceLeft + purchased,
  };
}

export function loadSmsCreditSummary(ownerId: string, isPro: boolean) {
  return summaryWithDb(prisma, ownerId, isPro);
}

/**
 * Reserve/deduct segments for a send. Idempotent on actionId.
 * When enforcement is off, still writes ledger rows for history unless skipLedger.
 */
export async function consumeSmsCredits(input: {
  ownerId: string;
  isPro: boolean;
  actionId: string;
  segments: number;
  skipIfDisabled?: boolean;
}): Promise<void> {
  const { ownerId, actionId, segments } = input;
  if (!Number.isInteger(segments) || segments <= 0) return;
  if (input.skipIfDisabled && !isSmsCreditEnforcementEnabled()) return;

  await prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM "Owner" WHERE id = ${ownerId} FOR UPDATE`;
    const already = await tx.smsCreditLedger.findFirst({
      where: { ownerId, source: "consume", actionId },
      select: { id: true },
    });
    if (already) return;

    const summary = await summaryWithDb(tx, ownerId, input.isPro);
    if (isSmsCreditEnforcementEnabled() && summary.available < segments) {
      throw new SmsCreditsExhaustedError(segments, summary.available);
    }

    const fromAllowance = Math.min(summary.allowanceLeft, segments);
    const fromPurchased = Math.max(0, segments - fromAllowance);
    const rows: Prisma.SmsCreditLedgerCreateManyInput[] = [];
    if (fromAllowance > 0) {
      rows.push({
        ownerId,
        actionId,
        source: "consume",
        reason: ALLOWANCE_REASON,
        delta: -fromAllowance,
        periodKey: smsCreditPeriodKey(),
        segments: fromAllowance,
      });
    }
    if (fromPurchased > 0) {
      rows.push({
        ownerId,
        actionId,
        source: "consume",
        reason: PURCHASED_REASON,
        delta: -fromPurchased,
        segments: fromPurchased,
      });
    }
    if (rows.length) await tx.smsCreditLedger.createMany({ data: rows });
  });
}

/** Refund segments after a failed send. Idempotent on actionId. */
export async function refundSmsCredits(input: {
  ownerId: string;
  actionId: string;
  segments: number;
}): Promise<void> {
  const { ownerId, actionId, segments } = input;
  if (!Number.isInteger(segments) || segments <= 0) return;
  await prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM "Owner" WHERE id = ${ownerId} FOR UPDATE`;
    const already = await tx.smsCreditLedger.findFirst({
      where: { ownerId, source: "refund", actionId },
      select: { id: true },
    });
    if (already) return;
    const consumed = await tx.smsCreditLedger.findMany({
      where: { ownerId, source: "consume", actionId },
    });
    if (!consumed.length) return;
    await tx.smsCreditLedger.createMany({
      data: consumed.map((row) => ({
        ownerId,
        actionId,
        source: "refund",
        reason: row.reason,
        delta: -row.delta,
        periodKey: row.periodKey,
        segments: row.segments ?? undefined,
      })),
    });
  });
}

/** Admin adjustment (positive or negative). */
export async function adminAdjustSmsCredits(input: {
  ownerId: string;
  actionId: string;
  delta: number;
  reason?: string;
}): Promise<void> {
  await prisma.smsCreditLedger.createMany({
    data: [
      {
        ownerId: input.ownerId,
        source: "admin",
        reason: input.reason ?? "admin_adjust",
        delta: input.delta,
        actionId: input.actionId,
      },
    ],
    skipDuplicates: true,
  });
}
