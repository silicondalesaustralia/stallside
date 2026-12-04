import type { SmsPurpose } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import { composeFinalSmsBody } from "./body";
import { assertCanSendSms } from "./consent";
import { getOwnerCustomer } from "./consent-db";
import {
  canAttemptLiveTwilioSend,
  isSmsSendingEnabled,
  parseSmsTestRecipientAllowlist,
  smsTestSendDailyLimit,
} from "./flags";
import { consumeSmsCredits, refundSmsCredits, SmsCreditsExhaustedError } from "./ledger";
import {
  buildSmsStatusCallbackUrl,
  loadTwilioPlatformConfig,
  sendTwilioSms,
  type TwilioHttpTransport,
} from "./providers/twilio";
import { smsSegmentCount } from "./segments";
import { SMS_STATUS } from "./status";
import {
  isApprovedTransactionalTemplateId,
  renderTransactionalSmsTemplate,
  type TransactionalSmsTemplateId,
} from "./templates";

export type LiveSendInput = {
  ownerId: string;
  customerId: string;
  purpose: SmsPurpose;
  idempotencyKey: string;
  isPro?: boolean;
  campaignId?: string;
  /** Free-form marketing body (footer applied). Ignored for TRANSACTIONAL. */
  body?: string;
  /** Required for TRANSACTIONAL — approved template only. */
  transactionalTemplateId?: string;
  transactionalVars?: Record<string, string>;
  /** Injectable transport for tests. */
  transport?: TwilioHttpTransport;
  /** Clock override for daily test limit window. */
  now?: Date;
};

