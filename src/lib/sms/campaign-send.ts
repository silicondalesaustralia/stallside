import { prisma } from "@/lib/prisma";
import { sendOwnerSmsDryRun } from "./send";
import { personalizeSmsBody, customerFirstName } from "./personalize";
import { assertCanSendSms } from "./consent";
import { getOwnerCustomer } from "./consent-db";
import { isPeerPlatformSuppressed } from "./suppression";
import { normalizeToE164 } from "./phone";
import { SMS_CAMPAIGN_BATCH } from "./campaign-kickoff";
import { isSmsSendingEnabled } from "./flags";
import { ownerIdHasProAccess } from "@/lib/owner-pro-access";

export type SmsCampaignBatchResult = {
  processed: number;
  finished: boolean;
  sent: number;
  failed: number;
  skipped: number;
};

/**
 * Process one bounded batch of PENDING practice recipients.
 * Rechecks consent + platform suppression before every simulated dispatch.
 * Idempotent per recipient via dryrun:campaign:{campaignId}:{customerId}.
 */
export async function processSmsCampaignSendBatch(opts?: {
  campaignId?: string;
  ownerId?: string;
  businessName?: string;
  batchSize?: number;
}): Promise<SmsCampaignBatchResult> {
  void isSmsSendingEnabled(); // live path stays off

  const batchSize = Math.min(Math.max(opts?.batchSize ?? SMS_CAMPAIGN_BATCH, 1), 100);

  const campaign = await prisma.smsCampaign.findFirst({
    where: {
      status: "PROCESSING",
      practiceMode: true,
      ...(opts?.campaignId ? { id: opts.campaignId } : {}),
      ...(opts?.ownerId ? { ownerId: opts.ownerId } : {}),
    },
    orderBy: { dispatchStartedAt: "asc" },
  });
  if (!campaign) {
    return { processed: 0, finished: true, sent: 0, failed: 0, skipped: 0 };
  }

  // Cancellation mid-flight
  if (campaign.cancelledAt) {
    await finalizeIfDone(campaign.id);
    return { processed: 0, finished: true, sent: 0, failed: 0, skipped: 0 };
  }

  const businessName =
    opts?.businessName ??
    (
      await prisma.owner.findFirst({
        where: { id: campaign.ownerId },
        select: { businessName: true },
      })
    )?.businessName ??
    "Vendl";

  const pending = await prisma.smsCampaignRecipient.findMany({
    where: { campaignId: campaign.id, status: "PENDING" },
    orderBy: { createdAt: "asc" },
    take: batchSize,
  });

  if (pending.length === 0) {
    await finalizeIfDone(campaign.id);
    return { processed: 0, finished: true, sent: 0, failed: 0, skipped: 0 };
  }

  const bodyTemplate = campaign.bodyTemplateSnapshot ?? campaign.body;
  const isPro = await ownerIdHasProAccess(campaign.ownerId);

  let sent = 0;
  let failed = 0;
  let skipped = 0;
  let actualCreditsDelta = 0;

  for (const row of pending) {
    // Abort if cancelled between recipients
    const fresh = await prisma.smsCampaign.findFirst({
      where: { id: campaign.id },
      select: { status: true, cancelledAt: true },
    });
    if (!fresh || fresh.status === "CANCELLED" || fresh.cancelledAt) {
      await prisma.smsCampaignRecipient.updateMany({
        where: { campaignId: campaign.id, status: "PENDING" },
        data: { status: "CANCELLED", skipReason: "campaign_cancelled" },
      });
      break;
    }

    const customer = await getOwnerCustomer(campaign.ownerId, row.customerId);
    if (!customer) {
      await markRecipient(row.id, {
        status: "SKIPPED",
        skipReason: "customer_not_found",
      });
      skipped += 1;
      continue;
    }

    const gate = assertCanSendSms(customer, "MARKETING");
    if (!gate.ok) {
      await markRecipient(row.id, {
        status: "SKIPPED",
        skipReason: gate.reason,
      });
      skipped += 1;
      continue;
    }

    if (await isPeerPlatformSuppressed(gate.toE164)) {
      await markRecipient(row.id, {
        status: "SKIPPED",
        skipReason: "platform_suppressed",
      });
      skipped += 1;
      continue;
    }

    // Phone changed / collision after snapshot — skip rather than text wrong number
    const currentE164 = normalizeToE164(customer.phone);
    if (!currentE164 || currentE164 !== row.toE164) {
      await markRecipient(row.id, {
        status: "SKIPPED",
        skipReason: "phone_changed",
      });
      skipped += 1;
      continue;
    }

    const firstName = customerFirstName(customer.name);
    const personalized = personalizeSmsBody(bodyTemplate, { firstName });
    const idempotencyKey = `dryrun:campaign:${campaign.id}:${row.customerId}`;

    const result = await sendOwnerSmsDryRun({
      ownerId: campaign.ownerId,
      customerId: row.customerId,
      body: personalized,
      purpose: "MARKETING",
      businessName,
      idempotencyKey,
      isPro,
      campaignId: campaign.id,
    });

    if (!result.ok) {
      await markRecipient(row.id, {
        status: result.reason === "opted_out" || result.reason === "no_marketing_consent"
          ? "SKIPPED"
          : "FAILED",
        skipReason: result.reason.startsWith("opt") || result.reason.includes("consent")
          ? result.reason
          : undefined,
        errorMessage: result.reason,
      });
      if (result.reason === "opted_out" || result.reason === "no_marketing_consent" || result.reason === "missing_phone") {
        skipped += 1;
      } else {
        failed += 1;
      }
      continue;
    }

    await markRecipient(row.id, {
      status: "SENT",
      messageId: result.messageId,
      actualSegments: result.segmentCount,
      sentAt: new Date(),
    });
    sent += 1;
    if (!result.replayed) actualCreditsDelta += result.segmentCount;
  }

  await prisma.smsCampaign.update({
    where: { id: campaign.id },
    data: {
      sentCount: { increment: sent },
      failedCount: { increment: failed },
      skippedCount: { increment: skipped },
      actualCredits: { increment: actualCreditsDelta },
    },
  });

  const remaining = await prisma.smsCampaignRecipient.count({
    where: { campaignId: campaign.id, status: "PENDING" },
  });
  const finished = remaining === 0;
  if (finished) await finalizeIfDone(campaign.id);

  return {
    processed: pending.length,
    finished,
    sent,
    failed,
    skipped,
  };
}

