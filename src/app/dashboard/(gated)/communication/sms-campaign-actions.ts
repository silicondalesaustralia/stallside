"use server";

import { revalidatePath } from "next/cache";
import { requireOwner } from "@/lib/session";
import { isSmsFeatureVisibleForOwner } from "@/lib/sms/flags";
import { listOwnerStandSlugs } from "@/lib/sms/consent-db";
import {
  cancelSmsCampaign,
  deleteSmsMarketingTemplate,
  duplicateSmsCampaign,
  getOwnerBusinessTimezone,
  hideSmsCampaign,
  upsertSmsCampaignDraft,
  upsertSmsMarketingTemplate,
} from "@/lib/sms/campaigns";
import {
  estimateSmsCampaignCredits,
  isSmsCampaignAudienceType,
} from "@/lib/sms/campaign-audience";
import { kickoffSmsCampaignPractice } from "@/lib/sms/campaign-kickoff";
import { processSmsCampaignSendBatch } from "@/lib/sms/campaign-send";
import { wallClockToUtc } from "@/lib/sms/timezone";

async function assertSmsUiOwner() {
  const { owner, user } = await requireOwner();
  const standSlugs = await listOwnerStandSlugs(owner.id);
  if (
    !isSmsFeatureVisibleForOwner({
      ownerId: owner.id,
      contactEmail: owner.contactEmail,
      userEmail: user.email,
      standSlugs,
    })
  ) {
    return { ok: false as const, error: "SMS isn’t available for this business yet." };
  }
  return { ok: true as const, owner, user };
}

function parseManualIds(formData: FormData): string[] {
  const raw = String(formData.get("audienceCustomerIds") ?? "").trim();
  if (!raw) return [];
  return [...new Set(raw.split(/[\s,]+/).map((x) => x.trim()).filter(Boolean))];
}

export type SmsCampaignFormState =
  | { ok: true; campaignId: string; message?: string }
  | { ok: false; error: string; needsReconfirm?: boolean; newEstimate?: number };

export async function saveSmsCampaignDraftAction(
  _prev: SmsCampaignFormState | null,
  formData: FormData,
): Promise<SmsCampaignFormState> {
  const gate = await assertSmsUiOwner();
  if (!gate.ok) return { ok: false, error: gate.error };
  const { owner } = gate;

  const campaignId = String(formData.get("campaignId") ?? "").trim() || undefined;
  const name = String(formData.get("name") ?? "").trim();
  const body = String(formData.get("body") ?? "").trim();
  const audienceTypeRaw = String(formData.get("audienceType") ?? "all_marketing").trim();
  const audienceRefId = String(formData.get("audienceRefId") ?? "").trim() || null;
  const templateId = String(formData.get("templateId") ?? "").trim() || null;
  const timezone =
    String(formData.get("timezone") ?? "").trim() ||
    (await getOwnerBusinessTimezone(owner.id));
  const scheduledRaw = String(formData.get("scheduledAt") ?? "").trim();
  const scheduledAt = scheduledRaw ? wallClockToUtc(scheduledRaw, timezone) : null;
  const audienceCustomerIds = parseManualIds(formData);

  if (!name) return { ok: false, error: "Give this campaign a name." };
  if (!body) return { ok: false, error: "Write a message first." };
  if (body.length > 1000) return { ok: false, error: "That message is too long." };
  if (!isSmsCampaignAudienceType(audienceTypeRaw)) {
    return { ok: false, error: "Choose a valid audience." };
  }
  if (audienceTypeRaw === "list" && !audienceRefId) {
    return { ok: false, error: "Choose a saved customer list." };
  }
  if (audienceTypeRaw === "product" && !audienceRefId) {
    return { ok: false, error: "Choose at least one product." };
  }
  if (audienceTypeRaw === "manual" && audienceCustomerIds.length === 0) {
    return { ok: false, error: "Select at least one customer." };
  }
  if (scheduledRaw && !scheduledAt) {
    return { ok: false, error: "That schedule time isn’t valid." };
  }
  if (scheduledAt && scheduledAt.getTime() < Date.now() - 60_000) {
    return { ok: false, error: "Schedule time must be in the future." };
  }

  const estimate = await estimateSmsCampaignCredits({
    ownerId: owner.id,
    bodyTemplate: body,
    businessName: owner.businessName,
    audienceType: audienceTypeRaw,
    audienceRefId,
    audienceCustomerIds: audienceTypeRaw === "manual" ? audienceCustomerIds : undefined,
  });

  const result = await upsertSmsCampaignDraft({
    ownerId: owner.id,
    campaignId,
    name,
    body,
    audienceType: audienceTypeRaw,
    audienceRefId,
    audienceCustomerIds: audienceTypeRaw === "manual" ? audienceCustomerIds : null,
    templateId,
    scheduledAt,
    scheduledTimezone: scheduledAt ? timezone : null,
    estimatedCredits: estimate.estimatedCredits,
    recipientCount: estimate.recipientCount,
  });
  if (!result.ok) return { ok: false, error: result.error };

  revalidatePath("/dashboard/communication");
  revalidatePath(`/dashboard/communication/sms-campaigns/${result.campaign.id}`);
  return {
    ok: true,
    campaignId: result.campaign.id,
    message: `Draft saved · ${estimate.recipientCount} recipients · ${estimate.estimatedCredits} practice credits`,
  };
}

