import { prisma } from "@/lib/prisma";
import {
  loadTwilioPlatformConfig,
  parseTwilioFormBody,
  twilioSignatureCandidateUrls,
  verifyTwilioSignatureAgainstUrls,
} from "./providers/twilio";
import { isExpectedTwilioAccountSid } from "./platform-numbers";
import { canProgressSmsStatus, mapTwilioMessageStatus } from "./status";

export type StatusWebhookResult = {
  status: number;
  body: string;
  mutated: boolean;
  detail?: string;
};

async function claimStatusEvent(sid: string, mapped: string): Promise<"claimed" | "duplicate"> {
  try {
    await prisma.smsWebhookEvent.create({
      data: {
        providerMessageSid: sid,
        eventKind: `status:${mapped.toLowerCase()}`,
      },
    });
    return "claimed";
  } catch {
    return "duplicate";
  }
}

/**
 * Delivery status webhook.
 * - Signature vs actual public URL candidates.
 * - Account SID must match platform.
 * - Resolve message by MessageSid and/or ?mid= internal id (never invent owner).
 * - No status regression; OOO / duplicate events are idempotent.
 * - Unknown MessageSid → 200 no-op (must not wrongly attribute).
 */
export async function handleTwilioSmsStatusWebhook(input: {
  rawBody: string;
  requestUrl: string;
  signature: string | null;
  forwardedProto?: string | null;
  forwardedHost?: string | null;
  env?: NodeJS.ProcessEnv;
}): Promise<StatusWebhookResult> {
  const env = input.env ?? process.env;
  const cfg = loadTwilioPlatformConfig(env);
  const params = parseTwilioFormBody(input.rawBody);

  let mid: string | null = null;
  try {
    mid = new URL(input.requestUrl).searchParams.get("mid");
  } catch {
    mid = null;
  }

  const canonical =
    (env.TWILIO_STATUS_CALLBACK_URL ?? "").trim() ||
    (cfg.webhookBaseUrl
      ? `${cfg.webhookBaseUrl.replace(/\/$/, "")}/api/webhooks/twilio/sms-status${mid ? `?mid=${encodeURIComponent(mid)}` : ""}`
      : "");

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
  const rawStatus = (params.MessageStatus ?? params.SmsStatus ?? "").trim();
  const mapped = mapTwilioMessageStatus(rawStatus);
  if (!messageSid || !mapped) {
    return { status: 200, body: "", mutated: false, detail: "noop_params" };
  }

  // Prefer SID match; optional mid must agree with same row (anti-confusion).
  let message = await prisma.smsMessage.findFirst({
    where: { providerMessageSid: messageSid },
    select: { id: true, status: true, ownerId: true, providerMessageSid: true },
  });

  if (!message && mid) {
    const byMid = await prisma.smsMessage.findFirst({
      where: { id: mid, provider: "TWILIO", direction: "OUTBOUND" },
      select: { id: true, status: true, ownerId: true, providerMessageSid: true },
    });
    if (byMid) {
      // Attach SID only if empty — never overwrite a different SID.
      if (!byMid.providerMessageSid) {
        await prisma.smsMessage.update({
          where: { id: byMid.id },
          data: { providerMessageSid: messageSid },
        });
        message = { ...byMid, providerMessageSid: messageSid };
      } else if (byMid.providerMessageSid === messageSid) {
        message = byMid;
      } else {
        return { status: 200, body: "", mutated: false, detail: "mid_sid_conflict" };
      }
    }
  }

  if (!message) {
    // Unknown MessageSid — do not attribute / create orphan owner-scoped rows.
    return { status: 200, body: "", mutated: false, detail: "unknown_sid" };
  }

  const claim = await claimStatusEvent(messageSid, mapped);
  if (claim === "duplicate") {
    return { status: 200, body: "", mutated: false, detail: "duplicate" };
  }

  if (!canProgressSmsStatus(message.status, mapped)) {
    return { status: 200, body: "", mutated: false, detail: "no_regression" };
  }

  const errorCode = (params.ErrorCode ?? "").trim();
  const errorMessage = (params.ErrorMessage ?? "").trim();
  await prisma.smsMessage.update({
    where: { id: message.id },
    data: {
      status: mapped,
      error:
        mapped === "FAILED"
          ? (errorMessage || errorCode || rawStatus || "failed").slice(0, 500)
          : undefined,
    },
  });

  return { status: 200, body: "", mutated: true, detail: mapped };
}
