import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { queueCampaignSend } from "@/lib/grow/campaigns";
import { ownerIdHasProAccess } from "@/lib/owner-pro-access";
import {
  consumeEmailCredits,
  EmailCreditsExhaustedError,
} from "@/lib/emailCredits/ledger";
import { assertCanSendEmails, EmailDailyCapError } from "@/lib/emailCredits/usage";
import { resolveCampaignAudience } from "@/lib/grow/campaign-audience";

export function campaignCreditActionId(campaignId: string) {
  return `campaign:${campaignId}`;
}

/** Queue a draft/failed campaign, charge credits, and start a few send batches. */
export async function kickoffCampaignSend(
  campaignId: string,
  ownerId: string,
  opts?: { emailAllowlist?: string[] | null },
): Promise<{ ok: true } | { error: string }> {
  const campaign = await prisma.campaign.findFirst({ where: { id: campaignId, ownerId } });
  if (!campaign) return { error: "Message not found." };
  if (campaign.status !== "DRAFT" && campaign.status !== "FAILED") {
    return { error: "This message can't be sent in its current state." };
  }

  const audience = await resolveCampaignAudience({
    ownerId,
    audienceType: campaign.audienceType,
    audienceRefId: campaign.audienceRefId,
    emailAllowlist: opts?.emailAllowlist,
  });
  if (audience.length === 0) {
    return {
      error:
        campaign.audienceType === "all_marketing"
          ? "No opted-in marketing contacts yet. Try product buyers or a single customer."
          : "No matching recipients (or they unsubscribed).",
    };
  }

  const isPro = await ownerIdHasProAccess(ownerId);
  try {
    await assertCanSendEmails(ownerId, isPro, audience.length);
  } catch (err) {
    if (err instanceof EmailDailyCapError || err instanceof EmailCreditsExhaustedError) {
      return { error: err.message };
    }
    throw err;
  }

  await consumeEmailCredits({
    ownerId,
    isPro,
    actionId: campaignCreditActionId(campaignId),
    count: audience.length,
  });

  await queueCampaignSend(campaignId, ownerId, { emailAllowlist: opts?.emailAllowlist });

  const { processCampaignSendBatch } = await import("@/lib/grow/campaign-send");
  for (let i = 0; i < 5; i += 1) {
    const result = await processCampaignSendBatch();
    if (!result.processed || result.finished) break;
  }

  revalidatePath("/dashboard/communication");
  revalidatePath(`/dashboard/communication/${campaignId}`);
  return { ok: true };
}

/** Drafts whose schedule is due → start sending. */
export async function processScheduledCampaigns(limit = 5): Promise<number> {
  const due = await prisma.campaign.findMany({
    where: { status: "DRAFT", scheduledAt: { lte: new Date() } },
    orderBy: { scheduledAt: "asc" },
    take: limit,
    select: { id: true, ownerId: true },
  });
  let started = 0;
  for (const row of due) {
    const result = await kickoffCampaignSend(row.id, row.ownerId);
    if ("ok" in result) started += 1;
    else {
      console.warn("[communication] scheduled send skipped", row.id, result.error);
    }
  }
  return started;
}
