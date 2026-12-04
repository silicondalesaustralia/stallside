import { prisma } from "@/lib/prisma";
import type { SmsCampaignStatus } from "@/generated/prisma/client";
import { manualIdsToJson } from "./campaign-audience";

export type SmsCampaignListItem = {
  id: string;
  name: string;
  status: SmsCampaignStatus;
  audienceType: string;
  recipientCount: number;
  estimatedCredits: number;
  actualCredits: number;
  sentCount: number;
  failedCount: number;
  skippedCount: number;
  scheduledAt: Date | null;
  approvedAt: Date | null;
  completedAt: Date | null;
  cancelledAt: Date | null;
  practiceMode: boolean;
  createdAt: Date;
  updatedAt: Date;
};

export async function listOwnerSmsCampaigns(
  ownerId: string,
  opts?: { status?: SmsCampaignStatus | "all"; take?: number },
): Promise<SmsCampaignListItem[]> {
  const take = Math.min(Math.max(opts?.take ?? 50, 1), 100);
  const status = opts?.status && opts.status !== "all" ? opts.status : undefined;
  return prisma.smsCampaign.findMany({
    where: {
      ownerId,
      hiddenAt: null,
      ...(status ? { status } : {}),
    },
    orderBy: [{ updatedAt: "desc" }],
    take,
    select: {
      id: true,
      name: true,
      status: true,
      audienceType: true,
      recipientCount: true,
      estimatedCredits: true,
      actualCredits: true,
      sentCount: true,
      failedCount: true,
      skippedCount: true,
      scheduledAt: true,
      approvedAt: true,
      completedAt: true,
      cancelledAt: true,
      practiceMode: true,
      createdAt: true,
      updatedAt: true,
    },
  });
}

export async function getOwnerSmsCampaign(ownerId: string, campaignId: string) {
  return prisma.smsCampaign.findFirst({
    where: { id: campaignId, ownerId, hiddenAt: null },
    include: {
      template: { select: { id: true, name: true } },
      _count: { select: { recipients: true } },
    },
  });
}

export async function listSmsCampaignRecipients(
  ownerId: string,
  campaignId: string,
  opts?: { page?: number; pageSize?: number },
) {
  const pageSize = Math.min(Math.max(opts?.pageSize ?? 25, 1), 100);
  const page = Math.max(opts?.page ?? 1, 1);
  const campaign = await prisma.smsCampaign.findFirst({
    where: { id: campaignId, ownerId },
    select: { id: true },
  });
  if (!campaign) return null;

  const where = { campaignId };
  const [total, rows] = await Promise.all([
    prisma.smsCampaignRecipient.count({ where }),
    prisma.smsCampaignRecipient.findMany({
      where,
      orderBy: [{ createdAt: "asc" }],
      skip: (page - 1) * pageSize,
      take: pageSize,
      include: {
        customer: { select: { id: true, name: true, email: true, phone: true } },
      },
    }),
  ]);
  const pageCount = Math.max(1, Math.ceil(total / pageSize) || 1);
  return { total, page, pageSize, pageCount, rows };
}

export type UpsertSmsCampaignDraftInput = {
  ownerId: string;
  campaignId?: string;
  name: string;
  body: string;
  audienceType: string;
  audienceRefId?: string | null;
  audienceCustomerIds?: string[] | null;
  templateId?: string | null;
  scheduledAt?: Date | null;
  scheduledTimezone?: string | null;
  estimatedCredits?: number;
  recipientCount?: number;
};

export async function getOwnerBusinessTimezone(ownerId: string): Promise<string> {
  const stand = await prisma.stand.findFirst({
    where: { ownerId },
    orderBy: { createdAt: "asc" },
    select: { timezone: true },
  });
  return stand?.timezone || "Australia/Adelaide";
}

export async function upsertSmsCampaignDraft(input: UpsertSmsCampaignDraftInput) {
  const data = {
    name: input.name.trim(),
    body: input.body.trim(),
    audienceType: input.audienceType,
    audienceRefId: input.audienceRefId ?? null,
    audienceCustomerIds: input.audienceCustomerIds
      ? manualIdsToJson(input.audienceCustomerIds)
      : undefined,
    templateId: input.templateId ?? null,
    scheduledAt: input.scheduledAt ?? null,
    scheduledTimezone: input.scheduledAt
      ? (input.scheduledTimezone ?? null)
      : null,
    estimatedCredits: input.estimatedCredits ?? 0,
    recipientCount: input.recipientCount ?? 0,
    // Clear prior approval when draft content/audience changes — no silent reapproval.
    approvedAt: null as Date | null,
    approvedCreditEstimate: null as number | null,
    bodyTemplateSnapshot: null as string | null,
    businessNameSnapshot: null as string | null,
    snapshotReadyAt: null as Date | null,
    reconfirmRequired: false,
  };

  if (input.campaignId) {
    const existing = await prisma.smsCampaign.findFirst({
      where: { id: input.campaignId, ownerId: input.ownerId },
    });
    if (!existing) return { ok: false as const, error: "Campaign not found." };
    if (existing.status !== "DRAFT" && existing.status !== "CANCELLED") {
      return { ok: false as const, error: "Only draft or cancelled campaigns can be edited." };
    }
    const updated = await prisma.smsCampaign.update({
      where: { id: existing.id },
      data: {
        ...data,
        status: "DRAFT",
        cancelledAt: null,
        dispatchToken: null,
        dispatchStartedAt: null,
        completedAt: null,
      },
    });
    return { ok: true as const, campaign: updated };
  }

  const created = await prisma.smsCampaign.create({
    data: {
      ownerId: input.ownerId,
      practiceMode: true,
      status: "DRAFT",
      ...data,
      audienceCustomerIds: data.audienceCustomerIds ?? [],
    },
  });
  return { ok: true as const, campaign: created };
}

