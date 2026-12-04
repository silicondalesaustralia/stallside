import { handleTwilioInboundSmsWebhook } from "@/lib/sms/webhook-inbound";

export const runtime = "nodejs";

export async function POST(req: Request) {
  const rawBody = await req.text();
  const signature = req.headers.get("x-twilio-signature");
  const result = await handleTwilioInboundSmsWebhook({
    rawBody,
    requestUrl: req.url,
    signature,
    forwardedProto: req.headers.get("x-forwarded-proto"),
    forwardedHost: req.headers.get("x-forwarded-host"),
  });
  return new Response(result.body, {
    status: result.status,
    headers: { "Content-Type": "text/xml; charset=utf-8" },
  });
}
