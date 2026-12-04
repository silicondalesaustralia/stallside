import { randomUUID } from "crypto";
import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { estimateSmsCampaignCredits } from "./campaign-audience";
import { isSmsSendingEnabled } from "./flags";

export const SMS_CAMPAIGN_BATCH = 25;
const STALE_PREPARING_MS = 15 * 60_000;

type KickoffResult =
  | { ok: true; status: string }
  | { ok: false; error: string; needsReconfirm?: boolean; newEstimate?: number };

async function insertRecipientSnapshot(
  campaignId: string,
  estimate: Awaited<ReturnType<typeof estimateSmsCampaignCredits>>,
): Promise<number> {
  await prisma.smsCampaignRecipient.deleteMany({ where: { campaignId } });
  const rows = estimate.recipients.map((r) => ({
    campaignId,
    customerId: r.customerId,
    toE164: r.toE164,
    firstName: r.firstName,
    status: "PENDING" as const,
    estimatedSegments: estimate.perRecipientSegments.get(r.customerId) ?? 1,
  }));
  let inserted = 0;
  for (let i = 0; i < rows.length; i += 200) {
    const chunk = rows.slice(i, i + 200);
    const result = await prisma.smsCampaignRecipient.createMany({
      data: chunk,
      skipDuplicates: true,
    });
    inserted += result.count;
  }
  return inserted;
}

/**
 * Approve + immutable snapshot, then SCHEDULED or PROCESSING.
 * Never dispatches until snapshotReadyAt is set. Never connects to live Twilio.
 */
