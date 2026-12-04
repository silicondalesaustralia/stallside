import { handleTwilioSmsStatusWebhook } from "@/lib/sms/webhook-status";

export const runtime = "nodejs";

export async function POST(req: Request) {
  const rawBody = await req.text();
  const signature = req.headers.get("x-twilio-signature");
  const result = await handleTwilioSmsStatusWebhook({
    rawBody,
    requestUrl: req.url,
    signature,
    forwardedProto: req.headers.get("x-forwarded-proto"),
    forwardedHost: req.headers.get("x-forwarded-host"),
  });
  return new Response(result.body, {
    status: result.status,
    headers: { "Content-Type": "text/plain; charset=utf-8" },
  });
}
