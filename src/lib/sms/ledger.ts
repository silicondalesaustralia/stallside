import { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import { isSmsCreditEnforcementEnabled } from "./flags";
import { monthlySmsAllowance, smsCreditPeriodKey } from "./packs";

export const ALLOWANCE_REASON = "allowance";
export const PURCHASED_REASON = "credits";
/** Simulated dry-run balance — never counted toward live customer credits. */
export const DRY_RUN_REASON = "dry_run_sim";
export const DRY_RUN_SOURCE = "dry_run";
/** Phase 2 controlled-test ledger — never counted toward genuine customer entitlements. */
export const TEST_REASON = "test_sim";
export const TEST_SOURCE = "test";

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

export type LedgerDb = Prisma.TransactionClient | typeof prisma;

export type SmsCreditMode = "live" | "dry_run" | "test";

export async function summaryWithDb(
  db: LedgerDb,
  ownerId: string,
  isPro: boolean,
  mode: SmsCreditMode = "live",
): Promise<SmsCreditSummary> {
  if (mode === "dry_run" || mode === "test") {
    const reason = mode === "test" ? TEST_REASON : DRY_RUN_REASON;
    const rows = await db.smsCreditLedger.aggregate({
      where: { ownerId, reason, periodKey: smsCreditPeriodKey() },
      _sum: { delta: true },
    });
    const allowance = monthlySmsAllowance(isPro);
    const used = Math.max(0, -(rows._sum.delta ?? 0));
    const allowanceLeft = Math.max(0, allowance - used);
    return {
      allowance,
      allowanceUsed: used,
      allowanceLeft,
      purchased: 0,
      available: allowanceLeft,
    };
  }

  const [allowanceRows, creditRows] = await Promise.all([
    db.smsCreditLedger.aggregate({
      where: { ownerId, reason: ALLOWANCE_REASON, periodKey: smsCreditPeriodKey() },
      _sum: { delta: true },
    }),
    db.smsCreditLedger.aggregate({
      where: {
        ownerId,
        reason: { notIn: [ALLOWANCE_REASON, DRY_RUN_REASON, TEST_REASON] },
      },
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

export function loadSmsCreditSummary(
  ownerId: string,
  isPro: boolean,
  mode: SmsCreditMode = "live",
) {
  return summaryWithDb(prisma, ownerId, isPro, mode);
}

type ConsumeInput = {
  ownerId: string;
  isPro: boolean;
  actionId: string;
  segments: number;
  mode?: SmsCreditMode;
  /** Optional existing transaction — consume is atomic with caller when provided. */
  db?: LedgerDb;
  skipIfDisabled?: boolean;
};

function consumeSourceForMode(mode: SmsCreditMode): string {
  if (mode === "dry_run") return DRY_RUN_SOURCE;
  if (mode === "test") return TEST_SOURCE;
  return "consume";
}

function refundSourceForMode(mode: SmsCreditMode): string {
  if (mode === "dry_run") return "dry_run_refund";
  if (mode === "test") return "test_refund";
  return "refund";
}

/**
 * Reserve/deduct segments for a send. Idempotent on actionId.
 * Dry-run / test modes never touch genuine live allowance/purchased entitlements.
 */
export async function consumeSmsCredits(input: ConsumeInput): Promise<void> {
  const { ownerId, actionId, segments } = input;
  const mode = input.mode ?? "live";
  if (!Number.isInteger(segments) || segments <= 0) return;
  if (input.skipIfDisabled && !isSmsCreditEnforcementEnabled()) return;

  const run = async (tx: LedgerDb) => {
    await tx.$queryRaw`SELECT id FROM "Owner" WHERE id = ${ownerId} FOR UPDATE`;
    const already = await tx.smsCreditLedger.findFirst({
      where: {
        ownerId,
        source: consumeSourceForMode(mode),
        actionId,
      },
      select: { id: true },
    });
    if (already) return;

    const summary = await summaryWithDb(tx, ownerId, input.isPro, mode);
    if (mode === "live" && isSmsCreditEnforcementEnabled() && summary.available < segments) {
      throw new SmsCreditsExhaustedError(segments, summary.available);
    }

    if (mode === "dry_run" || mode === "test") {
      await tx.smsCreditLedger.createMany({
        data: [
          {
            ownerId,
            actionId,
            source: consumeSourceForMode(mode),
            reason: mode === "test" ? TEST_REASON : DRY_RUN_REASON,
            delta: -segments,
            periodKey: smsCreditPeriodKey(),
            segments,
          },
        ],
      });
      return;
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
  };

  if (input.db) {
    await run(input.db);
    return;
  }
  await prisma.$transaction(async (tx) => run(tx));
}

/** Refund segments after a failed send. Idempotent on actionId. Never refunds a sibling success. */
export async function refundSmsCredits(input: {
  ownerId: string;
  actionId: string;
  segments: number;
  mode?: SmsCreditMode;
  db?: LedgerDb;
}): Promise<void> {
  const { ownerId, actionId, segments } = input;
  const mode = input.mode ?? "live";
  if (!Number.isInteger(segments) || segments <= 0) return;

  const run = async (tx: LedgerDb) => {
    await tx.$queryRaw`SELECT id FROM "Owner" WHERE id = ${ownerId} FOR UPDATE`;
    const refundSource = refundSourceForMode(mode);
    const consumeSource = consumeSourceForMode(mode);
    const already = await tx.smsCreditLedger.findFirst({
      where: { ownerId, source: refundSource, actionId },
      select: { id: true },
    });
    if (already) return;
    const consumed = await tx.smsCreditLedger.findMany({
      where: { ownerId, source: consumeSource, actionId },
    });
    if (!consumed.length) return;
    await tx.smsCreditLedger.createMany({
      data: consumed.map((row) => ({
        ownerId,
        actionId,
        source: refundSource,
        reason: row.reason,
        delta: -row.delta,
        periodKey: row.periodKey,
        segments: row.segments ?? undefined,
      })),
    });
  };

  if (input.db) {
    await run(input.db);
    return;
  }
  await prisma.$transaction(async (tx) => run(tx));
}

/** Admin adjustment (positive or negative). Live credits only. */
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
