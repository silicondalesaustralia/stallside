import type { SmsPurpose } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import { composeFinalSmsBody, hasCompliantMarketingFooter } from "./body";
import { assertCanSendSms } from "./consent";
import { getOwnerCustomer, listOwnerStandSlugs } from "./consent-db";
import {
  canAttemptLiveTwilioSend,
  isSmsSendingEnabled,
  isSmsTestModeEnabled,
  smsTestSendDailyLimit,
  type SmsFeatureOwnerContext,
} from "./flags";
import {
  consumeSmsCredits,
  refundSmsCredits,
  SmsCreditsExhaustedError,
  type SmsCreditMode,
} from "./ledger";
import {
  buildSmsStatusCallbackUrl,
  loadTwilioPlatformConfig,
  sendTwilioSms,
  type TwilioHttpTransport,
} from "./providers/twilio";
import { reconcileProviderSegments } from "./segment-reconcile";
import { smsSegmentCount } from "./segments";
import {
  apiAcceptanceStatus,
  applySmsStatusTransition,
  hasProviderAcceptanceEvidence,
} from "./status-transitions";
import { SMS_STATUS } from "./status";
import { isPeerPlatformSuppressed } from "./suppression";
import {
  isApprovedTransactionalTemplateId,
  renderTransactionalSmsTemplate,
  type TransactionalSmsTemplateId,
} from "./templates";
import {
  loadTrustedTransactionalContext,
  type TransactionalEventRef,
} from "./transactional-event";

export type LiveSendInput = {
  ownerId: string;
  customerId: string;
  purpose: SmsPurpose;
  idempotencyKey: string;
  isPro?: boolean;
  campaignId?: string;
  body?: string;
  transactionalTemplateId?: string;
  /** Ignored for vars — server loads trusted vars from transactionalEvent. */
  transactionalEvent?: TransactionalEventRef;
  /**
   * SYSTEM purpose requires an explicit trusted platform caller.
   * Dashboard / customer paths must not set this.
   */
  trustedPlatformCaller?: boolean;
  transport?: TwilioHttpTransport;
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
      mode: "test";
    }
  | { ok: false; reason: string };

function payloadMatches(
  existing: {
    customerId: string | null;
    body: string;
    purpose: SmsPurpose;
    segmentCount: number;
    toE164: string;
  },
  expected: {
    customerId: string;
    body: string;
    purpose: SmsPurpose;
    segmentCount: number;
    toE164: string;
  },
): boolean {
  return (
    existing.customerId === expected.customerId &&
    existing.body === expected.body &&
    existing.purpose === expected.purpose &&
    existing.segmentCount === expected.segmentCount &&
    existing.toE164 === expected.toE164
  );
}

function utcDayKey(d: Date): string {
  return d.toISOString().slice(0, 10);
}

/**
 * Phase 2 controlled Twilio send (test mode only).
 * Master kill-switch OFF blocks all Twilio HTTP including test recipients.
 */
