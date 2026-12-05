import { prisma } from "@/lib/prisma";
import { normalizeToE164 } from "./phone";
import {
  loadTwilioPlatformConfig,
  parseTwilioFormBody,
  twilioSignatureCandidateUrls,
  verifyTwilioSignatureAgainstUrls,
} from "./providers/twilio";
import { isExpectedTwilioAccountSid, parsePlatformSmsToNumbers } from "./platform-numbers";
import { mapTwilioMessageStatus } from "./status";
import { applySmsStatusTransition } from "./status-transitions";
import {
  claimSmsWebhookEvent,
  completeSmsWebhookEvent,
  failSmsWebhookEvent,
} from "./webhook-claim";

export type StatusWebhookResult = {
  status: number;
  body: string;
  mutated: boolean;
  detail?: string;
};

/**
 * Delivery status webhook with recoverable claim + atomic conditional transitions.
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

  const callbackTo =
    normalizeToE164(params.To ?? "") || ((params.To ?? "").trim() || null);
  const callbackFrom =
    normalizeToE164(params.From ?? "") || ((params.From ?? "").trim() || null);

  let claim;
  try {
    claim = await claimSmsWebhookEvent({
      providerMessageSid: messageSid,
      eventKind: `status:${mapped.toLowerCase()}`,
      accountSid,
      toE164: callbackTo,
      fromE164: callbackFrom,
    });
  } catch {
    return { status: 503, body: "Temporary failure", mutated: false, detail: "claim_db_error" };
  }

  if (claim.kind === "duplicate") {
    return { status: 200, body: "", mutated: false, detail: "duplicate" };
  }
  if (claim.kind === "busy") {
    return { status: 503, body: "Temporary failure", mutated: false, detail: "claim_busy" };
  }

  const eventId = claim.eventId;
  const claimToken = claim.claimToken;

  try {
    const detail = await prisma.$transaction(async (tx) => {
      // Delivery status callbacks require outbound Twilio messages only.
      let message = await tx.smsMessage.findFirst({
        where: {
          providerMessageSid: messageSid,
          provider: "TWILIO",
          direction: "OUTBOUND",
        },
        select: {
          id: true,
          status: true,
          ownerId: true,
          providerMessageSid: true,
          toE164: true,
          fromE164: true,
        },
      });

      if (!message && mid) {
        const byMid = await tx.smsMessage.findFirst({
          where: { id: mid, provider: "TWILIO", direction: "OUTBOUND" },
          select: {
            id: true,
            status: true,
            ownerId: true,
            providerMessageSid: true,
            toE164: true,
            fromE164: true,
          },
        });
        if (byMid) {
          if (byMid.providerMessageSid && byMid.providerMessageSid !== messageSid) {
            await completeSmsWebhookEvent(eventId, claimToken, tx);
            return "mid_sid_conflict";
          }
          message = byMid;
        }
      }

      if (!message) {
        await completeSmsWebhookEvent(eventId, claimToken, tx);
        return "unknown_sid";
      }

      // When both mid and sid present, they must resolve to the same row.
      if (mid && message.id !== mid) {
        await completeSmsWebhookEvent(eventId, claimToken, tx);
        return "mid_sid_conflict";
      }

      // SID / mid / recipient must agree.
      if (callbackTo && callbackTo !== message.toE164) {
        await completeSmsWebhookEvent(eventId, claimToken, tx);
        return "to_mismatch";
      }
      if (callbackFrom) {
        const platformNumbers = parsePlatformSmsToNumbers(
          env.TWILIO_SMS_FROM,
          env.TWILIO_PLATFORM_TO_NUMBERS,
        );
        const fromOk =
          callbackFrom === message.fromE164 || platformNumbers.includes(callbackFrom);
        if (!fromOk) {
          await completeSmsWebhookEvent(eventId, claimToken, tx);
          return "from_mismatch";
        }
      }

      const errorCode = (params.ErrorCode ?? "").trim();
      const errorMessage = (params.ErrorMessage ?? "").trim();
      const applied = await applySmsStatusTransition(
        {
          messageId: message.id,
          nextStatus: mapped,
          providerMessageSid: messageSid,
          expectedSid: message.providerMessageSid,
          // Persist actual provider From after validation (MS pool number).
          providerFromE164: callbackFrom,
          error:
            mapped === "FAILED"
              ? (errorMessage || errorCode || rawStatus || "failed").slice(0, 500)
              : null,
        },
        tx,
      );

      const completed = await completeSmsWebhookEvent(eventId, claimToken, tx);
      if (!completed) throw new Error("claim_token_stale");
      if (!applied.ok) return applied.reason;
      return applied.changed ? mapped : "no_regression";
    });

    return {
      status: 200,
      body: "",
      mutated: detail === mapped,
      detail,
    };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    await failSmsWebhookEvent(eventId, claimToken, message).catch(() => {});
    return {
      status: 503,
      body: "Temporary failure",
      mutated: false,
      detail: "status_processing_failed",
    };
  }
}