export async function kickoffSmsCampaignPractice(input: {
  ownerId: string;
  campaignId: string;
  businessName: string;
  confirmedCredits: number;
  sendNow?: boolean;
  /** Explicit reconfirmation of a raised estimate (clears reconfirmRequired). */
  reconfirm?: boolean;
}): Promise<KickoffResult> {
  void isSmsSendingEnabled();

  const campaign = await prisma.smsCampaign.findFirst({
    where: { id: input.campaignId, ownerId: input.ownerId },
  });
  if (!campaign) return { ok: false, error: "Campaign not found." };
  if (!campaign.practiceMode) {
    return { ok: false, error: "Live SMS campaigns aren’t enabled yet." };
  }
  if (
    campaign.status !== "DRAFT" &&
    campaign.status !== "SCHEDULED" &&
    campaign.status !== "PREPARING"
  ) {
    return { ok: false, error: "This campaign can’t be started in its current state." };
  }
  if (!campaign.body.trim()) return { ok: false, error: "Write a message first." };

  const isApprovedScheduled =
    campaign.status === "SCHEDULED" &&
    Boolean(campaign.approvedAt) &&
    campaign.approvedCreditEstimate != null &&
    Boolean(campaign.bodyTemplateSnapshot) &&
    Boolean(campaign.businessNameSnapshot) &&
    Boolean(campaign.snapshotReadyAt);

  // Explicit sendNow wins; otherwise due schedules auto-run; null schedule ⇒ send now only when not forced false.
  const sendNow =
    input.sendNow === true
      ? true
      : input.sendNow === false
        ? false
        : !campaign.scheduledAt || campaign.scheduledAt <= new Date();

  // Due scheduled with approval: promote using frozen snapshot (no audience rebuild).
  if (isApprovedScheduled && sendNow) {
    if (campaign.reconfirmRequired && !input.reconfirm) {
      return {
        ok: false,
        error: "This scheduled campaign needs reconfirmation before it can run.",
        needsReconfirm: true,
        newEstimate: campaign.estimatedCredits,
      };
    }

    // Re-estimate against approved body/business — if ceiling exceeded, require reconfirm.
    const estimate = await estimateSmsCampaignCredits({
      ownerId: input.ownerId,
      bodyTemplate: campaign.bodyTemplateSnapshot!,
      businessName: campaign.businessNameSnapshot!,
      audienceType: campaign.audienceType,
      audienceRefId: campaign.audienceRefId,
      audienceCustomerIds: campaign.audienceCustomerIds,
    });
    if (estimate.estimatedCredits > (campaign.approvedCreditEstimate ?? 0)) {
      await prisma.smsCampaign.update({
        where: { id: campaign.id },
        data: {
          estimatedCredits: estimate.estimatedCredits,
          reconfirmRequired: true,
        },
      });
      if (!input.reconfirm) {
        return {
          ok: false,
          error: `Credit estimate rose to ${estimate.estimatedCredits} (approved ${campaign.approvedCreditEstimate}). Reconfirm to continue.`,
          needsReconfirm: true,
          newEstimate: estimate.estimatedCredits,
        };
      }
      await prisma.smsCampaign.update({
        where: { id: campaign.id },
        data: {
          approvedCreditEstimate: estimate.estimatedCredits,
          reconfirmRequired: false,
        },
      });
    }

    const dispatchToken = randomUUID();
    const claimed = await prisma.smsCampaign.updateMany({
      where: {
        id: campaign.id,
        ownerId: input.ownerId,
        status: "SCHEDULED",
        snapshotReadyAt: { not: null },
        dispatchToken: null,
      },
      data: {
        status: "PROCESSING",
        dispatchToken,
        dispatchStartedAt: new Date(),
      },
    });
    if (claimed.count !== 1) {
      return { ok: false, error: "This campaign is already processing or was claimed." };
    }

    const { processSmsCampaignSendBatch } = await import("./campaign-send");
    for (let i = 0; i < 8; i += 1) {
      const result = await processSmsCampaignSendBatch({
        campaignId: campaign.id,
        ownerId: input.ownerId,
        businessName: campaign.businessNameSnapshot!,
      });
      if (!result.processed || result.finished) break;
    }
    revalidateSmsCampaignPaths(campaign.id);
    const fresh = await prisma.smsCampaign.findFirst({
      where: { id: campaign.id },
      select: { status: true },
    });
    return { ok: true, status: fresh?.status ?? "PROCESSING" };
  }

  if (campaign.status === "SCHEDULED" && sendNow && !isApprovedScheduled) {
    return { ok: false, error: "Scheduled campaign has no valid approval snapshot." };
  }

  const bodyForEstimate = campaign.body;
  const businessForEstimate = input.businessName;

  const estimate = await estimateSmsCampaignCredits({
    ownerId: input.ownerId,
    bodyTemplate: bodyForEstimate,
    businessName: businessForEstimate,
    audienceType: campaign.audienceType,
    audienceRefId: campaign.audienceRefId,
    audienceCustomerIds: campaign.audienceCustomerIds,
  });

  if (estimate.recipientCount === 0) {
    return { ok: false, error: "No eligible marketing recipients for this audience." };
  }

  const existingApproval = campaign.approvedCreditEstimate;
  if (existingApproval != null && estimate.estimatedCredits > existingApproval) {
    await prisma.smsCampaign.update({
      where: { id: campaign.id },
      data: {
        estimatedCredits: estimate.estimatedCredits,
        recipientCount: estimate.recipientCount,
        reconfirmRequired: true,
      },
    });
    if (!input.reconfirm) {
      return {
        ok: false,
        error: `Credit estimate rose to ${estimate.estimatedCredits} (approved ${existingApproval}). Reconfirm to continue.`,
        needsReconfirm: true,
        newEstimate: estimate.estimatedCredits,
      };
    }
  }

  if (input.confirmedCredits < estimate.estimatedCredits && !input.reconfirm) {
    await prisma.smsCampaign.update({
      where: { id: campaign.id },
      data: {
        estimatedCredits: estimate.estimatedCredits,
        recipientCount: estimate.recipientCount,
      },
    });
    return {
      ok: false,
      error: `Confirm ${estimate.estimatedCredits} practice credits to continue.`,
      needsReconfirm: true,
      newEstimate: estimate.estimatedCredits,
    };
  }

  const creditCeiling = input.reconfirm
    ? estimate.estimatedCredits
    : existingApproval != null
      ? Math.max(existingApproval, estimate.estimatedCredits)
      : estimate.estimatedCredits;

  const dispatchToken = randomUUID();
  const claimed = await prisma.smsCampaign.updateMany({
    where: {
      id: campaign.id,
      ownerId: input.ownerId,
      status: { in: ["DRAFT", "SCHEDULED", "PREPARING"] },
      OR: [{ dispatchToken: null }, { status: "PREPARING" }],
    },
    data: {
      status: "PREPARING",
      dispatchToken,
      dispatchStartedAt: new Date(),
      estimatedCredits: estimate.estimatedCredits,
      recipientCount: estimate.recipientCount,
      snapshotReadyAt: null,
      reconfirmRequired: false,
    },
  });
  if (claimed.count !== 1) {
    return { ok: false, error: "This campaign is already preparing or was claimed." };
  }

  try {
    const inserted = await insertRecipientSnapshot(campaign.id, estimate);
    const expected = estimate.recipientCount;
    if (inserted < expected) {
      return {
        ok: false,
        error: `Snapshot incomplete (${inserted}/${expected}). Retry preparation.`,
      };
    }

    // Verify count matches before marking ready — prevents partial dispatch.
    const counted = await prisma.smsCampaignRecipient.count({
      where: { campaignId: campaign.id },
    });
    if (counted < expected) {
      return {
        ok: false,
        error: `Snapshot verify failed (${counted}/${expected}). Retry preparation.`,
      };
    }

    if (!sendNow) {
      await prisma.smsCampaign.update({
        where: { id: campaign.id },
        data: {
          status: "SCHEDULED",
          approvedAt: new Date(),
          approvedCreditEstimate: creditCeiling,
          estimatedCredits: estimate.estimatedCredits,
          recipientCount: estimate.recipientCount,
          bodyTemplateSnapshot: bodyForEstimate,
          businessNameSnapshot: businessForEstimate,
          snapshotReadyAt: new Date(),
          dispatchToken: null,
          dispatchStartedAt: null,
          reconfirmRequired: false,
          sentCount: 0,
          failedCount: 0,
          skippedCount: 0,
          actualCredits: 0,
        },
      });
      revalidateSmsCampaignPaths(campaign.id);
      return { ok: true, status: "SCHEDULED" };
    }

    const promoted = await prisma.smsCampaign.updateMany({
      where: {
        id: campaign.id,
        status: "PREPARING",
        dispatchToken,
      },
      data: {
        status: "PROCESSING",
        approvedAt: new Date(),
        approvedCreditEstimate: creditCeiling,
        estimatedCredits: estimate.estimatedCredits,
        recipientCount: estimate.recipientCount,
        bodyTemplateSnapshot: bodyForEstimate,
        businessNameSnapshot: businessForEstimate,
        snapshotReadyAt: new Date(),
        sentCount: 0,
        failedCount: 0,
        skippedCount: 0,
        actualCredits: 0,
        reconfirmRequired: false,
      },
    });
    if (promoted.count !== 1) {
      return { ok: false, error: "Could not promote prepared campaign to processing." };
    }
  } catch (err) {
    console.error("[sms-campaign] preparation failed", campaign.id, err);
    return { ok: false, error: "Campaign preparation failed. Retry when ready." };
  }

  const { processSmsCampaignSendBatch } = await import("./campaign-send");
  for (let i = 0; i < 8; i += 1) {
    const result = await processSmsCampaignSendBatch({
      campaignId: campaign.id,
      ownerId: input.ownerId,
      businessName: businessForEstimate,
    });
    if (!result.processed || result.finished) break;
  }

  revalidateSmsCampaignPaths(campaign.id);
  const fresh = await prisma.smsCampaign.findFirst({
    where: { id: campaign.id },
    select: { status: true },
  });
  return { ok: true, status: fresh?.status ?? "PROCESSING" };
}

