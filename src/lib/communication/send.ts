import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { resolveOwnerAudience } from "./audience";
import {
  communicationInput,
  parseCampaignContent,
  type CommunicationInput,
} from "./content";
import { kickoffCampaignSend } from "./kickoff";

export type CommunicationSendResult = { ok: true; id: string } | { error: string };

type DraftSave = CommunicationSendResult & { emailAllowlist?: string[] | null };

async function assertPromotion(ownerId: string, promotionId: string | null) {
  if (!promotionId) return null;
  const promo = await prisma.promotion.findFirst({
    where: { id: promotionId, ownerId, isActive: true },
    select: { id: true },
  });
  return promo ? promo.id : null;
}

async function upsertDraft(ownerId: string, raw: CommunicationInput): Promise<DraftSave> {
  const parsed = communicationInput.safeParse(raw);
  if (!parsed.success) return { error: "Check the message and try again." };
  const content = parseCampaignContent(parsed.data);
  if ("error" in content) return content;
  const audience = await resolveOwnerAudience(ownerId, parsed.data);
  if ("error" in audience) return audience;

  const promotionId = await assertPromotion(ownerId, content.value.promotionId);
  if (content.value.promotionId && !promotionId) return { error: "That discount isn't available." };

  const data = {
    name: content.value.name,
    subject: content.value.subject,
    previewText: content.value.previewText,
    heading: content.value.heading,
    body: content.value.body,
    ctaLabel: content.value.ctaLabel,
    ctaUrl: content.value.ctaUrl,
    imageUrl: content.value.imageUrl,
    promotionId,
    templateKey: content.value.templateKey,
    scheduledAt: content.value.scheduledAt,
    audienceType: audience.value.audienceType,
    audienceRefId: audience.value.audienceRefId,
    status: "DRAFT" as const,
  };

  const existingId = parsed.data.campaignId?.trim() || null;
  if (existingId) {
    const existing = await prisma.campaign.findFirst({
      where: { id: existingId, ownerId, status: { in: ["DRAFT", "FAILED"] } },
      select: { id: true },
    });
    if (!existing) return { error: "Draft not found or already sent." };
    await prisma.campaign.update({ where: { id: existing.id }, data });
    revalidatePath("/dashboard/communication");
    revalidatePath(`/dashboard/communication/${existing.id}`);
    return { ok: true, id: existing.id, emailAllowlist: audience.value.emailAllowlist };
  }

  const campaign = await prisma.campaign.create({
    data: { ownerId, ...data },
    select: { id: true },
  });
  revalidatePath("/dashboard/communication");
  return { ok: true, id: campaign.id, emailAllowlist: audience.value.emailAllowlist };
}

/** Save without sending. Keeps status DRAFT (and optional scheduledAt). */
export async function saveOwnerCommunicationDraft(
  ownerId: string,
  raw: CommunicationInput,
): Promise<CommunicationSendResult> {
  const result = await upsertDraft(ownerId, raw);
  if ("error" in result) return result;
  return { ok: true, id: result.id };
}

/** Save (or update draft) then queue send. Future scheduledAt only saves. */
export async function sendOwnerCommunication(
  ownerId: string,
  raw: CommunicationInput,
): Promise<CommunicationSendResult> {
  const saved = await upsertDraft(ownerId, raw);
  if ("error" in saved) return saved;

  const campaign = await prisma.campaign.findFirst({
    where: { id: saved.id, ownerId },
    select: { scheduledAt: true },
  });
  if (campaign?.scheduledAt && campaign.scheduledAt.getTime() > Date.now()) {
    return { ok: true, id: saved.id };
  }

  const kicked = await kickoffCampaignSend(saved.id, ownerId, {
    emailAllowlist: saved.emailAllowlist,
  });
  if ("error" in kicked) return kicked;
  return { ok: true, id: saved.id };
}

/** Re-queue a stuck DRAFT or FAILED message without re-editing. */
export async function retryOwnerCommunication(
  ownerId: string,
  campaignId: string,
): Promise<CommunicationSendResult> {
  const kicked = await kickoffCampaignSend(campaignId, ownerId);
  if ("error" in kicked) return kicked;
  return { ok: true, id: campaignId };
}
