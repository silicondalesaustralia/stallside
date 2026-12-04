import { randomUUID } from "crypto";
import { prisma } from "@/lib/prisma";
import { sendOwnerSmsDryRun } from "./send";
import { personalizeSmsBody } from "./personalize";
import { assertCanSendSms } from "./consent";
import { getOwnerCustomer } from "./consent-db";
import { isPeerPlatformSuppressed } from "./suppression";
import { normalizeToE164 } from "./phone";
import { SMS_CAMPAIGN_BATCH } from "./campaign-kickoff";
import { isSmsSendingEnabled } from "./flags";
import { ownerIdHasProAccess } from "@/lib/owner-pro-access";
import { composeFinalSmsBody } from "./body";
import { analyzeSmsBody } from "./segments";

export type SmsCampaignBatchResult = {
  processed: number;
  finished: boolean;
  sent: number;
  failed: number;
  skipped: number;
};

const STALE_CLAIM_MS = 10 * 60_000;

async function claimPendingRecipients(
  campaignId: string,
  batchSize: number,
): Promise<Array<{ id: string; customerId: string; toE164: string; firstName: string | null; estimatedSegments: number; claimToken: string }>> {
  const claimToken = randomUUID();
  const claimed: Array<{
    id: string;
    customerId: string;
    toE164: string;
    firstName: string | null;
    estimatedSegments: number;
    claimToken: string;
  }> = [];

  // Exclusive claim via conditional PENDING → SENDING (no double-claim).
  for (let i = 0; i < batchSize; i += 1) {
    const next = await prisma.smsCampaignRecipient.findFirst({
      where: { campaignId, status: "PENDING" },
      orderBy: { createdAt: "asc" },
      select: { id: true },
    });
    if (!next) break;

    const updated = await prisma.smsCampaignRecipient.updateMany({
      where: { id: next.id, status: "PENDING" },
      data: {
        status: "SENDING",
        claimToken,
        claimedAt: new Date(),
      },
    });
    if (updated.count !== 1) continue;

    const row = await prisma.smsCampaignRecipient.findFirst({
      where: { id: next.id, status: "SENDING", claimToken },
      select: {
        id: true,
        customerId: true,
        toE164: true,
        firstName: true,
        estimatedSegments: true,
      },
    });
    if (row) claimed.push({ ...row, claimToken });
  }
  return claimed;
}

async function completeClaimed(
  id: string,
  claimToken: string,
  data: {
    status: "SENT" | "FAILED" | "SKIPPED" | "CANCELLED";
    skipReason?: string;
    errorMessage?: string;
    messageId?: string;
    actualSegments?: number;
    sentAt?: Date;
  },
): Promise<boolean> {
  const res = await prisma.smsCampaignRecipient.updateMany({
    where: { id, status: "SENDING", claimToken },
    data: {
      ...data,
      claimToken: null,
    },
  });
  return res.count === 1;
}

/** Recompute aggregate counters from authoritative recipient rows. */
export async function reconcileSmsCampaignCounters(campaignId: string): Promise<void> {
  const [sent, failed, skipped, credits] = await Promise.all([
    prisma.smsCampaignRecipient.count({ where: { campaignId, status: "SENT" } }),
    prisma.smsCampaignRecipient.count({ where: { campaignId, status: "FAILED" } }),
    prisma.smsCampaignRecipient.count({ where: { campaignId, status: "SKIPPED" } }),
    prisma.smsCampaignRecipient.aggregate({
      where: { campaignId, status: "SENT" },
      _sum: { actualSegments: true },
    }),
  ]);
  await prisma.smsCampaign.update({
    where: { id: campaignId },
    data: {
      sentCount: sent,
      failedCount: failed,
      skippedCount: skipped,
      actualCredits: credits._sum.actualSegments ?? 0,
    },
  });
}

/**
 * Process one bounded batch of PENDING practice recipients with exclusive claims.
 * Uses snapshotted firstName + businessNameSnapshot. Rechecks consent/suppression.
 */