export async function processScheduledSmsCampaigns(
  limit = 5,
  opts?: {
    businessNameResolver?: (ownerId: string) => Promise<string>;
    ownerAllowed?: (ownerId: string) => Promise<boolean>;
  },
): Promise<number> {
  const due = await prisma.smsCampaign.findMany({
    where: {
      status: "SCHEDULED",
      practiceMode: true,
      scheduledAt: { lte: new Date() },
      hiddenAt: null,
      reconfirmRequired: false,
      approvedAt: { not: null },
      approvedCreditEstimate: { not: null },
      bodyTemplateSnapshot: { not: null },
      businessNameSnapshot: { not: null },
      snapshotReadyAt: { not: null },
    },
    orderBy: { scheduledAt: "asc" },
    take: limit,
    select: {
      id: true,
      ownerId: true,
      approvedCreditEstimate: true,
      businessNameSnapshot: true,
    },
  });

  let started = 0;
  for (const row of due) {
    if (opts?.ownerAllowed && !(await opts.ownerAllowed(row.ownerId))) continue;
    if (row.approvedCreditEstimate == null) continue;
    const businessName = row.businessNameSnapshot ?? "Vendl";
    const result = await kickoffSmsCampaignPractice({
      ownerId: row.ownerId,
      campaignId: row.id,
      businessName,
      confirmedCredits: row.approvedCreditEstimate,
      sendNow: true,
    });
    if (result.ok) started += 1;
    else console.warn("[sms-campaign] scheduled kickoff skipped", row.id, result.error);
  }
  return started;
}

export async function recoverSmsCampaignPreparing(limit = 5): Promise<number> {
  const stuck = await prisma.smsCampaign.findMany({
    where: { status: "PREPARING", practiceMode: true, cancelledAt: null },
    orderBy: { dispatchStartedAt: "asc" },
    take: limit,
  });
  let n = 0;
  for (const row of stuck) {
    const started = row.dispatchStartedAt?.getTime() ?? 0;
    if (Date.now() - started > STALE_PREPARING_MS) {
      await prisma.smsCampaign.updateMany({
        where: { id: row.id, status: "PREPARING" },
        data: {
          status: "DRAFT",
          dispatchToken: null,
          dispatchStartedAt: null,
          snapshotReadyAt: null,
        },
      });
      n += 1;
      continue;
    }
    const count = await prisma.smsCampaignRecipient.count({
      where: { campaignId: row.id },
    });
    if (count > 0 && row.recipientCount > 0 && count >= row.recipientCount) {
      await prisma.smsCampaign.updateMany({
        where: { id: row.id, status: "PREPARING", snapshotReadyAt: null },
        data: {
          status: "PROCESSING",
          snapshotReadyAt: new Date(),
          bodyTemplateSnapshot: row.bodyTemplateSnapshot ?? row.body,
          businessNameSnapshot: row.businessNameSnapshot ?? undefined,
        },
      });
      n += 1;
    }
  }
  return n;
}

function revalidateSmsCampaignPaths(campaignId: string) {
  try {
    revalidatePath("/dashboard/communication");
    revalidatePath(`/dashboard/communication/sms-campaigns/${campaignId}`);
  } catch {
    // Outside Next request (tests) — skip.
  }
}
