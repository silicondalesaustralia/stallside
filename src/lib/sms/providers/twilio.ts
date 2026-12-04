/**
 * Platform Twilio HTTP adapter — no StitchedUp imports.
 * Signature validation mirrors Twilio's validateRequest (HMAC-SHA1).
 */

import { createHmac, timingSafeEqual } from "crypto";

export type TwilioSendInput = {
  accountSid: string;
  authToken: string;
  toE164: string;
  body: string;
  messagingServiceSid?: string | null;
  fromE164?: string | null;
  statusCallbackUrl?: string | null;
  /** Abort / network timeout in ms. */
  timeoutMs?: number;
};

export type TwilioSendSuccess = {
  ok: true;
  sid: string;
  status: string;
  numSegments?: number;
  /** Actual From used by Twilio (Messaging Service pool). */
  fromE164?: string;
};

export type TwilioSendFailure =
  | {
      ok: false;
      kind: "definitive";
      statusCode: number;
      code?: number;
      message: string;
    }
  | {
      ok: false;
      kind: "uncertain";
      message: string;
    };

export type TwilioSendResult = TwilioSendSuccess | TwilioSendFailure;

export function parseTwilioFormBody(raw: string): Record<string, string> {
  const params: Record<string, string> = {};
  for (const part of raw.split("&")) {
    if (!part) continue;
    const eq = part.indexOf("=");
    const rawKey = eq === -1 ? part : part.slice(0, eq);
    const rawVal = eq === -1 ? "" : part.slice(eq + 1);
    const key = decodeURIComponent(rawKey.replace(/\+/g, " "));
    if (!key) continue;
    params[key] = decodeURIComponent(rawVal.replace(/\+/g, " "));
  }
  return params;
}

/** Official Twilio request validation algorithm (no twilio SDK). */
export function verifyTwilioSignature(
  authToken: string,
  signature: string | null | undefined,
  url: string,
  params: Record<string, string>,
): boolean {
  if (!authToken?.trim() || !signature?.trim() || !url?.trim()) return false;
  const data = Object.keys(params)
    .sort()
    .reduce((acc, key) => acc + key + params[key], url);
  const expected = createHmac("sha1", authToken).update(Buffer.from(data, "utf-8")).digest("base64");
  try {
    const a = Buffer.from(expected);
    const b = Buffer.from(signature);
    return a.length === b.length && timingSafeEqual(a, b);
  } catch {
    return false;
  }
}

/**
 * Candidate public URLs Twilio may have signed (proxy / env / query mid).
 * Always try the absolute URL the console or StatusCallback actually used.
 */
export function twilioSignatureCandidateUrls(input: {
  requestUrl: string;
  canonicalUrl?: string | null;
  forwardedProto?: string | null;
  forwardedHost?: string | null;
  extras?: string[];
}): string[] {
  const urls: string[] = [];
  const add = (raw?: string | null) => {
    const value = (raw ?? "").trim().split("#")[0];
    if (value) urls.push(value);
  };
  add(input.requestUrl);
  add(input.requestUrl.replace(/^http:\/\//i, "https://"));
  const proto = input.forwardedProto?.split(",")[0]?.trim();
  const host = input.forwardedHost?.split(",")[0]?.trim();
  try {
    const parsed = new URL(input.requestUrl);
    const path = `${parsed.pathname}${parsed.search}`;
    if (proto && host) add(`${proto}://${host}${path}`);
    if (host) add(`https://${host}${path}`);
  } catch {
    /* ignore */
  }
  add(input.canonicalUrl);
  for (const extra of input.extras ?? []) add(extra);
  return [...new Set(urls)];
}

export function verifyTwilioSignatureAgainstUrls(
  authToken: string,
  signature: string | null | undefined,
  urls: string[],
  params: Record<string, string>,
): boolean {
  return urls.some((url) => verifyTwilioSignature(authToken, signature, url, params));
}

export function emptyTwilioSmsTwiml(): string {
  return '<?xml version="1.0" encoding="UTF-8"?><Response></Response>';
}

export type TwilioHttpTransport = (input: {
  url: string;
  headers: Record<string, string>;
  body: string;
  timeoutMs: number;
}) => Promise<{ status: number; json: Record<string, unknown>; aborted?: boolean }>;

const defaultTransport: TwilioHttpTransport = async ({ url, headers, body, timeoutMs }) => {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      method: "POST",
      headers,
      body,
      signal: controller.signal,
    });
    const json = (await res.json().catch(() => ({}))) as Record<string, unknown>;
    return { status: res.status, json };
  } catch (err) {
    const aborted =
      (err instanceof Error && err.name === "AbortError") ||
      (typeof err === "object" && err !== null && "name" in err && (err as { name: string }).name === "AbortError");
    throw Object.assign(err instanceof Error ? err : new Error(String(err)), { aborted: !!aborted });
  } finally {
    clearTimeout(timer);
  }
};

