import type { SmsPurpose } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import { composeFinalSmsBody } from "./body";
import { assertCanSendSms } from "./consent";
import { getOwnerCustomer } from "./consent-db";
import { isSmsSendingEnabled } from "./flags";
import { consumeSmsCredits } from "./ledger";
import { smsSegmentCount } from "./segments";

export type DryRunSendInput = {
  ownerId: string;
  customerId: string;
  /** Draft body from the editor — FINAL body is composed before save. */
  body: string;
  purpose: SmsPurpose;
  /** Business name used for marketing identity prefix. */
  businessName: string;
  /**
   * Stable client/request id (no timestamps). Unique per owner via @@unique([ownerId, idempotencyKey]).
   */
  idempotencyKey: string;
  isPro?: boolean;
  campaignId?: string;
};

export type DryRunSendResult =
  | {
      ok: true;
      messageId: string;
      status: "DRY_RUN";
      segmentCount: number;
      provider: "DRY_RUN";
      /** FINAL stored body (identity + STOP for marketing). */
      finalBody: string;
      replayed?: boolean;
    }
  | { ok: false; reason: string };

function payloadMatches(
  existing: {
    customerId: string | null;
    body: string;
    purpose: SmsPurpose;
    segmentCount: number;
  },
  expected: { customerId: string; body: string; purpose: SmsPurpose; segmentCount: number },
): boolean {
  return (
    existing.customerId === expected.customerId &&
    existing.body === expected.body &&
    existing.purpose === expected.purpose &&
    existing.segmentCount === expected.segmentCount
  );
}

/**
 * Phase 1 sender: always dry-run (no Twilio HTTP).
 * Message create + simulated credit ledger are atomic under an owner row lock.
 * Concurrent duplicates with the same idempotency key replay the existing row
 * and never refund a successful charge.
 */
