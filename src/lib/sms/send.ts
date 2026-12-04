import type { SmsPurpose } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import { assertCanSendSms } from "./consent";
import { getOwnerCustomer } from "./consent-db";
import { isSmsSendingEnabled } from "./flags";
import { consumeSmsCredits, refundSmsCredits } from "./ledger";
import { smsSegmentCount } from "./segments";

export type DryRunSendInput = {
  ownerId: string;
  customerId: string;
  body: string;
  purpose: SmsPurpose;
  /** Duplicate-send protection key (unique per owner). */
  idempotencyKey: string;
  isPro?: boolean;
  campaignId?: string;
};

export type DryRunSendResult =
  | { ok: true; messageId: string; status: "DRY_RUN"; segmentCount: number; provider: "DRY_RUN" }
  | { ok: false; reason: string };

/**
 * Phase 1 sender: always dry-run (no Twilio HTTP).
 * Even if SMS_SENDING_ENABLED is true, live Twilio is not wired yet —
 * this function refuses live sends and records DRY_RUN audits only.
 */
export async function sendOwnerSmsDryRun(input: DryRunSendInput): Promise<DryRunSendResult> {
  const customer = await getOwnerCustomer(input.ownerId, input.customerId);
  if (!customer) return { ok: false, reason: "customer_not_found" };
  if (customer.ownerId !== input.ownerId) return { ok: false, reason: "tenant_mismatch" };

  const gate = assertCanSendSms(customer, input.purpose);
  if (!gate.ok) return { ok: false, reason: gate.reason };

  const segmentCount = Math.max(1, smsSegmentCount(input.body));
  const actionId = `sms:${input.idempotencyKey}`;

  const existing = await prisma.smsMessage.findFirst({
    where: { ownerId: input.ownerId, idempotencyKey: input.idempotencyKey },
    select: { id: true, status: true, segmentCount: true },
  });
  if (existing) {
    return {
      ok: true,
      messageId: existing.id,
      status: "DRY_RUN",
      segmentCount: existing.segmentCount,
      provider: "DRY_RUN",
    };
  }

  // Live path not implemented — kill-switch or not, never call Twilio here.
  if (isSmsSendingEnabled()) {
    // Still dry-run in Phase 1; log intent via audit row below.
  }

  await consumeSmsCredits({
    ownerId: input.ownerId,
    isPro: input.isPro ?? false,
    actionId,
    segments: segmentCount,
  });

  try {
    const thread = await prisma.smsThread.upsert({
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

    const message = await prisma.smsMessage.create({
      data: {
        ownerId: input.ownerId,
        customerId: customer.id,
        threadId: thread.id,
        direction: "OUTBOUND",
        toE164: gate.toE164,
        fromE164: process.env.TWILIO_SMS_FROM || null,
        body: input.body,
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
      ok: true,
      messageId: message.id,
      status: "DRY_RUN",
      segmentCount,
      provider: "DRY_RUN",
    };
  } catch (err) {
    await refundSmsCredits({
      ownerId: input.ownerId,
      actionId,
      segments: segmentCount,
    });
    throw err;
  }
}

/** List recent SMS for an owner only. */
export async function listOwnerSmsMessages(ownerId: string, take = 50) {
  return prisma.smsMessage.findMany({
    where: { ownerId },
    orderBy: { createdAt: "desc" },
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
    },
  });
}
