import { NextResponse } from "next/server";
import { processCampaignSendBatch } from "@/lib/grow/campaign-send";
import { processScheduledCampaigns } from "@/lib/communication/kickoff";
import {
  processScheduledSmsCampaigns,
  recoverSmsCampaignPreparing,
} from "@/lib/sms/campaign-kickoff";
import { recoverSmsCampaignProcessing } from "@/lib/sms/campaign-send";
import {
  isSmsCampaignCronEnabled,
  isSmsCampaignCronOwnerAllowed,
  isSmsTransactionalCronEnabled,
} from "@/lib/sms/flags";
import { prisma } from "@/lib/prisma";
import { listOwnerStandSlugs } from "@/lib/sms/consent-db";

const SMS_CRON_BUDGET_MS = 20_000;
const SMS_BATCH_LOOPS = 5;
const SMS_SCHEDULE_LIMIT = 3;
const SMS_TX_BATCH_LOOPS = 5;

async function ownerAllowedForSmsCron(ownerId: string): Promise<boolean> {
  const owner = await prisma.owner.findFirst({
    where: { id: ownerId },
    select: { id: true, contactEmail: true, user: { select: { email: true } } },
  });
  if (!owner) return false;
  const standSlugs = await listOwnerStandSlugs(ownerId);
  return isSmsCampaignCronOwnerAllowed({
    ownerId: owner.id,
    contactEmail: owner.contactEmail,
    userEmail: owner.user?.email,
    standSlugs,
  });
}

async function runSmsCampaignCron(): Promise<{
  smsScheduled: number;
  smsProcessed: number;
  smsRecovered: number;
  smsError?: string;
}> {
  if (!isSmsCampaignCronEnabled()) {
    return { smsScheduled: 0, smsProcessed: 0, smsRecovered: 0 };
  }

  const started = Date.now();
  let smsScheduled = 0;
  let smsProcessed = 0;
  let smsRecovered = 0;

  // Allowlist on EVERY background SMS path — removing an owner stops further practice dispatch.
  smsRecovered += await recoverSmsCampaignPreparing(3, {
    ownerAllowed: ownerAllowedForSmsCron,
  });
  smsScheduled = await processScheduledSmsCampaigns(SMS_SCHEDULE_LIMIT, {
    ownerAllowed: ownerAllowedForSmsCron,
  });
  smsRecovered += await recoverSmsCampaignProcessing(3, {
    ownerAllowed: ownerAllowedForSmsCron,
  });

  for (let i = 0; i < SMS_BATCH_LOOPS; i += 1) {
    if (Date.now() - started > SMS_CRON_BUDGET_MS) break;
    const { processSmsCampaignSendBatch } = await import("@/lib/sms/campaign-send");
    const result = await processSmsCampaignSendBatch({
      ownerAllowed: ownerAllowedForSmsCron,
    });
    smsProcessed += result.processed;
    if (!result.processed || result.finished) break;
  }

  return { smsScheduled, smsProcessed, smsRecovered };
}

async function runSmsTransactionalCron(): Promise<{
  txProcessed: number;
  txSent: number;
}> {
  if (!isSmsTransactionalCronEnabled()) {
    return { txProcessed: 0, txSent: 0 };
  }
  const started = Date.now();
  let txProcessed = 0;
  let txSent = 0;
  const { processTransactionalSmsOutbox } = await import(
    "@/lib/sms/transactional-process"
  );
  const { ownerAllowedForTransactionalSms } = await import(
    "@/lib/sms/transactional-allowlist"
  );
  for (let i = 0; i < SMS_TX_BATCH_LOOPS; i += 1) {
    if (Date.now() - started > SMS_CRON_BUDGET_MS) break;
    const batch = await processTransactionalSmsOutbox({
      limit: 15,
      ownerAllowed: ownerAllowedForTransactionalSms,
    });
    txProcessed += batch.processed;
    txSent += batch.sent;
    if (!batch.processed) break;
  }
  return { txProcessed, txSent };
}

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

  // Email first — never gated by SMS.
  const scheduled = await processScheduledCampaigns(5);

  let total = 0;
  for (let i = 0; i < 10; i += 1) {
    const result = await processCampaignSendBatch();
    total += result.processed;
    if (!result.processed || result.finished) break;
  }

  let smsScheduled = 0;
  let smsProcessed = 0;
  let smsRecovered = 0;
  let smsError: string | undefined;
  try {
    const sms = await runSmsCampaignCron();
    smsScheduled = sms.smsScheduled;
    smsProcessed = sms.smsProcessed;
    smsRecovered = sms.smsRecovered;
  } catch (err) {
    smsError = err instanceof Error ? err.message : "sms_cron_failed";
    console.error("[cron/campaigns] SMS processing failed; Email unaffected", err);
  }

  let txProcessed = 0;
  let txSent = 0;
  let txError: string | undefined;
  try {
    const tx = await runSmsTransactionalCron();
    txProcessed = tx.txProcessed;
    txSent = tx.txSent;
  } catch (err) {
    txError = err instanceof Error ? err.message : "sms_tx_cron_failed";
    console.error(
      "[cron/campaigns] SMS transactional processing failed; Email unaffected",
      err,
    );
  }

  return NextResponse.json({
    ok: true,
    processed: total,
    scheduled,
    smsScheduled,
    smsProcessed,
    smsRecovered,
    smsCronEnabled: isSmsCampaignCronEnabled(),
    txProcessed,
    txSent,
    smsTransactionalCronEnabled: isSmsTransactionalCronEnabled(),
    ...(smsError ? { smsError } : {}),
    ...(txError ? { txError } : {}),
  });
}