export async function sendOwnerSmsDryRun(input: DryRunSendInput): Promise<DryRunSendResult> {
  const customer = await getOwnerCustomer(input.ownerId, input.customerId);
  if (!customer) return { ok: false, reason: "customer_not_found" };
  if (customer.ownerId !== input.ownerId) return { ok: false, reason: "tenant_mismatch" };

  const gate = assertCanSendSms(customer, input.purpose);
  if (!gate.ok) return { ok: false, reason: gate.reason };

  const finalBody = composeFinalSmsBody({
    purpose: input.purpose,
    body: input.body,
    businessName: input.businessName,
  });
  const segmentCount = Math.max(1, smsSegmentCount(finalBody));
  const actionId = `sms:${input.idempotencyKey}`;
  const expected = {
    customerId: customer.id,
    body: finalBody,
    purpose: input.purpose,
    segmentCount,
  };

  // Live path not implemented — kill-switch or not, never call Twilio here.
  void isSmsSendingEnabled();

  try {
    return await prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM "Owner" WHERE id = ${input.ownerId} FOR UPDATE`;

      const existing = await tx.smsMessage.findFirst({
        where: { ownerId: input.ownerId, idempotencyKey: input.idempotencyKey },
        select: {
          id: true,
          status: true,
          segmentCount: true,
          customerId: true,
          body: true,
          purpose: true,
        },
      });
      if (existing) {
        if (!payloadMatches(existing, expected)) {
          return { ok: false as const, reason: "idempotency_conflict" };
        }
        return {
          ok: true as const,
          messageId: existing.id,
          status: "DRY_RUN" as const,
          segmentCount: existing.segmentCount,
          provider: "DRY_RUN" as const,
          finalBody: existing.body,
          replayed: true,
        };
      }

      const thread = await tx.smsThread.upsert({
        where: {
          ownerId_peerE164: { ownerId: input.ownerId, peerE164: gate.toE164 },
        },
        create: {
          ownerId: input.ownerId,
          customerId: customer.id,
          peerE164: gate.toE164,
        },
        update: {
          lastMessageAt: new Date(),
          customerId: customer.id,
        },
      });

      // Simulated dry-run credits only — never touches live allowance/purchased.
      await consumeSmsCredits({
        ownerId: input.ownerId,
        isPro: input.isPro ?? false,
        actionId,
        segments: segmentCount,
        mode: "dry_run",
        db: tx,
      });

      const message = await tx.smsMessage.create({
        data: {
          ownerId: input.ownerId,
          customerId: customer.id,
          threadId: thread.id,
          direction: "OUTBOUND",
          toE164: gate.toE164,
          fromE164: process.env.TWILIO_SMS_FROM || null,
          body: finalBody,
          purpose: input.purpose,
          provider: "DRY_RUN",
          status: "DRY_RUN",
          idempotencyKey: input.idempotencyKey,
          campaignId: input.campaignId,
          segmentCount,
          attribution: "owner_outbound",
        },
      });

      return {
        ok: true as const,
        messageId: message.id,
        status: "DRY_RUN" as const,
        segmentCount,
        provider: "DRY_RUN" as const,
        finalBody,
      };
    });
  } catch (err) {
    // Unique race: another concurrent request committed the same idempotency key.
    // Do NOT refund — the winner's charge must stand. Replay the existing row.
    const existing = await prisma.smsMessage.findFirst({
      where: { ownerId: input.ownerId, idempotencyKey: input.idempotencyKey },
      select: {
        id: true,
        segmentCount: true,
        customerId: true,
        body: true,
        purpose: true,
      },
    });
    if (existing) {
      if (!payloadMatches(existing, expected)) {
        return { ok: false, reason: "idempotency_conflict" };
      }
      return {
        ok: true,
        messageId: existing.id,
        status: "DRY_RUN",
        segmentCount: existing.segmentCount,
        provider: "DRY_RUN",
        finalBody: existing.body,
        replayed: true,
      };
    }
    throw err;
  }
}

export type ListOwnerSmsMessagesOpts = {
  take?: number;
  skip?: number;
  purpose?: SmsPurpose;
  /** practice | controlled test | genuine live | all */
  mode?: "practice" | "test" | "live" | "all";
  q?: string;
};

/** List recent SMS for an owner only (with customer name for History). */
export async function listOwnerSmsMessages(
  ownerId: string,
  takeOrOpts: number | ListOwnerSmsMessagesOpts = 50,
) {
  const opts: ListOwnerSmsMessagesOpts =
    typeof takeOrOpts === "number" ? { take: takeOrOpts } : takeOrOpts;
  const take = Math.min(Math.max(opts.take ?? 50, 1), 200);
  const skip = Math.max(opts.skip ?? 0, 0);
  const q = opts.q?.trim();

  const modeWhere =
    opts.mode === "practice"
      ? { provider: "DRY_RUN" as const }
      : opts.mode === "test"
        ? {
            provider: { not: "DRY_RUN" as const },
            OR: [
              { attribution: { contains: "test" } },
              { idempotencyKey: { startsWith: "test:" } },
            ],
          }
        : opts.mode === "live"
          ? {
              provider: { not: "DRY_RUN" as const },
              AND: [
                {
                  OR: [{ attribution: null }, { NOT: { attribution: { contains: "test" } } }],
                },
                {
                  OR: [
                    { idempotencyKey: null },
                    { NOT: { idempotencyKey: { startsWith: "test:" } } },
                  ],
                },
              ],
            }
          : {};

  return prisma.smsMessage.findMany({
    where: {
      ownerId,
      ...(opts.purpose ? { purpose: opts.purpose } : {}),
      ...modeWhere,
      ...(q
        ? {
            OR: [
              { toE164: { contains: q } },
              { body: { contains: q, mode: "insensitive" } },
              { customer: { name: { contains: q, mode: "insensitive" } } },
              { customer: { email: { contains: q, mode: "insensitive" } } },
            ],
          }
        : {}),
    },
    orderBy: { createdAt: "desc" },
    skip,
    take,
    select: {
      id: true,
      toE164: true,
      body: true,
      purpose: true,
      provider: true,
      status: true,
      segmentCount: true,
      createdAt: true,
      customerId: true,
      attribution: true,
      idempotencyKey: true,
      customer: { select: { id: true, name: true, email: true } },
    },
  });
}

export async function countOwnerSmsMessages(
  ownerId: string,
  opts: Omit<ListOwnerSmsMessagesOpts, "take" | "skip"> = {},
) {
  const q = opts.q?.trim();
  const modeWhere =
    opts.mode === "practice"
      ? { provider: "DRY_RUN" as const }
      : opts.mode === "test"
        ? {
            provider: { not: "DRY_RUN" as const },
            OR: [
              { attribution: { contains: "test" } },
              { idempotencyKey: { startsWith: "test:" } },
            ],
          }
        : opts.mode === "live"
          ? {
              provider: { not: "DRY_RUN" as const },
              AND: [
                {
                  OR: [{ attribution: null }, { NOT: { attribution: { contains: "test" } } }],
                },
                {
                  OR: [
                    { idempotencyKey: null },
                    { NOT: { idempotencyKey: { startsWith: "test:" } } },
                  ],
                },
              ],
            }
          : {};
  return prisma.smsMessage.count({
    where: {
      ownerId,
      ...(opts.purpose ? { purpose: opts.purpose } : {}),
      ...modeWhere,
      ...(q
        ? {
            OR: [
              { toE164: { contains: q } },
              { body: { contains: q, mode: "insensitive" } },
              { customer: { name: { contains: q, mode: "insensitive" } } },
              { customer: { email: { contains: q, mode: "insensitive" } } },
            ],
          }
        : {}),
    },
  });
}