export async function estimateSmsCampaignAction(input: {
  body: string;
  audienceType: string;
  audienceRefId?: string | null;
  audienceCustomerIds?: string[];
}): Promise<
  | { ok: true; recipientCount: number; estimatedCredits: number }
  | { ok: false; error: string }
> {
  const gate = await assertSmsUiOwner();
  if (!gate.ok) return { ok: false, error: gate.error };
  if (!isSmsCampaignAudienceType(input.audienceType)) {
    return { ok: false, error: "Choose a valid audience." };
  }
  const estimate = await estimateSmsCampaignCredits({
    ownerId: gate.owner.id,
    bodyTemplate: input.body,
    businessName: gate.owner.businessName,
    audienceType: input.audienceType,
    audienceRefId: input.audienceRefId,
    audienceCustomerIds: input.audienceCustomerIds,
  });
  return {
    ok: true,
    recipientCount: estimate.recipientCount,
    estimatedCredits: estimate.estimatedCredits,
  };
}

export async function approveAndRunSmsCampaignAction(
  _prev: SmsCampaignFormState | null,
  formData: FormData,
): Promise<SmsCampaignFormState> {
  const gate = await assertSmsUiOwner();
  if (!gate.ok) return { ok: false, error: gate.error };

  const campaignId = String(formData.get("campaignId") ?? "").trim();
  const confirmedCredits = Number(formData.get("confirmedCredits") ?? 0);
  const confirmPractice = String(formData.get("confirmPractice") ?? "") === "1";
  const confirmReview = String(formData.get("confirmReview") ?? "") === "1";
  const sendNow = String(formData.get("sendNow") ?? "1") === "1";
  const reconfirm = String(formData.get("reconfirm") ?? "") === "1";

  if (!campaignId) return { ok: false, error: "Missing campaign." };
  if (!confirmPractice) {
    return { ok: false, error: "Confirm that this is a practice campaign (not a real text)." };
  }
  if (!confirmReview) {
    return { ok: false, error: "Review the final preview, recipients and credits before continuing." };
  }
  if (!Number.isFinite(confirmedCredits) || confirmedCredits < 0) {
    return { ok: false, error: "Confirm the practice credit estimate." };
  }

  const result = await kickoffSmsCampaignPractice({
    ownerId: gate.owner.id,
    campaignId,
    businessName: gate.owner.businessName,
    confirmedCredits,
    sendNow,
    reconfirm,
  });
  if (!result.ok) {
    return {
      ok: false,
      error: result.error,
      needsReconfirm: result.needsReconfirm,
      newEstimate: result.newEstimate,
    };
  }

  if (result.status === "PROCESSING") {
    for (let i = 0; i < 5; i += 1) {
      const batch = await processSmsCampaignSendBatch({
        campaignId,
        ownerId: gate.owner.id,
        businessName: gate.owner.businessName,
      });
      if (!batch.processed || batch.finished) break;
    }
  }

  revalidatePath("/dashboard/communication");
  revalidatePath(`/dashboard/communication/sms-campaigns/${campaignId}`);
  return {
    ok: true,
    campaignId,
    message:
      result.status === "SCHEDULED"
        ? "Practice campaign scheduled."
        : result.status === "COMPLETED"
          ? "Practice campaign completed."
          : "Practice campaign started.",
  };
}

export async function cancelSmsCampaignAction(campaignId: string) {
  const gate = await assertSmsUiOwner();
  if (!gate.ok) return { ok: false as const, error: gate.error };
  const result = await cancelSmsCampaign(gate.owner.id, campaignId);
  revalidatePath("/dashboard/communication");
  revalidatePath(`/dashboard/communication/sms-campaigns/${campaignId}`);
  return result.ok
    ? { ok: true as const }
    : { ok: false as const, error: result.error };
}

export async function duplicateSmsCampaignAction(campaignId: string) {
  const gate = await assertSmsUiOwner();
  if (!gate.ok) return { ok: false as const, error: gate.error };
  const result = await duplicateSmsCampaign(gate.owner.id, campaignId);
  if (!result.ok) return { ok: false as const, error: result.error };
  revalidatePath("/dashboard/communication");
  return { ok: true as const, campaignId: result.campaign.id };
}

export async function hideSmsCampaignAction(campaignId: string) {
  const gate = await assertSmsUiOwner();
  if (!gate.ok) return { ok: false as const, error: gate.error };
  await hideSmsCampaign(gate.owner.id, campaignId);
  revalidatePath("/dashboard/communication");
  return { ok: true as const };
}

export async function saveSmsTemplateAction(formData: FormData) {
  const gate = await assertSmsUiOwner();
  if (!gate.ok) return { ok: false as const, error: gate.error };
  const templateId = String(formData.get("templateId") ?? "").trim() || undefined;
  const name = String(formData.get("name") ?? "").trim();
  const body = String(formData.get("body") ?? "").trim();
  const result = await upsertSmsMarketingTemplate({
    ownerId: gate.owner.id,
    templateId,
    name,
    body,
  });
  revalidatePath("/dashboard/communication");
  return result.ok
    ? { ok: true as const, templateId: result.template.id }
    : { ok: false as const, error: result.error };
}

export async function deleteSmsTemplateAction(templateId: string) {
  const gate = await assertSmsUiOwner();
  if (!gate.ok) return { ok: false as const, error: gate.error };
  await deleteSmsMarketingTemplate(gate.owner.id, templateId);
  revalidatePath("/dashboard/communication");
  return { ok: true as const };
}