export type LiveSendResult =
  | {
      ok: true;
      messageId: string;
      status: string;
      segmentCount: number;
      provider: "TWILIO";
      providerMessageSid?: string | null;
      replayed?: boolean;
      mode: "live" | "test";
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

function utcDayKey(d: Date): string {
  return d.toISOString().slice(0, 10);
}

async function countOwnerTestSendsToday(ownerId: string, now: Date): Promise<number> {
  const day = utcDayKey(now);
  const start = new Date(`${day}T00:00:00.000Z`);
  const end = new Date(`${day}T23:59:59.999Z`);
  return prisma.smsMessage.count({
    where: {
      ownerId,
      provider: "TWILIO",
      direction: "OUTBOUND",
      createdAt: { gte: start, lte: end },
      status: { not: SMS_STATUS.DRY_RUN },
    },
  });
}

/**
 * Live / controlled-test Twilio send.
 *
 * 1. Compose FINAL body → segment count.
 * 2. Atomic DB txn: owner lock, idempotency, reserve live credits, persist QUEUED intent.
 * 3. Twilio HTTP **outside** any DB transaction.
 * 4. Definitive rejection → FAILED + refund. Uncertain timeout → UNCERTAIN, **no refund**, no auto-resend.
 */
export async function sendOwnerSmsLive(input: LiveSendInput): Promise<LiveSendResult> {
  const now = input.now ?? new Date();
  const customer = await getOwnerCustomer(input.ownerId, input.customerId);
  if (!customer) return { ok: false, reason: "customer_not_found" };
  if (customer.ownerId !== input.ownerId) return { ok: false, reason: "tenant_mismatch" };

  const gate = assertCanSendSms(customer, input.purpose);
  if (!gate.ok) return { ok: false, reason: gate.reason };

  const attempt = canAttemptLiveTwilioSend(gate.toE164);
  if (!attempt.ok) return { ok: false, reason: attempt.reason ?? "sending_disabled" };

  if (attempt.mode === "test") {
    const used = await countOwnerTestSendsToday(input.ownerId, now);
    if (used >= smsTestSendDailyLimit()) {
      return { ok: false, reason: "test_send_limit" };
    }
  }

  const owner = await prisma.owner.findUnique({
    where: { id: input.ownerId },
    select: { businessName: true },
  });
  if (!owner) return { ok: false, reason: "owner_not_found" };

  let rawBody: string;
  if (input.purpose === "TRANSACTIONAL") {
    const tid = (input.transactionalTemplateId ?? "").trim();
    if (!isApprovedTransactionalTemplateId(tid)) {
      return { ok: false, reason: "transactional_template_required" };
    }
    rawBody = renderTransactionalSmsTemplate(tid as TransactionalSmsTemplateId, {
      name: customer.name?.split(" ")[0] || "there",
      business: owner.businessName,
      orderRef: input.transactionalVars?.orderRef ?? "",
      ...input.transactionalVars,
    });
  } else if (input.purpose === "MARKETING") {
    const body = (input.body ?? "").trim();
    if (!body) return { ok: false, reason: "missing_body" };
    rawBody = body;
  } else {
    // SYSTEM — allow short free-form for platform notices only (still no TRANSACTIONAL bypass).
    const body = (input.body ?? "").trim();
    if (!body) return { ok: false, reason: "missing_body" };
    rawBody = body;
  }

  const finalBody = composeFinalSmsBody({
    purpose: input.purpose,
    body: rawBody,
    businessName: owner.businessName,
  });
  const segmentCount = Math.max(1, smsSegmentCount(finalBody));
  const actionId = `sms:${input.idempotencyKey}`;
  const expected = {
    customerId: customer.id,
    body: finalBody,
    purpose: input.purpose,
    segmentCount,
  };

  const cfg = loadTwilioPlatformConfig();
  if (!cfg.accountSid || !cfg.authToken) {
    return { ok: false, reason: "twilio_not_configured" };
  }
  if (!cfg.messagingServiceSid && !cfg.fromE164) {
    return { ok: false, reason: "twilio_from_missing" };
  }

  let messageId: string;
  let replayed = false;

  try {
    const reserved = await prisma.$transaction(async (tx) => {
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
          providerMessageSid: true,
        },
      });
      if (existing) {
        if (!payloadMatches(existing, expected)) {
          return { kind: "conflict" as const };
        }
        return {
          kind: "replay" as const,
          messageId: existing.id,
          status: existing.status,
          segmentCount: existing.segmentCount,
          providerMessageSid: existing.providerMessageSid,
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

      await consumeSmsCredits({
        ownerId: input.ownerId,
        isPro: input.isPro ?? false,
        actionId,
        segments: segmentCount,
        mode: "live",
        db: tx,
        // Always write live history for live/test Twilio; enforcement flag still gates balance check.
      });

      const message = await tx.smsMessage.create({
        data: {
          ownerId: input.ownerId,
          customerId: customer.id,
          threadId: thread.id,
          direction: "OUTBOUND",
          toE164: gate.toE164,
          fromE164: cfg.fromE164,
          body: finalBody,
          purpose: input.purpose,
          provider: "TWILIO",
          status: SMS_STATUS.QUEUED,
          idempotencyKey: input.idempotencyKey,
          campaignId: input.campaignId,
          segmentCount,
          attribution: "owner_outbound",
        },
      });

      return { kind: "created" as const, messageId: message.id };
    });

    if (reserved.kind === "conflict") {
      return { ok: false, reason: "idempotency_conflict" };
    }
    if (reserved.kind === "replay") {
      // Never auto-resend. If still QUEUED without SID, a prior attempt may be in-flight/uncertain —
      // do not call Twilio again.
      return {
        ok: true,
        messageId: reserved.messageId,
        status: reserved.status,
        segmentCount: reserved.segmentCount,
        provider: "TWILIO",
        providerMessageSid: reserved.providerMessageSid,
        replayed: true,
        mode: attempt.mode,
      };
    }
    messageId = reserved.messageId;
  } catch (err) {
    if (err instanceof SmsCreditsExhaustedError) {
      return { ok: false, reason: "credits_exhausted" };
    }
    const existing = await prisma.smsMessage.findFirst({
      where: { ownerId: input.ownerId, idempotencyKey: input.idempotencyKey },
      select: {
        id: true,
        status: true,
        segmentCount: true,
        customerId: true,
        body: true,
        purpose: true,
        providerMessageSid: true,
      },
    });
    if (existing) {
      if (!payloadMatches(existing, expected)) {
        return { ok: false, reason: "idempotency_conflict" };
      }
      return {
        ok: true,
        messageId: existing.id,
        status: existing.status,
        segmentCount: existing.segmentCount,
        provider: "TWILIO",
        providerMessageSid: existing.providerMessageSid,
        replayed: true,
        mode: attempt.mode,
      };
    }
    throw err;
  }

  const webhookBase =
    cfg.webhookBaseUrl ||
    (process.env.TWILIO_STATUS_CALLBACK_URL
      ? new URL(process.env.TWILIO_STATUS_CALLBACK_URL).origin
      : null);
  const statusCallbackUrl = webhookBase
    ? buildSmsStatusCallbackUrl(webhookBase, messageId)
    : process.env.TWILIO_STATUS_CALLBACK_URL?.trim() || null;

  // HTTP outside DB transaction.
  const twilioResult = await sendTwilioSms(
    {
      accountSid: cfg.accountSid,
      authToken: cfg.authToken,
      toE164: gate.toE164,
      body: finalBody,
      messagingServiceSid: cfg.messagingServiceSid,
      fromE164: cfg.fromE164,
      statusCallbackUrl,
    },
    input.transport,
  );

  if (twilioResult.ok) {
    const reconciledSegments =
      twilioResult.numSegments && twilioResult.numSegments > 0
        ? twilioResult.numSegments
        : segmentCount;
    await prisma.smsMessage.update({
      where: { id: messageId },
      data: {
        providerMessageSid: twilioResult.sid,
        status: SMS_STATUS.SENT,
        segmentCount: reconciledSegments,
        error: null,
      },
    });
    // If Twilio billed more segments than reserved, consume the delta (best-effort).
    if (reconciledSegments > segmentCount) {
      await consumeSmsCredits({
        ownerId: input.ownerId,
        isPro: input.isPro ?? false,
        actionId: `${actionId}:seg-delta`,
        segments: reconciledSegments - segmentCount,
        mode: "live",
      }).catch(() => {
        /* leave audit; do not fail the send after Twilio accepted */
      });
    }
    return {
      ok: true,
      messageId,
      status: SMS_STATUS.SENT,
      segmentCount: reconciledSegments,
      provider: "TWILIO",
      providerMessageSid: twilioResult.sid,
      replayed,
      mode: attempt.mode,
    };
  }

  if (twilioResult.kind === "definitive") {
    await prisma.smsMessage.update({
      where: { id: messageId },
      data: {
        status: SMS_STATUS.FAILED,
        error: twilioResult.message.slice(0, 500),
      },
    });
    await refundSmsCredits({
      ownerId: input.ownerId,
      actionId,
      segments: segmentCount,
      mode: "live",
    });
    return { ok: false, reason: "twilio_rejected" };
  }

  // Uncertain: may have been accepted by Twilio — no refund, no auto-resend.
  await prisma.smsMessage.update({
    where: { id: messageId },
    data: {
      status: SMS_STATUS.UNCERTAIN,
      error: twilioResult.message.slice(0, 500),
    },
  });
  return {
    ok: true,
    messageId,
    status: SMS_STATUS.UNCERTAIN,
    segmentCount,
    provider: "TWILIO",
    replayed,
    mode: attempt.mode,
  };
}

/** Kill-switch helper for callers / tests. */
export function liveSmsKillSwitchEngaged(): boolean {
  return !isSmsSendingEnabled() && parseSmsTestRecipientAllowlist().length === 0;
}
