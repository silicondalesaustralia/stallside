import { randomUUID } from "crypto";
import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { estimateSmsCampaignCredits } from "./campaign-audience";
import { isSmsSendingEnabled } from "./flags";

export const SMS_CAMPAIGN_BATCH = 25;

/**
 * Approve + snapshot recipients, then transition to PROCESSING (or SCHEDULED).
 * Never connects to live Twilio. Practice dry-run only.
 */
export async function kickoffSmsCampaignPractice(input: {
  ownerId: string;
  campaignId: string;
  businessName: string;
  /** Confirmed practice credit estimate from the UI. */
  confirmedCredits: number;
  /** When true, ignore schedule and start now. */
  sendNow?: boolean;
}): Promise<{ ok: true; status: string } | { ok: false; error: string; needsReconfirm?: boolean; newEstimate?: number }> {
  // Absolute guard — campaigns never call live Twilio in Phase 4.
  void isSmsSendingEnabled();

  const campaign = await prisma.smsCampaign.findFirst({
    where: { id: input.campaignId, ownerId: input.ownerId },
  });
  if (!campaign) return { ok: false, error: "Campaign not found." };
  if (!campaign.practiceMode) {
    return { ok: false, error: "Live SMS campaigns aren’t enabled yet." };
  }
  if (campaign.status !== "DRAFT" && campaign.status !== "SCHEDULED") {
    return { ok: false, error: "This campaign can’t be started in its current state." };
  }
  if (!campaign.body.trim()) return { ok: false, error: "Write a message first." };

  const estimate = await estimateSmsCampaignCredits({
    ownerId: input.ownerId,
    bodyTemplate: campaign.body,
    businessName: input.businessName,
    audienceType: campaign.audienceType,
    audienceRefId: campaign.audienceRefId,
    audienceCustomerIds: campaign.audienceCustomerIds,
  });

  if (estimate.recipientCount === 0) {
    return { ok: false, error: "No eligible marketing recipients for this audience." };
  }

  // Require reconfirmation if estimate rose above what the seller approved.
  if (
    campaign.approvedCreditEstimate != null &&
    estimate.estimatedCredits > campaign.approvedCreditEstimate
  ) {
    await prisma.smsCampaign.update({
      where: { id: campaign.id },
      data: {
        estimatedCredits: estimate.estimatedCredits,
        recipientCount: estimate.recipientCount,
        approvedAt: null,
        approvedCreditEstimate: null,
      },
    });
    return {
      ok: false,
      error: `Credit estimate rose to ${estimate.estimatedCredits}. Confirm the new estimate to continue.`,
      needsReconfirm: true,
      newEstimate: estimate.estimatedCredits,
    };
  }

  if (input.confirmedCredits < estimate.estimatedCredits) {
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

  const sendNow = Boolean(input.sendNow) || !campaign.scheduledAt || campaign.scheduledAt <= new Date();

  if (!sendNow) {
    await prisma.smsCampaign.update({
      where: { id: campaign.id },
      data: {
        status: "SCHEDULED",
        approvedAt: new Date(),
        approvedCreditEstimate: estimate.estimatedCredits,
        estimatedCredits: estimate.estimatedCredits,
        recipientCount: estimate.recipientCount,
        bodyTemplateSnapshot: campaign.body,
      },
    });
    revalidateSmsCampaignPaths(campaign.id);
    return { ok: true, status: "SCHEDULED" };
  }

  // Atomic claim — prevents duplicate dispatch.
  const dispatchToken = randomUUID();
  const claimed = await prisma.smsCampaign.updateMany({
    where: {
      id: campaign.id,
      ownerId: input.ownerId,
      status: { in: ["DRAFT", "SCHEDULED"] },
      dispatchToken: null,
    },
    data: {
      status: "PROCESSING",
      dispatchToken,
      dispatchStartedAt: new Date(),
      approvedAt: new Date(),
      approvedCreditEstimate: estimate.estimatedCredits,
      estimatedCredits: estimate.estimatedCredits,
      recipientCount: estimate.recipientCount,
      bodyTemplateSnapshot: campaign.body,
      sentCount: 0,
      failedCount: 0,
      skippedCount: 0,
      actualCredits: 0,
    },
  });
  if (claimed.count !== 1) {
    return { ok: false, error: "This campaign is already processing or was claimed." };
  }

  // Snapshot intended recipients (deduped phones already applied).
  await prisma.smsCampaignRecipient.deleteMany({ where: { campaignId: campaign.id } });
  const rows = estimate.recipients.map((r) => ({
    campaignId: campaign.id,
    customerId: r.customerId,
    toE164: r.toE164,
    firstName: r.firstName,
    status: "PENDING" as const,
    estimatedSegments: estimate.perRecipientSegments.get(r.customerId) ?? 1,
  }));
  for (let i = 0; i < rows.length; i += 200) {
    await prisma.smsCampaignRecipient.createMany({
      data: rows.slice(i, i + 200),
      skipDuplicates: true,
    });
  }

  const { processSmsCampaignSendBatch } = await import("./campaign-send");
  for (let i = 0; i < 8; i += 1) {
    const result = await processSmsCampaignSendBatch({
      campaignId: campaign.id,
      ownerId: input.ownerId,
      businessName: input.businessName,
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

/** Drain due SCHEDULED practice campaigns. */
export async function processScheduledSmsCampaigns(
  limit = 5,
  businessNameResolver?: (ownerId: string) => Promise<string>,
): Promise<number> {
  const due = await prisma.smsCampaign.findMany({
    where: {
      status: "SCHEDULED",
      practiceMode: true,
      scheduledAt: { lte: new Date() },
      hiddenAt: null,
    },
    orderBy: { scheduledAt: "asc" },
    take: limit,
    select: { id: true, ownerId: true, approvedCreditEstimate: true, estimatedCredits: true },
  });

  let started = 0;
  for (const row of due) {
    const businessName = businessNameResolver
      ? await businessNameResolver(row.ownerId)
      : (
          await prisma.owner.findFirst({
            where: { id: row.ownerId },
            select: { businessName: true },
          })
        )?.businessName ?? "Vendl";

    const result = await kickoffSmsCampaignPractice({
      ownerId: row.ownerId,
      campaignId: row.id,
      businessName,
      confirmedCredits: row.approvedCreditEstimate ?? row.estimatedCredits,
      sendNow: true,
    });
    if (result.ok) started += 1;
    else console.warn("[sms-campaign] scheduled kickoff skipped", row.id, result.error);
  }
  return started;
}

function revalidateSmsCampaignPaths(campaignId: string) {
  try {
    revalidatePath("/dashboard/communication");
    revalidatePath(`/dashboard/communication/sms-campaigns/${campaignId}`);
  } catch {
    // Outside a Next.js request (tests / scripts) — skip cache revalidation.
  }
}