export async function processSmsCampaignSendBatch(opts?: {
  campaignId?: string;
  ownerId?: string;
  businessName?: string;
  batchSize?: number;
}): Promise<SmsCampaignBatchResult> {
  void isSmsSendingEnabled();

  const batchSize = Math.min(Math.max(opts?.batchSize ?? SMS_CAMPAIGN_BATCH, 1), 100);

  const campaign = await prisma.smsCampaign.findFirst({
    where: {
      status: "PROCESSING",
      practiceMode: true,
      snapshotReadyAt: { not: null },
      ...(opts?.campaignId ? { id: opts.campaignId } : {}),
      ...(opts?.ownerId ? { ownerId: opts.ownerId } : {}),
    },
    orderBy: { dispatchStartedAt: "asc" },
  });
  if (!campaign) {
    return { processed: 0, finished: true, sent: 0, failed: 0, skipped: 0 };
  }

  if (campaign.cancelledAt || campaign.status === "CANCELLED") {
    await prisma.smsCampaignRecipient.updateMany({
      where: { campaignId: campaign.id, status: { in: ["PENDING", "SENDING"] } },
      data: { status: "CANCELLED", skipReason: "campaign_cancelled", claimToken: null },
    });
    await finalizeIfDone(campaign.id);
    return { processed: 0, finished: true, sent: 0, failed: 0, skipped: 0 };
  }

  if (!campaign.snapshotReadyAt || !campaign.bodyTemplateSnapshot || !campaign.businessNameSnapshot) {
    return { processed: 0, finished: false, sent: 0, failed: 0, skipped: 0 };
  }

  const businessName = campaign.businessNameSnapshot;
  const bodyTemplate = campaign.bodyTemplateSnapshot;
  const creditCeiling = campaign.approvedCreditEstimate;
  const isPro = await ownerIdHasProAccess(campaign.ownerId);

  // Recover stale SENDING claims before taking new ones.
  await prisma.smsCampaignRecipient.updateMany({
    where: {
      campaignId: campaign.id,
      status: "SENDING",
      claimedAt: { lt: new Date(Date.now() - STALE_CLAIM_MS) },
      messageId: null,
    },
    data: { status: "PENDING", claimToken: null, claimedAt: null },
  });

  const claimed = await claimPendingRecipients(campaign.id, batchSize);
  if (claimed.length === 0) {
    await reconcileSmsCampaignCounters(campaign.id);
    await finalizeIfDone(campaign.id);
    return { processed: 0, finished: true, sent: 0, failed: 0, skipped: 0 };
  }

  let sent = 0;
  let failed = 0;
  let skipped = 0;

  for (const row of claimed) {
    const fresh = await prisma.smsCampaign.findFirst({
      where: { id: campaign.id },
      select: { status: true, cancelledAt: true, actualCredits: true, approvedCreditEstimate: true },
    });
    if (!fresh || fresh.status === "CANCELLED" || fresh.cancelledAt) {
      await completeClaimed(row.id, row.claimToken, {
        status: "CANCELLED",
        skipReason: "campaign_cancelled",
      });
      continue;
    }

    const customer = await getOwnerCustomer(campaign.ownerId, row.customerId);
    if (!customer) {
      if (await completeClaimed(row.id, row.claimToken, { status: "SKIPPED", skipReason: "customer_not_found" })) {
        skipped += 1;
      }
      continue;
    }

    const gate = assertCanSendSms(customer, "MARKETING");
    if (!gate.ok) {
      if (await completeClaimed(row.id, row.claimToken, { status: "SKIPPED", skipReason: gate.reason })) {
        skipped += 1;
      }
      continue;
    }

    if (await isPeerPlatformSuppressed(gate.toE164)) {
      if (
        await completeClaimed(row.id, row.claimToken, {
          status: "SKIPPED",
          skipReason: "platform_suppressed",
        })
      ) {
        skipped += 1;
      }
      continue;
    }

    const currentE164 = normalizeToE164(customer.phone);
    if (!currentE164 || currentE164 !== row.toE164) {
      if (await completeClaimed(row.id, row.claimToken, { status: "SKIPPED", skipReason: "phone_changed" })) {
        skipped += 1;
      }
      continue;
    }

    // Use snapshotted firstName — not live customer.name
    const firstName = row.firstName?.trim() || "there";
    const personalized = personalizeSmsBody(bodyTemplate, { firstName });
    const finalBody = composeFinalSmsBody({
      purpose: "MARKETING",
      body: personalized,
      businessName,
    });
    const segmentCount = Math.max(1, analyzeSmsBody(finalBody).segmentCount);

    // Enforce approved credit ceiling without silent overrun.
    const spent = fresh.actualCredits ?? 0;
    if (creditCeiling != null && spent + segmentCount > creditCeiling) {
      if (
        await completeClaimed(row.id, row.claimToken, {
          status: "SKIPPED",
          skipReason: "credit_ceiling",
          errorMessage: `Would exceed approved ${creditCeiling} practice credits`,
        })
      ) {
        skipped += 1;
      }
      continue;
    }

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
      const skip =
        result.reason === "opted_out" ||
        result.reason === "no_marketing_consent" ||
        result.reason === "missing_phone";
      const ok = await completeClaimed(row.id, row.claimToken, {
        status: skip ? "SKIPPED" : "FAILED",
        skipReason: skip ? result.reason : undefined,
        errorMessage: result.reason,
      });
      if (ok) {
        if (skip) skipped += 1;
        else failed += 1;
      }
      continue;
    }

    // Recoverability: message may exist before recipient completion — conditional claim finish.
    const ok = await completeClaimed(row.id, row.claimToken, {
      status: "SENT",
      messageId: result.messageId,
      actualSegments: result.segmentCount,
      sentAt: new Date(),
    });
    if (ok) sent += 1;
  }

  await reconcileSmsCampaignCounters(campaign.id);

  const remaining = await prisma.smsCampaignRecipient.count({
    where: { campaignId: campaign.id, status: { in: ["PENDING", "SENDING"] } },
  });
  const finished = remaining === 0;
  if (finished) await finalizeIfDone(campaign.id);

  return {
    processed: claimed.length,
    finished,
    sent,
    failed,
    skipped,
  };
}