/**
 * Send one SMS via platform Account SID.
 * - Definitive: clear 4xx client errors (and config errors).
 * - Uncertain: timeouts, transport failures, ambiguous 5xx, malformed 2xx without SID.
 * Uncertain → never auto-resend, never premature refund.
 */
export async function sendTwilioSms(
  input: TwilioSendInput,
  transport: TwilioHttpTransport = defaultTransport,
): Promise<TwilioSendResult> {
  const accountSid = input.accountSid.trim();
  const authToken = input.authToken.trim();
  if (!accountSid || !authToken) {
    return { ok: false, kind: "definitive", statusCode: 0, message: "twilio_not_configured" };
  }
  if (!input.messagingServiceSid?.trim() && !input.fromE164?.trim()) {
    return { ok: false, kind: "definitive", statusCode: 0, message: "twilio_from_missing" };
  }

  const form = new URLSearchParams();
  form.set("To", input.toE164);
  form.set("Body", input.body);
  if (input.messagingServiceSid?.trim()) {
    form.set("MessagingServiceSid", input.messagingServiceSid.trim());
  } else if (input.fromE164?.trim()) {
    form.set("From", input.fromE164.trim());
  }
  if (input.statusCallbackUrl?.trim()) {
    form.set("StatusCallback", input.statusCallbackUrl.trim());
  }

  const url = `https://api.twilio.com/2010-04-01/Accounts/${accountSid}/Messages.json`;
  const headers = {
    Authorization: `Basic ${Buffer.from(`${accountSid}:${authToken}`).toString("base64")}`,
    "Content-Type": "application/x-www-form-urlencoded",
  };
  const timeoutMs = input.timeoutMs ?? 15_000;

  try {
    const { status, json } = await transport({
      url,
      headers,
      body: form.toString(),
      timeoutMs,
    });
    if (status >= 200 && status < 300) {
      if (typeof json.sid === "string" && json.sid) {
        const numSegments =
          typeof json.num_segments === "string"
            ? Number.parseInt(json.num_segments, 10)
            : typeof json.num_segments === "number"
              ? json.num_segments
              : undefined;
        const from =
          typeof json.from === "string" && json.from.trim() ? json.from.trim() : undefined;
        return {
          ok: true,
          sid: json.sid,
          status: typeof json.status === "string" ? json.status : "queued",
          numSegments: Number.isFinite(numSegments) ? numSegments : undefined,
          fromE164: from,
        };
      }
      return {
        ok: false,
        kind: "uncertain",
        message: "twilio_malformed_success",
      };
    }
    const message =
      (typeof json.message === "string" && json.message) ||
      (typeof json.error_message === "string" && json.error_message) ||
      `twilio_http_${status}`;
    const code = typeof json.code === "number" ? json.code : undefined;
    // Ambiguous 5xx — provider may have accepted; treat as uncertain.
    if (status >= 500) {
      return { ok: false, kind: "uncertain", message };
    }
    return { ok: false, kind: "definitive", statusCode: status, code, message };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return { ok: false, kind: "uncertain", message: message || "twilio_uncertain" };
  }
}

export function loadTwilioPlatformConfig(env: NodeJS.ProcessEnv = process.env): {
  accountSid: string;
  authToken: string;
  messagingServiceSid: string | null;
  fromE164: string | null;
  webhookBaseUrl: string | null;
} {
  return {
    accountSid: (env.TWILIO_ACCOUNT_SID ?? "").trim(),
    authToken: (env.TWILIO_AUTH_TOKEN ?? "").trim(),
    messagingServiceSid: (env.TWILIO_MESSAGING_SERVICE_SID ?? "").trim() || null,
    fromE164: (env.TWILIO_SMS_FROM ?? "").trim() || null,
    webhookBaseUrl: (env.TWILIO_WEBHOOK_BASE_URL ?? "").trim() || null,
  };
}

/** Absolute status callback including internal message id for reconciliation. */
export function buildSmsStatusCallbackUrl(baseUrl: string, messageId: string): string {
  const root = baseUrl.replace(/\/$/, "");
  const url = new URL(`${root}/api/webhooks/twilio/sms-status`);
  url.searchParams.set("mid", messageId);
  return url.toString();
}

export function buildSmsInboundWebhookUrl(baseUrl: string): string {
  return `${baseUrl.replace(/\/$/, "")}/api/webhooks/twilio/sms`;
}
