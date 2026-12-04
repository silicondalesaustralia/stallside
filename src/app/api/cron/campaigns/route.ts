import { NextResponse } from "next/server";
import { processCampaignSendBatch } from "@/lib/grow/campaign-send";
import { processScheduledCampaigns } from "@/lib/communication/kickoff";
import { processScheduledSmsCampaigns } from "@/lib/sms/campaign-kickoff";
import {
  processSmsCampaignSendBatch,
  recoverSmsCampaignProcessing,
} from "@/lib/sms/campaign-send";

export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (secret) {
    const auth = request.headers.get("authorization");
    if (auth !== `Bearer ${secret}`) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
  } else if (process.env.NODE_ENV === "production") {
    return NextResponse.json({ error: "CRON_SECRET missing" }, { status: 500 });
  }

  const scheduled = await processScheduledCampaigns(5);
  const smsScheduled = await processScheduledSmsCampaigns(5);
  await recoverSmsCampaignProcessing(5);

  let total = 0;
  for (let i = 0; i < 10; i += 1) {
    const result = await processCampaignSendBatch();
    total += result.processed;
    if (!result.processed || result.finished) break;
  }

  let smsProcessed = 0;
  for (let i = 0; i < 10; i += 1) {
    const result = await processSmsCampaignSendBatch();
    smsProcessed += result.processed;
    if (!result.processed || result.finished) break;
  }

  return NextResponse.json({
    ok: true,
    processed: total,
    scheduled,
    smsScheduled,
    smsProcessed,
  });
}
