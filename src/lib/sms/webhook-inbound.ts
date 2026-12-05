import { prisma } from "@/lib/prisma";
import { attributeInboundSms } from "./attribution";
import { resolveOptOutType, type SmsOptOutType } from "./opt-out";
import { normalizeToE164 } from "./phone";
import {
  emptyTwilioSmsTwiml,
  loadTwilioPlatformConfig,
  parseTwilioFormBody,
  twilioSignatureCandidateUrls,
  verifyTwilioSignatureAgainstUrls,
} from "./providers/twilio";
import { isExpectedTwilioAccountSid, isPlatformReceivingNumber } from "./platform-numbers";
import { SMS_STATUS } from "./status";
import { clearPlatformSuppression, upsertPlatformSuppression } from "./suppression";
import {
  claimSmsWebhookEvent,
  completeSmsWebhookEvent,
  failSmsWebhookEvent,
} from "./webhook-claim";
import { resolveSmsConsentEventAt } from "./consent-record";
import { smsPreview } from "./conversations";

export type InboundWebhookResult = {
  status: number;
  body: string;
  mutated: boolean;
  detail?: string;
};

/**
 * Apply tenant-scoped STOP/START after attribution.
 * START clears smsOptedOut only for that owner; never unrelated tenants / marketing auto-consent.
 * Uses eventAt for delayed/out-of-order safety (VEN-14): older events do not overwrite newer consent.
 */
export async function applyAttributedOptOut(input: {
  ownerId: string;
  customerId: string | null;
  peerE164: string;
  optOutType: SmsOptOutType;
  /**
   * Genuine provider event time. Required for STOP/START — receipt wall-clock
   * is never used. Missing → fail closed (no mutation).
   */
  eventAt?: Date | null;
}): Promise<"stop" | "start" | "help" | "none" | "ordering_unavailable"> {
  if (!input.optOutType || input.optOutType === "HELP") {
    return input.optOutType === "HELP" ? "help" : "none";
  }

  if (!input.eventAt) return "ordering_unavailable";

  let customerId = input.customerId;
  if (!customerId) {
    const match = await prisma.customer.findFirst({
      where: { ownerId: input.ownerId, phone: input.peerE164 },
      select: { id: true },
    });
    customerId = match?.id ?? null;
  }
  if (!customerId) return "none";

  const consentAt = input.eventAt;

  if (input.optOutType === "STOP") {
    await prisma.$executeRaw`
      UPDATE "Customer"
      SET "smsOptedOut" = true,
          "smsOptedOutAt" = ${consentAt},
          "smsConsentSource" = 'inbound_stop',
          "smsConsentUpdatedAt" = ${consentAt}
      WHERE id = ${customerId}
        AND "ownerId" = ${input.ownerId}
        AND ("smsConsentUpdatedAt" IS NULL OR "smsConsentUpdatedAt" <= ${consentAt})`;
    return "stop";
  }

  await prisma.$executeRaw`
    UPDATE "Customer"
    SET "smsOptedOut" = false,
        "smsOptedOutAt" = NULL,
        "smsConsentSource" = 'inbound_start',
        "smsConsentUpdatedAt" = ${consentAt}
    WHERE id = ${customerId}
      AND "ownerId" = ${input.ownerId}
      AND ("smsConsentUpdatedAt" IS NULL OR "smsConsentUpdatedAt" <= ${consentAt})`;
  return "start";
}