export async function duplicateSmsCampaign(ownerId: string, campaignId: string) {
  const src = await prisma.smsCampaign.findFirst({
    where: { id: campaignId, ownerId },
  });
  if (!src) return { ok: false as const, error: "Campaign not found." };
  const copy = await prisma.smsCampaign.create({
    data: {
      ownerId,
      name: `${src.name} (copy)`,
      body: src.body,
      audienceType: src.audienceType,
      audienceRefId: src.audienceRefId,
      audienceCustomerIds: src.audienceCustomerIds ?? [],
      templateId: src.templateId,
      practiceMode: true,
      status: "DRAFT",
      estimatedCredits: 0,
      recipientCount: 0,
    },
  });
  return { ok: true as const, campaign: copy };
}

export async function cancelSmsCampaign(ownerId: string, campaignId: string) {
  return prisma.$transaction(async (tx) => {
    const campaign = await tx.smsCampaign.findFirst({
      where: { id: campaignId, ownerId },
    });
    if (!campaign) return { ok: false as const, error: "Campaign not found." };
    if (campaign.status === "COMPLETED" || campaign.status === "CANCELLED") {
      return { ok: false as const, error: "This campaign can’t be cancelled." };
    }
    // DRAFT | SCHEDULED | PREPARING | PROCESSING may cancel.

    const now = new Date();
    await tx.smsCampaignRecipient.updateMany({
      where: { campaignId, status: { in: ["PENDING", "SENDING"] } },
      data: {
        status: "CANCELLED",
        skipReason: "campaign_cancelled",
        claimToken: null,
      },
    });
    const updated = await tx.smsCampaign.update({
      where: { id: campaignId },
      data: {
        status: "CANCELLED",
        cancelledAt: now,
        updatedAt: now,
        dispatchToken: null,
      },
    });
    return { ok: true as const, campaign: updated };
  });
}

export async function hideSmsCampaign(ownerId: string, campaignId: string) {
  const res = await prisma.smsCampaign.updateMany({
    where: { id: campaignId, ownerId },
    data: { hiddenAt: new Date() },
  });
  return res.count > 0;
}

export async function listOwnerSmsMarketingTemplates(ownerId: string) {
  return prisma.smsMarketingTemplate.findMany({
    where: { ownerId },
    orderBy: { updatedAt: "desc" },
    take: 50,
  });
}

export async function upsertSmsMarketingTemplate(input: {
  ownerId: string;
  templateId?: string;
  name: string;
  body: string;
}) {
  const name = input.name.trim();
  const body = input.body.trim();
  if (!name || !body) return { ok: false as const, error: "Name and body are required." };
  if (body.length > 1000) return { ok: false as const, error: "Template is too long." };

  if (input.templateId) {
    const updated = await prisma.smsMarketingTemplate.updateMany({
      where: { id: input.templateId, ownerId: input.ownerId },
      data: { name, body },
    });
    if (!updated.count) return { ok: false as const, error: "Template not found." };
    const row = await prisma.smsMarketingTemplate.findFirst({
      where: { id: input.templateId, ownerId: input.ownerId },
    });
    return { ok: true as const, template: row! };
  }

  const created = await prisma.smsMarketingTemplate.create({
    data: { ownerId: input.ownerId, name, body },
  });
  return { ok: true as const, template: created };
}

export async function deleteSmsMarketingTemplate(ownerId: string, templateId: string) {
  const res = await prisma.smsMarketingTemplate.deleteMany({
    where: { id: templateId, ownerId },
  });
  return res.count > 0;
}

export async function loadSmsCampaignComposeOptions(ownerId: string) {
  const [lists, products, templates] = await Promise.all([
    prisma.customerSegment.findMany({
      where: { ownerId, isActive: true },
      orderBy: { name: "asc" },
      take: 100,
      select: { id: true, name: true, presetKey: true },
    }),
    prisma.product.findMany({
      where: { ownerId, isArchived: false, isHidden: false },
      orderBy: { name: "asc" },
      take: 200,
      select: { id: true, name: true },
    }),
    listOwnerSmsMarketingTemplates(ownerId),
  ]);
  return { lists, products, templates };
}