export async function sendOwnerSmsLive(input: LiveSendInput): Promise<LiveSendResult> {
  const now = input.now ?? new Date();

  // Absolute master kill-switch — no bypass via recipient allowlist alone.
  if (!isSmsSendingEnabled()) {
    return { ok: false, reason: "sending_disabled" };
  }
  if (!isSmsTestModeEnabled()) {
    return { ok: false, reason: "test_mode_disabled" };
  }

  if (input.purpose === "SYSTEM" && input.trustedPlatformCaller !== true) {
    return { ok: false, reason: "system_requires_trusted_caller" };
  }

  const ownerRow = await prisma.owner.findUnique({
    where: { id: input.ownerId },
    select: { id: true, businessName: true, contactEmail: true, user: { select: { email: true } } },
  });
  if (!ownerRow) return { ok: false, reason: "owner_not_found" };

  // Allowlist resolution uses trusted DB records only — callers cannot override emails/slugs.
  const standSlugs = await listOwnerStandSlugs(input.ownerId);
  const ownerCtx: SmsFeatureOwnerContext = {
    ownerId: input.ownerId,
    contactEmail: ownerRow.contactEmail,
    userEmail: ownerRow.user?.email,
    standSlugs,
  };

  let customer = await getOwnerCustomer(input.ownerId, input.customerId);
  if (!customer) return { ok: false, reason: "customer_not_found" };
  if (customer.ownerId !== input.ownerId) return { ok: false, reason: "tenant_mismatch" };

  let gate = assertCanSendSms(customer, input.purpose);
  if (!gate.ok) return { ok: false, reason: gate.reason };

  const attempt = canAttemptLiveTwilioSend({ toE164: gate.toE164, owner: ownerCtx });
  if (!attempt.ok) return { ok: false, reason: attempt.reason ?? "sending_disabled" };

  if (await isPeerPlatformSuppressed(gate.toE164)) {
    return { ok: false, reason: "platform_suppressed" };
  }

  let trustedVars: Record<string, string> = {};
  let rawBody: string;
  if (input.purpose === "TRANSACTIONAL") {
    if (!input.transactionalEvent) {
      return { ok: false, reason: "transactional_event_required" };
    }
    const tid = (input.transactionalTemplateId ?? "").trim();
    if (!isApprovedTransactionalTemplateId(tid)) {
      return { ok: false, reason: "transactional_template_required" };
    }
    const trusted = await loadTrustedTransactionalContext({
      ownerId: input.ownerId,
      customerId: customer.id,
      event: input.transactionalEvent,
    });
    if (!trusted.ok) return { ok: false, reason: trusted.reason };
    trustedVars = trusted.vars;
    rawBody = renderTransactionalSmsTemplate(tid as TransactionalSmsTemplateId, {
      firstName: customer.name?.split(" ")[0] || "there",
      businessName: ownerRow.businessName,
      name: customer.name?.split(" ")[0] || "there",
      business: ownerRow.businessName,
      ...trustedVars,
    });
  } else if (input.purpose === "MARKETING") {
    const body = (input.body ?? "").trim();
    if (!body) return { ok: false, reason: "missing_body" };
    rawBody = body;
  } else {
    const body = (input.body ?? "").trim();
    if (!body) return { ok: false, reason: "missing_body" };
    rawBody = body;
  }

  const finalBody = composeFinalSmsBody({
    purpose: input.purpose,
    body: rawBody,
    businessName: ownerRow.businessName,
  });
  if (input.purpose === "MARKETING" && !hasCompliantMarketingFooter(finalBody)) {
    return { ok: false, reason: "marketing_footer_required" };
  }

  const segmentCount = Math.max(1, smsSegmentCount(finalBody));
  const actionId = `sms:${input.idempotencyKey}`;
  const creditMode: SmsCreditMode = "test";
  const expected = {
    customerId: customer.id,
    body: finalBody,
    purpose: input.purpose,
    segmentCount,
    toE164: gate.toE164,
  };

  const cfg = loadTwilioPlatformConfig();
  if (!cfg.accountSid || !cfg.authToken) {
    return { ok: false, reason: "twilio_not_configured" };
  }
  if (!cfg.messagingServiceSid && !cfg.fromE164) {
    return { ok: false, reason: "twilio_from_missing" };
  }

  let messageId: string;

  try {
    const reserved = await prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM "Owner" WHERE id = ${input.ownerId} FOR UPDATE`;

      // Recheck consent under lock immediately before dispatch reservation.
      const fresh = await tx.customer.findFirst({
        where: { id: input.customerId, ownerId: input.ownerId },
        select: {
          id: true,
          ownerId: true,
          phone: true,
          name: true,
          smsMarketingOptIn: true,
          smsOptedOut: true,
        },
      });
      if (!fresh) return { kind: "fail" as const, reason: "customer_not_found" };
      const gate2 = assertCanSendSms(fresh, input.purpose);
      if (!gate2.ok) return { kind: "fail" as const, reason: gate2.reason };
      if (gate2.toE164 !== expected.toE164) {
        return { kind: "fail" as const, reason: "consent_destination_changed" };
      }
      if (await isPeerPlatformSuppressed(gate2.toE164, tx)) {
        return { kind: "fail" as const, reason: "platform_suppressed" };
      }

      const day = utcDayKey(now);
      const start = new Date(`${day}T00:00:00.000Z`);
      const end = new Date(`${day}T23:59:59.999Z`);
      const usedToday = await tx.smsMessage.count({
        where: {
          ownerId: input.ownerId,
          provider: "TWILIO",
          direction: "OUTBOUND",
          createdAt: { gte: start, lte: end },
          status: { not: SMS_STATUS.DRY_RUN },
        },
      });
      if (usedToday >= smsTestSendDailyLimit()) {
        return { kind: "fail" as const, reason: "test_send_limit" };
      }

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
          toE164: true,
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
          ownerId_peerE164: { ownerId: input.ownerId, peerE164: gate2.toE164 },
        },
        create: {
          ownerId: input.ownerId,
          customerId: fresh.id,
          peerE164: gate2.toE164,
        },
        update: {
          lastMessageAt: new Date(),
          customerId: fresh.id,
        },
      });

      // Test ledger only — never genuine customer entitlements.
      await consumeSmsCredits({
        ownerId: input.ownerId,
        isPro: input.isPro ?? false,
        actionId,
        segments: segmentCount,
        mode: creditMode,
        db: tx,
      });

      const message = await tx.smsMessage.create({
        data: {
          ownerId: input.ownerId,
          customerId: fresh.id,
          threadId: thread.id,
          direction: "OUTBOUND",
          toE164: gate2.toE164,
          fromE164: cfg.fromE164,
          body: finalBody,
          purpose: input.purpose,
          provider: "TWILIO",
          status: SMS_STATUS.QUEUED,
          idempotencyKey: input.idempotencyKey,
          campaignId: input.campaignId,
          segmentCount,
          // Distinguish controlled test activity from genuine live (no schema migration).
          attribution: "owner_outbound_test",
        },
      });

      customer = fresh;
      gate = gate2;
      return { kind: "created" as const, messageId: message.id };
    });

    if (reserved.kind === "fail") return { ok: false, reason: reserved.reason };
    if (reserved.kind === "conflict") return { ok: false, reason: "idempotency_conflict" };
    if (reserved.kind === "replay") {
      return {
        ok: true,
        messageId: reserved.messageId,
        status: reserved.status,
        segmentCount: reserved.segmentCount,
        provider: "TWILIO",
        providerMessageSid: reserved.providerMessageSid,
        replayed: true,
        mode: "test",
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
        toE164: true,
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
        mode: "test",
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
    const nextStatus = apiAcceptanceStatus(twilioResult.status);

    // Entire read/validate/update under one txn so FOR UPDATE covers the transition.
    await prisma.$transaction(async (tx) => {
      await applySmsStatusTransition(
        {
          messageId,
          nextStatus,
          providerMessageSid: twilioResult.sid,
          providerFromE164: twilioResult.fromE164 ?? null,
          expectedSid: twilioResult.sid,
        },
        tx,
      );
      await reconcileProviderSegments({
        messageId,
        ownerId: input.ownerId,
        actionId,
        expectedSegments: segmentCount,
        providerSegments: twilioResult.numSegments,
        isPro: input.isPro ?? false,
        mode: creditMode,
        db: tx,
      });
    });

    const latest = await prisma.smsMessage.findUniqueOrThrow({
      where: { id: messageId },
      select: { status: true, providerMessageSid: true, segmentCount: true },
    });

    return {
      ok: true,
      messageId,
      status: latest.status,
      segmentCount: latest.segmentCount,
      provider: "TWILIO",
      providerMessageSid: latest.providerMessageSid,
      mode: "test",
    };
  }

  if (twilioResult.kind === "definitive") {
    // Refund only when no conflicting acceptance evidence (webhook may have won).
    const refunded = await prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM "Owner" WHERE id = ${input.ownerId} FOR UPDATE`;
      const rows = await tx.$queryRaw<
        Array<{ id: string; status: string; providerMessageSid: string | null }>
      >`SELECT id, status, "providerMessageSid" FROM "SmsMessage" WHERE id = ${messageId} FOR UPDATE`;
      const current = rows[0];
      if (!current) return false;
      if (hasProviderAcceptanceEvidence(current)) {
        // Provider/webhook already accepted — do not fail+refund.
        return false;
      }
      await applySmsStatusTransition(
        {
          messageId,
          nextStatus: SMS_STATUS.FAILED,
          error: twilioResult.message.slice(0, 500),
        },
        tx,
      );
      await refundSmsCredits({
        ownerId: input.ownerId,
        actionId,
        segments: segmentCount,
        mode: creditMode,
        db: tx,
      });
      return true;
    });
    return refunded
      ? { ok: false, reason: "twilio_rejected" }
      : {
          ok: true,
          messageId,
          status: SMS_STATUS.UNCERTAIN,
          segmentCount,
          provider: "TWILIO",
          mode: "test",
        };
  }

  // Uncertain — no refund, no auto-resend; recoverable via status webhooks / mid+sid.
  await prisma.$transaction(async (tx) => {
    await applySmsStatusTransition(
      {
        messageId,
        nextStatus: SMS_STATUS.UNCERTAIN,
        error: twilioResult.message.slice(0, 500),
      },
      tx,
    );
  });
  return {
    ok: true,
    messageId,
    status: SMS_STATUS.UNCERTAIN,
    segmentCount,
    provider: "TWILIO",
    mode: "test",
  };
}

export function liveSmsKillSwitchEngaged(): boolean {
  return !isSmsSendingEnabled();
}