export async function handleTwilioInboundSmsWebhook(input: {
  rawBody: string;
  requestUrl: string;
  signature: string | null;
  forwardedProto?: string | null;
  forwardedHost?: string | null;
  env?: NodeJS.ProcessEnv;
}): Promise<InboundWebhookResult> {
  const env = input.env ?? process.env;
  const cfg = loadTwilioPlatformConfig(env);
  const params = parseTwilioFormBody(input.rawBody);
  const canonical =
    (env.TWILIO_INBOUND_URL ?? "").trim() ||
    (cfg.webhookBaseUrl ? `${cfg.webhookBaseUrl.replace(/\/$/, "")}/api/webhooks/twilio/sms` : "");

  const urls = twilioSignatureCandidateUrls({
    requestUrl: input.requestUrl,
    canonicalUrl: canonical || null,
    forwardedProto: input.forwardedProto,
    forwardedHost: input.forwardedHost,
  });

  if (!verifyTwilioSignatureAgainstUrls(cfg.authToken, input.signature, urls, params)) {
    return { status: 403, body: "Forbidden", mutated: false, detail: "invalid_signature" };
  }

  const accountSid = (params.AccountSid ?? "").trim();
  if (!isExpectedTwilioAccountSid(accountSid, env)) {
    return { status: 403, body: "Forbidden", mutated: false, detail: "account_mismatch" };
  }

  const messageSid = (params.MessageSid ?? params.SmsSid ?? "").trim();
  if (!messageSid) {
    return { status: 200, body: emptyTwilioSmsTwiml(), mutated: false, detail: "missing_sid" };
  }

  const peerE164 = normalizeToE164(params.From ?? "") ?? (params.From ?? "").trim();
  const platformTo = normalizeToE164(params.To ?? "") ?? (params.To ?? "").trim();

  if (!platformTo || !isPlatformReceivingNumber(platformTo)) {
    return {
      status: 200,
      body: emptyTwilioSmsTwiml(),
      mutated: false,
      detail: "missing_or_unknown_to",
    };
  }
  if (!peerE164) {
    return { status: 200, body: emptyTwilioSmsTwiml(), mutated: false, detail: "missing_from" };
  }

  const body = params.Body ?? "";
  const optOutType = resolveOptOutType({
    optOutType: params.OptOutType,
    body,
  });
  // Genuine provider timestamp only — never fall back to receipt wall-clock.
  const providerEventAt = resolveSmsConsentEventAt(params);
  if ((optOutType === "STOP" || optOutType === "START") && !providerEventAt) {
    // Fail closed so Twilio retries; do not apply unordered STOP/START.
    return {
      status: 503,
      body: "Temporary failure",
      mutated: false,
      detail: "provider_event_time_missing",
    };
  }

  let claim;
  try {
    claim = await claimSmsWebhookEvent({
      providerMessageSid: messageSid,
      eventKind: "inbound",
      accountSid,
      toE164: platformTo,
      fromE164: peerE164,
      optOutType,
      providerEventAt: providerEventAt ?? undefined,
    });
  } catch {
    // Non-unique DB failure — do not ack as success (Twilio should retry).
    return {
      status: 503,
      body: "Temporary failure",
      mutated: false,
      detail: "claim_db_error",
    };
  }

  if (claim.kind === "duplicate") {
    return { status: 200, body: emptyTwilioSmsTwiml(), mutated: false, detail: "duplicate" };
  }
  if (claim.kind === "busy") {
    // Another handler owns this event — Twilio should retry briefly.
    return {
      status: 503,
      body: "Temporary failure",
      mutated: false,
      detail: "claim_busy",
    };
  }

  const eventId = claim.eventId;
  const claimToken = claim.claimToken;

  // Attribution read outside txn (live accepted outbound only).
  // When provider event time is known, bound evidence to that instant so
  // delayed processing / recovery cannot see later outbound.
  const attribution = await attributeInboundSms({
    peerE164,
    platformToE164: platformTo,
    asOf: providerEventAt ?? undefined,
  });

  try {
    const result = await prisma.$transaction(async (tx) => {
      let ownerId: string | null = null;
      let customerId: string | null = null;
      let threadId: string | null = null;
      let attributionNote: string;

      if (attribution.kind === "unattributed") {
        attributionNote = `unattributed:${attribution.reason ?? "unknown"}`;
        if (optOutType === "STOP") {
          // Ambiguous STOP at provider/platform scope — never guess business.
          await upsertPlatformSuppression(
            {
              peerE164,
              reason: "ambiguous_or_unattributed_stop",
              source: "inbound_webhook",
              optOutType: "STOP",
              eventAt: providerEventAt,
            },
            tx,
          );
        }
      } else if (attribution.kind === "thread") {
        ownerId = attribution.ownerId;
        customerId = attribution.customerId;
        threadId = attribution.threadId;
        attributionNote = "thread";
      } else {
        ownerId = attribution.ownerId;
        customerId = attribution.customerId;
        attributionNote = "recent_outbound";
      }

      const now = new Date();
      const isOrdinaryReply = !optOutType;
      // STOP/START/HELP stay attributed on the thread when owner is known, but are
      // not treated as ordinary conversation unread.
      if (optOutType) {
        attributionNote = `optout:${optOutType.toLowerCase()}:${attributionNote}`;
      }

      // Unattributed inbound: persist for audit with null ownerId — never create
      // a vendor-visible SmsThread (fail closed; no inbox exposure).
      // Duplicate MessageSid must not bump unread or create a second notification.
      const existingInbound = await tx.smsMessage.findFirst({
        where: { providerMessageSid: messageSid },
        select: { id: true, threadId: true },
      });
      let createdMessageId: string | null = null;

      if (!existingInbound) {
        if (ownerId) {
          // Serialize concurrent inbound for this owner (race-safe unread).
          await tx.$queryRaw`SELECT id FROM "Owner" WHERE id = ${ownerId} FOR UPDATE`;
        }

        if (ownerId && !threadId) {
          const thread = await tx.smsThread.upsert({
            where: { ownerId_peerE164: { ownerId, peerE164 } },
            create: {
              ownerId,
              customerId: customerId ?? undefined,
              peerE164,
              lastMessageAt: now,
              lastInboundAt: now,
              lastPreview: smsPreview(body),
              unreadCount: isOrdinaryReply ? 1 : 0,
            },
            update: {
              lastMessageAt: now,
              lastInboundAt: now,
              lastPreview: smsPreview(body),
              customerId: customerId ?? undefined,
              ...(isOrdinaryReply
                ? { unreadCount: { increment: 1 }, archivedAt: null }
                : {}),
            },
          });
          threadId = thread.id;
        } else if (ownerId && threadId) {
          await tx.smsThread.updateMany({
            where: { id: threadId, ownerId },
            data: {
              lastMessageAt: now,
              lastInboundAt: now,
              lastPreview: smsPreview(body),
              customerId: customerId ?? undefined,
              ...(isOrdinaryReply
                ? { unreadCount: { increment: 1 }, archivedAt: null }
                : {}),
            },
          });
        }

        const created = await tx.smsMessage.create({
          data: {
            ownerId,
            customerId,
            threadId,
            direction: "INBOUND",
            toE164: platformTo,
            fromE164: peerE164,
            body,
            purpose: "SYSTEM",
            provider: "TWILIO",
            providerMessageSid: messageSid,
            status: SMS_STATUS.RECEIVED,
            attribution: attributionNote,
            segmentCount: 1,
          },
          select: { id: true },
        });
        createdMessageId = created.id;

        if (ownerId && threadId && isOrdinaryReply) {
          await tx.notification.create({
            data: {
              ownerId,
              type: "SMS_INBOUND",
              status: "OPEN",
              title: "New SMS reply",
              message: smsPreview(body),
              metadata: {
                threadId,
                messageId: createdMessageId,
                customerId,
                peerE164,
                practice: false,
              },
            },
          });
        }
      } else {
        threadId = existingInbound.threadId ?? threadId;
      }

      if (ownerId && (optOutType === "STOP" || optOutType === "START")) {
        // Apply opt-out inside same txn using tx client via raw updates.
        let cid = customerId;
        if (!cid) {
          const match = await tx.customer.findFirst({
            where: { ownerId, phone: peerE164 },
            select: { id: true },
          });
          cid = match?.id ?? null;
        }
        // VEN-14: genuine provider event time only (already gated above).
        const consentAt = providerEventAt!;
        if (cid && optOutType === "STOP") {
          // Do not overwrite a newer consent update from a later webhook.
          await tx.$executeRaw`
            UPDATE "Customer"
            SET "smsOptedOut" = true,
                "smsOptedOutAt" = ${consentAt},
                "smsConsentSource" = 'inbound_stop',
                "smsConsentUpdatedAt" = ${consentAt}
            WHERE id = ${cid}
              AND "ownerId" = ${ownerId}
              AND ("smsConsentUpdatedAt" IS NULL OR "smsConsentUpdatedAt" <= ${consentAt})`;
          await upsertPlatformSuppression(
            {
              peerE164,
              reason: "attributed_stop",
              source: "inbound_webhook",
              optOutType: "STOP",
              eventAt: consentAt,
            },
            tx,
          );
        } else if (cid && optOutType === "START") {
          await tx.$executeRaw`
            UPDATE "Customer"
            SET "smsOptedOut" = false,
                "smsOptedOutAt" = NULL,
                "smsConsentSource" = 'inbound_start',
                "smsConsentUpdatedAt" = ${consentAt}
            WHERE id = ${cid}
              AND "ownerId" = ${ownerId}
              AND ("smsConsentUpdatedAt" IS NULL OR "smsConsentUpdatedAt" <= ${consentAt})`;
          await clearPlatformSuppression(peerE164, tx, consentAt);
        } else if (optOutType === "STOP") {
          // Attributed owner but no customer row — still suppress at platform.
          await upsertPlatformSuppression(
            {
              peerE164,
              reason: "attributed_stop_no_customer",
              source: "inbound_webhook",
              optOutType: "STOP",
              eventAt: consentAt,
            },
            tx,
          );
        }
      } else if (!ownerId && optOutType === "STOP") {
        // already upserted above for unattributed
      }

      const completed = await completeSmsWebhookEvent(eventId, claimToken, tx);
      if (!completed) {
        throw new Error("claim_token_stale");
      }
      return attributionNote;
    });

    return { status: 200, body: emptyTwilioSmsTwiml(), mutated: true, detail: result };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    await failSmsWebhookEvent(eventId, claimToken, message).catch(() => {});
    // Never ack unsuccessful STOP processing as success — Twilio retries.
    if (optOutType === "STOP") {
      return {
        status: 503,
        body: "Temporary failure",
        mutated: false,
        detail: "stop_processing_failed",
      };
    }
    return {
      status: 503,
      body: "Temporary failure",
      mutated: false,
      detail: "inbound_processing_failed",
    };
  }
}