async function markRecipient(
  id: string,
  data: {
    status: "SENT" | "FAILED" | "SKIPPED" | "CANCELLED";
    skipReason?: string;
    errorMessage?: string;
    messageId?: string;
    actualSegments?: number;
    sentAt?: Date;
  },
) {
  await prisma.smsCampaignRecipient.update({
    where: { id },
    data,
  });
}

async function finalizeIfDone(campaignId: string) {
  const pending = await prisma.smsCampaignRecipient.count({
    where: { campaignId, status: "PENDING" },
  });
  if (pending > 0) return;

  const campaign = await prisma.smsCampaign.findFirst({
    where: { id: campaignId },
    select: { status: true, cancelledAt: true },
  });
  if (!campaign) return;
  if (campaign.status === "CANCELLED" || campaign.cancelledAt) return;

  await prisma.smsCampaign.updateMany({
    where: { id: campaignId, status: "PROCESSING" },
    data: { status: "COMPLETED", completedAt: new Date() },
  });
}

/** Recover PROCESSING campaigns that still have PENDING rows (safe to re-batch). */
export async function recoverSmsCampaignProcessing(limit = 5): Promise<number> {
  const stuck = await prisma.smsCampaign.findMany({
    where: {
      status: "PROCESSING",
      practiceMode: true,
      cancelledAt: null,
      recipients: { some: { status: "PENDING" } },
    },
    orderBy: { dispatchStartedAt: "asc" },
    take: limit,
    select: { id: true, ownerId: true },
  });
  let n = 0;
  for (const row of stuck) {
    const result = await processSmsCampaignSendBatch({
      campaignId: row.id,
      ownerId: row.ownerId,
    });
    if (result.processed) n += 1;
  }
  return n;
}
