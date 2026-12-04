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
): Promise<
  Array<{
    id: string;
    customerId: string;
    toE164: string;
    firstName: string | null;
    estimatedSegments: number;
    claimToken: string;
  }>
> {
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
 * Atomically reserve practice credits against the approved ceiling.
 * Safe under concurrent batches — losers skip with credit_ceiling.
 */
async function tryReserveApprovedCredits(
  campaignId: string,
  segments: number,
  ceiling: number | null,
): Promise<boolean> {
  if (ceiling == null) {
    await prisma.smsCampaign.update({
      where: { id: campaignId },
      data: { actualCredits: { increment: segments } },
    });
    return true;
  }
  const updated = await prisma.$executeRaw`
    UPDATE "SmsCampaign"
    SET "actualCredits" = "actualCredits" + ${segments}
    WHERE id = ${campaignId}
      AND status = 'PROCESSING'
      AND "cancelledAt" IS NULL
      AND "actualCredits" + ${segments} <= ${ceiling}
  `;
  return Number(updated) === 1;
}

async function releaseReservedCredits(campaignId: string, segments: number): Promise<void> {
  await prisma.$executeRaw`
    UPDATE "SmsCampaign"
    SET "actualCredits" = GREATEST(0, "actualCredits" - ${segments})
    WHERE id = ${campaignId}
  `;
}

async function findExistingPracticeMessage(ownerId: string, idempotencyKey: string) {
  return prisma.smsMessage.findFirst({
    where: { ownerId, idempotencyKey },
    select: { id: true, segmentCount: true },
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
  ownerAllowed?: (ownerId: string) => Promise<boolean>;
}): Promise<SmsCampaignBatchResult> {
  void isSmsSendingEnabled();

  const batchSize = Math.min(Math.max(opts?.batchSize ?? SMS_CAMPAIGN_BATCH, 1), 100);

  const candidates = await prisma.smsCampaign.findMany({
    where: {
      status: "PROCESSING",
      practiceMode: true,
      snapshotReadyAt: { not: null },
      cancelledAt: null,
      ...(opts?.campaignId ? { id: opts.campaignId } : {}),
      ...(opts?.ownerId ? { ownerId: opts.ownerId } : {}),
    },
    orderBy: { dispatchStartedAt: "asc" },
    take: 25,
  });

  let campaign = null as (typeof candidates)[number] | null;
  for (const row of candidates) {
    if (opts?.ownerAllowed && !(await opts.ownerAllowed(row.ownerId))) continue;
    campaign = row;
    break;
  }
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

  // Recover stale SENDING claims that never produced a message.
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
    const idempotencyKey = `dryrun:campaign:${campaign.id}:${row.customerId}`;

    // P1: recover existing idempotent practice message BEFORE consent/cancel decisions.
    const existing = await findExistingPracticeMessage(campaign.ownerId, idempotencyKey);
    if (existing) {
      if (
        await completeClaimed(row.id, row.claimToken, {
          status: "SENT",
          messageId: existing.id,
          actualSegments: existing.segmentCount,
          sentAt: new Date(),
        })
      ) {
        sent += 1;
      }
      continue;
    }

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

    // Enforce approved credit ceiling under concurrency via atomic reservation.
    const reserved = await tryReserveApprovedCredits(campaign.id, segmentCount, creditCeiling);
    if (!reserved) {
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
      await releaseReservedCredits(campaign.id, segmentCount);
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
    else {
      // Claim stolen/cancelled after message creation — keep message; release provisional reserve;
      // reconcile will set actualCredits from SENT rows only.
      await releaseReservedCredits(campaign.id, segmentCount);
    }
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

export async function recoverSmsCampaignProcessing(
  limit = 5,
  opts?: { ownerAllowed?: (ownerId: string) => Promise<boolean> },
): Promise<number> {
  // Reset stale claims that never linked a message, then process.
  await prisma.smsCampaignRecipient.updateMany({
    where: {
      status: "SENDING",
      claimedAt: { lt: new Date(Date.now() - STALE_CLAIM_MS) },
      messageId: null,
      campaign: { status: "PROCESSING", cancelledAt: null },
    },
    data: { status: "PENDING", claimToken: null, claimedAt: null },
  });

  const stuck = await prisma.smsCampaign.findMany({
    where: {
      status: "PROCESSING",
      practiceMode: true,
      cancelledAt: null,
      snapshotReadyAt: { not: null },
      recipients: { some: { status: { in: ["PENDING", "SENDING"] } } },
    },
    orderBy: { dispatchStartedAt: "asc" },
    take: Math.max(limit * 3, limit),
    select: { id: true, ownerId: true },
  });
  let n = 0;
  for (const row of stuck) {
    if (n >= limit) break;
    if (opts?.ownerAllowed && !(await opts.ownerAllowed(row.ownerId))) continue;
    const result = await processSmsCampaignSendBatch({
      campaignId: row.id,
      ownerId: row.ownerId,
      ownerAllowed: opts?.ownerAllowed,
    });
    if (result.processed) n += 1;
  }
  return n;
}
