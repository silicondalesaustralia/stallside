import { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import { smsLowCreditWarnThreshold } from "./commercial-config";
import { isSmsCreditEnforcementEnabled } from "./flags";
import {
  formatSmsAllowanceResetDate,
  monthlySmsAllowance,
  nextSmsAllowanceResetAt,
  smsCreditPeriodKey,
  type SmsCreditPack,
} from "./packs";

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
  /** Soft warn when available is at/below threshold (commercial live pool). */
  lowCredit: boolean;
  nextAllowanceResetAt: Date;
  nextAllowanceResetLabel: string;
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
  const resetAt = nextSmsAllowanceResetAt();
  const resetLabel = formatSmsAllowanceResetDate();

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
      lowCredit: allowanceLeft <= smsLowCreditWarnThreshold(),
      nextAllowanceResetAt: resetAt,
      nextAllowanceResetLabel: resetLabel,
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
  const available = allowanceLeft + purchased;
  return {
    allowance,
    allowanceUsed,
    allowanceLeft,
    purchased,
    available,
    lowCredit: available <= smsLowCreditWarnThreshold(),
    nextAllowanceResetAt: resetAt,
    nextAllowanceResetLabel: resetLabel,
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

function reserveSourceForMode(mode: SmsCreditMode): string {
  if (mode === "dry_run") return "dry_run_reserve";
  if (mode === "test") return "test_reserve";
  return "reserve";
}

function releaseSourceForMode(mode: SmsCreditMode): string {
  if (mode === "dry_run") return "dry_run_release";
  if (mode === "test") return "test_release";
  return "release";
}

/**
 * Reserve/deduct segments for a send. Idempotent on actionId.
 * Dry-run / test modes never touch genuine live allowance/purchased entitlements.
 * Live: included (allowance) credits consumed before purchased credits.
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

/**
 * Soft reserve for campaigns/automations before dispatch.
 * Same pool rules as consume; source=reserve so reconcile can release or convert.
 * Idempotent on actionId. Enforcement respects SMS_CREDIT_ENFORCEMENT for live.
 */
export async function reserveSmsCredits(input: ConsumeInput): Promise<void> {
  const { ownerId, actionId, segments } = input;
  const mode = input.mode ?? "live";
  if (!Number.isInteger(segments) || segments <= 0) return;
  if (input.skipIfDisabled && !isSmsCreditEnforcementEnabled()) return;

  const run = async (tx: LedgerDb) => {
    await tx.$queryRaw`SELECT id FROM "Owner" WHERE id = ${ownerId} FOR UPDATE`;
    const reserveSource = reserveSourceForMode(mode);
    const already = await tx.smsCreditLedger.findFirst({
      where: { ownerId, source: reserveSource, actionId },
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
            source: reserveSource,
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
        source: "reserve",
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
        source: "reserve",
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

/**
 * Release a prior reserve (cancel / under-send). Idempotent on actionId.
 * Restores the exact reserved rows; never creates a negative spendable balance.
 */
export async function releaseSmsCreditReservation(input: {
  ownerId: string;
  actionId: string;
  mode?: SmsCreditMode;
  db?: LedgerDb;
}): Promise<void> {
  const { ownerId, actionId } = input;
  const mode = input.mode ?? "live";

  const run = async (tx: LedgerDb) => {
    await tx.$queryRaw`SELECT id FROM "Owner" WHERE id = ${ownerId} FOR UPDATE`;
    const releaseSource = releaseSourceForMode(mode);
    const reserveSource = reserveSourceForMode(mode);
    const already = await tx.smsCreditLedger.findFirst({
      where: { ownerId, source: releaseSource, actionId },
      select: { id: true },
    });
    if (already) return;
    const reserved = await tx.smsCreditLedger.findMany({
      where: { ownerId, source: reserveSource, actionId },
    });
    if (!reserved.length) return;
    await tx.smsCreditLedger.createMany({
      data: reserved.map((row) => ({
        ownerId,
        actionId,
        source: releaseSource,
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

/**
 * Reconcile a prior reserve into a final consume for `segments`.
 * Releases the reserve first (idempotent), then consumes the actual amount.
 * If no reserve exists, consumes directly.
 */
export async function reconcileSmsCreditReservation(input: {
  ownerId: string;
  isPro: boolean;
  actionId: string;
  segments: number;
  mode?: SmsCreditMode;
  db?: LedgerDb;
}): Promise<void> {
  const mode = input.mode ?? "live";
  const run = async (tx: LedgerDb) => {
    await releaseSmsCreditReservation({
      ownerId: input.ownerId,
      actionId: input.actionId,
      mode,
      db: tx,
    });
    await consumeSmsCredits({
      ownerId: input.ownerId,
      isPro: input.isPro,
      actionId: input.actionId,
      segments: input.segments,
      mode,
      db: tx,
    });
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

/** Grant a paid pack. Idempotent on Stripe PaymentIntent id. Live/commercial ledger only. */
export async function grantSmsCreditPack(input: {
  ownerId: string;
  pack: SmsCreditPack;
  paymentIntentId: string;
  amountCents: number;
  currency: string;
  db?: LedgerDb;
}): Promise<void> {
  const data: Prisma.SmsCreditLedgerCreateManyInput = {
    ownerId: input.ownerId,
    source: "purchased",
    reason: "purchase",
    delta: input.pack.credits,
    actionId: input.paymentIntentId,
    packId: input.pack.id,
    amountCents: input.amountCents,
    currency: input.currency,
  };
  if (input.db) {
    await input.db.smsCreditLedger.createMany({ data: [data], skipDuplicates: true });
    return;
  }
  await prisma.smsCreditLedger.createMany({ data: [data], skipDuplicates: true });
}

/**
 * Reverse a prior pack grant after Stripe refund / chargeback.
 * Idempotent on actionId suffix. Clamps so purchased balance never goes negative.
 */
export async function reverseSmsCreditPurchase(input: {
  ownerId: string;
  paymentIntentId: string;
  packCredits: number;
  source: "purchase_refund" | "chargeback";
  note?: string;
}): Promise<void> {
  await prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM "Owner" WHERE id = ${input.ownerId} FOR UPDATE`;
    const actionId = `${input.paymentIntentId}:${input.source}`;
    const already = await tx.smsCreditLedger.findFirst({
      where: { ownerId: input.ownerId, source: input.source, actionId },
      select: { id: true },
    });
    if (already) return;

    const summary = await summaryWithDb(tx, input.ownerId, false, "live");
    const clawback = Math.min(input.packCredits, summary.purchased);
    if (clawback <= 0) return;

    await tx.smsCreditLedger.create({
      data: {
        ownerId: input.ownerId,
        source: input.source,
        reason: PURCHASED_REASON,
        delta: -clawback,
        actionId,
        note: input.note ?? undefined,
      },
    });
  });
}

/** Admin adjustment (positive or negative). Live credits only. Audit note optional. */
export async function adminAdjustSmsCredits(input: {
  ownerId: string;
  actionId: string;
  delta: number;
  reason?: string;
  note?: string;
}): Promise<void> {
  if (!Number.isInteger(input.delta) || input.delta === 0) return;
  await prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM "Owner" WHERE id = ${input.ownerId} FOR UPDATE`;
    if (input.delta < 0) {
      const summary = await summaryWithDb(tx, input.ownerId, false, "live");
      // Admin debit draws purchased first, then cannot drive available below zero.
      if (summary.available + input.delta < 0) {
        throw new SmsCreditsExhaustedError(-input.delta, summary.available);
      }
    }
    await tx.smsCreditLedger.createMany({
      data: [
        {
          ownerId: input.ownerId,
          source: "admin",
          reason: input.reason ?? "admin_adjust",
          delta: input.delta,
          actionId: input.actionId,
          note: input.note ?? undefined,
        },
      ],
      skipDuplicates: true,
    });
  });
}

export type SmsCreditHistoryRow = {
  id: string;
  source: string;
  reason: string;
  delta: number;
  segments: number | null;
  packId: string | null;
  amountCents: number | null;
  currency: string | null;
  note: string | null;
  actionId: string;
  createdAt: Date;
};

/** Owner-visible usage / purchase / admin history (live ledger; excludes practice/test). */
export async function listSmsCreditHistory(
  ownerId: string,
  opts: { limit?: number } = {},
): Promise<SmsCreditHistoryRow[]> {
  const limit = Math.min(Math.max(opts.limit ?? 50, 1), 200);
  const rows = await prisma.smsCreditLedger.findMany({
    where: {
      ownerId,
      reason: { notIn: [DRY_RUN_REASON, TEST_REASON] },
      source: {
        notIn: [
          DRY_RUN_SOURCE,
          TEST_SOURCE,
          "dry_run_refund",
          "test_refund",
          "dry_run_reserve",
          "test_reserve",
          "dry_run_release",
          "test_release",
        ],
      },
    },
    orderBy: { createdAt: "desc" },
    take: limit,
    select: {
      id: true,
      source: true,
      reason: true,
      delta: true,
      segments: true,
      packId: true,
      amountCents: true,
      currency: true,
      note: true,
      actionId: true,
      createdAt: true,
    },
  });
  return rows;
}

/** Admin audit trail (admin source rows only). */
export async function listSmsAdminCreditAdjustments(
  ownerId: string,
  opts: { limit?: number } = {},
): Promise<SmsCreditHistoryRow[]> {
  const limit = Math.min(Math.max(opts.limit ?? 50, 1), 200);
  return prisma.smsCreditLedger.findMany({
    where: { ownerId, source: "admin" },
    orderBy: { createdAt: "desc" },
    take: limit,
    select: {
      id: true,
      source: true,
      reason: true,
      delta: true,
      segments: true,
      packId: true,
      amountCents: true,
      currency: true,
      note: true,
      actionId: true,
      createdAt: true,
    },
  });
}

/** Soft insufficient-credit check for campaign/automation UI (never throws). */
export function smsInsufficientCredits(
  summary: SmsCreditSummary,
  needed: number,
  opts: { enforce?: boolean } = {},
): { ok: boolean; warn: boolean; needed: number; available: number; message: string | null } {
  const enforce = opts.enforce ?? isSmsCreditEnforcementEnabled();
  const available = summary.available;
  if (needed <= available) {
    return {
      ok: true,
      warn: summary.lowCredit || available - needed <= smsLowCreditWarnThreshold(),
      needed,
      available,
      message: summary.lowCredit
        ? `Low SMS credits (${available} left). Buy a pack before commercial send.`
        : null,
    };
  }
  if (enforce) {
    return {
      ok: false,
      warn: true,
      needed,
      available,
      message: `Need ${needed} SMS credits but only ${available} available.`,
    };
  }
  return {
    ok: true,
    warn: true,
    needed,
    available,
    message: `This would use ${needed} credits; only ${available} shown (enforcement off — practice/commercial send still gated separately).`,
  };
}