async function finalizeIfDone(campaignId: string) {
  const remaining = await prisma.smsCampaignRecipient.count({
    where: { campaignId, status: { in: ["PENDING", "SENDING"] } },
  });
  if (remaining > 0) return;

  const campaign = await prisma.smsCampaign.findFirst({
    where: { id: campaignId },
    select: { status: true, cancelledAt: true },
  });
  if (!campaign) return;
  if (campaign.status === "CANCELLED" || campaign.cancelledAt) return;

  await reconcileSmsCampaignCounters(campaignId);
  await prisma.smsCampaign.updateMany({
    where: { id: campaignId, status: "PROCESSING" },
    data: { status: "COMPLETED", completedAt: new Date() },
  });
}

export async function recoverSmsCampaignProcessing(limit = 5): Promise<number> {
  // Reset stale claims then process.
  await prisma.smsCampaignRecipient.updateMany({
    where: {
      status: "SENDING",
      claimedAt: { lt: new Date(Date.now() - STALE_CLAIM_MS) },
      messageId: null,
      campaign: { status: "PROCESSING", cancelledAt: null },
    },
    data: { status: "PENDING", claimToken: null, claimedAt: null },
  });

  // Orphan messages: if DRY_RUN message exists for claim key but recipient still SENDING/PENDING
  const stuck = await prisma.smsCampaign.findMany({
    where: {
      status: "PROCESSING",
      practiceMode: true,
      cancelledAt: null,
      snapshotReadyAt: { not: null },
      recipients: { some: { status: { in: ["PENDING", "SENDING"] } } },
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
