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

export type InboundWebhookResult = {
  status: number;
  body: string;
  mutated: boolean;
  detail?: string;
};

async function claimWebhookEvent(input: {
  providerMessageSid: string;
  eventKind: string;
  accountSid?: string | null;
  toE164?: string | null;
  fromE164?: string | null;
  optOutType?: string | null;
}): Promise<"claimed" | "duplicate"> {
  try {
    await prisma.smsWebhookEvent.create({
      data: {
        providerMessageSid: input.providerMessageSid,
        eventKind: input.eventKind,
        accountSid: input.accountSid ?? undefined,
        toE164: input.toE164 ?? undefined,
        fromE164: input.fromE164 ?? undefined,
        optOutType: input.optOutType ?? undefined,
      },
    });
    return "claimed";
  } catch {
    return "duplicate";
  }
}

/**
 * Apply tenant-scoped STOP/START after attribution.
 * - Never guess business on ambiguous STOP (provider suppression still applies upstream).
 * - START clears smsOptedOut only; never auto-sets smsMarketingOptIn.
 * - Never clears unrelated tenants.
 * - Does not send duplicate opt-out confirmation SMS.
 */
export async function applyAttributedOptOut(input: {
  ownerId: string;
  customerId: string | null;
  peerE164: string;
  optOutType: SmsOptOutType;
}): Promise<"stop" | "start" | "help" | "none"> {
  if (!input.optOutType || input.optOutType === "HELP") {
    return input.optOutType === "HELP" ? "help" : "none";
  }

  let customerId = input.customerId;
  if (!customerId) {
    const match = await prisma.customer.findFirst({
      where: { ownerId: input.ownerId, phone: input.peerE164 },
      select: { id: true },
    });
    customerId = match?.id ?? null;
  }
  if (!customerId) return "none";

  if (input.optOutType === "STOP") {
    await prisma.customer.updateMany({
      where: { id: customerId, ownerId: input.ownerId },
      data: {
        smsOptedOut: true,
        smsOptedOutAt: new Date(),
        smsConsentSource: "inbound_stop",
        smsConsentUpdatedAt: new Date(),
      },
    });
    return "stop";
  }

  // START — clear opt-out only; do NOT set marketing consent.
  await prisma.customer.updateMany({
    where: { id: customerId, ownerId: input.ownerId },
    data: {
      smsOptedOut: false,
      smsOptedOutAt: null,
      smsConsentSource: "inbound_start",
      smsConsentUpdatedAt: new Date(),
    },
  });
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

  // Exact platform To required — fail closed when missing / not a platform number.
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

  const claim = await claimWebhookEvent({
    providerMessageSid: messageSid,
    eventKind: "inbound",
    accountSid,
    toE164: platformTo,
    fromE164: peerE164,
    optOutType,
  });
  if (claim === "duplicate") {
    return { status: 200, body: emptyTwilioSmsTwiml(), mutated: false, detail: "duplicate" };
  }

  // Unknown MessageSid for outbound lookup must not invent attribution —
  // attributeInboundSms only uses live outbound evidence + exact To.
  const attribution = await attributeInboundSms({
    peerE164,
    platformToE164: platformTo,
  });

  let ownerId: string | null = null;
  let customerId: string | null = null;
  let threadId: string | null = null;
  let attributionNote: string;

  if (attribution.kind === "unattributed") {
    attributionNote = `unattributed:${attribution.reason ?? "unknown"}`;
    // Ambiguous STOP stays at provider scope — no tenant consent mutation.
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

  if (ownerId && !threadId) {
    const thread = await prisma.smsThread.upsert({
      where: { ownerId_peerE164: { ownerId, peerE164 } },
      create: { ownerId, customerId: customerId ?? undefined, peerE164 },
      update: { lastMessageAt: new Date(), customerId: customerId ?? undefined },
    });
    threadId = thread.id;
  }

  try {
    await prisma.smsMessage.create({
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
    });
  } catch {
    // Unique SID race — treat as duplicate.
    return { status: 200, body: emptyTwilioSmsTwiml(), mutated: false, detail: "duplicate_sid" };
  }

  if (ownerId && optOutType && (optOutType === "STOP" || optOutType === "START")) {
    await applyAttributedOptOut({
      ownerId,
      customerId,
      peerE164,
      optOutType,
    });
    if (optOutType) {
      await claimWebhookEvent({
        providerMessageSid: messageSid,
        eventKind: `optout:${optOutType.toLowerCase()}`,
        accountSid,
        toE164: platformTo,
        fromE164: peerE164,
        optOutType,
      });
    }
  }

  // No confirmation SMS — Advanced Opt-Out / provider handles user-facing ACK.
  return { status: 200, body: emptyTwilioSmsTwiml(), mutated: true, detail: attributionNote };
}
