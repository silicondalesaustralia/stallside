"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import type { AudienceType, CommunicationAudience, CommunicationInput } from "@/contracts/mobile/communication";
import { requireOwner } from "@/lib/session";
import { ownerIdHasProAccess } from "@/lib/owner-pro-access";
import { countOwnerAudience } from "@/lib/communication/audience";
import {
  retryOwnerCommunication,
  saveOwnerCommunicationDraft,
  sendOwnerCommunication,
} from "@/lib/communication/send";
import { sendOwnerEmail } from "@/lib/notify-email";
import { creditCurrency, findEmailCreditPack } from "@/lib/emailCredits/packs";
import {
  confirmEmailCreditCheckout,
  purchaseEmailCreditPack,
} from "@/lib/emailCredits/purchase";
import { prisma } from "@/lib/prisma";
import { shopFullUrl } from "@/lib/storefront/paths";

const text = (fd: FormData, key: string) => String(fd.get(key) ?? "").trim();
const all = (fd: FormData, key: string) =>
  fd
    .getAll(key)
    .map((v) => String(v).trim())
    .filter(Boolean);

function audienceFromForm(fd: FormData): CommunicationAudience {
  return {
    audienceType: (text(fd, "audienceType") || "all_marketing") as AudienceType,
    customerId: text(fd, "customerId") || null,
    listId: text(fd, "listId") || null,
    preOrderPageId: text(fd, "preOrderPageId") || null,
    productIds: all(fd, "productId"),
    recipientEmails: all(fd, "recipientEmail"),
  };
}

function composeFromForm(fd: FormData): CommunicationInput {
  const scheduledRaw = text(fd, "scheduledAt");
  let scheduledAt: string | null = null;
  if (scheduledRaw) {
    const d = new Date(scheduledRaw);
    if (!Number.isNaN(d.getTime())) scheduledAt = d.toISOString();
  }
  return {
    ...audienceFromForm(fd),
    campaignId: text(fd, "campaignId") || null,
    subject: text(fd, "subject").slice(0, 200),
    previewText: text(fd, "previewText").slice(0, 200),
    heading: text(fd, "heading").slice(0, 200),
    body: text(fd, "body").slice(0, 100_000),
    ctaLabel: text(fd, "ctaLabel").slice(0, 80),
    ctaUrl: text(fd, "ctaUrl").slice(0, 500),
    imageUrl: text(fd, "imageUrl").slice(0, 500),
    promotionId: text(fd, "promotionId") || null,
    templateKey: text(fd, "templateKey").slice(0, 40),
    documentJson: text(fd, "documentJson").slice(0, 200_000) || undefined,
    scheduledAt,
  };
}

export async function createAndSendCommunication(formData: FormData) {
  const { owner } = await requireOwner();
  const result = await sendOwnerCommunication(owner.id, composeFromForm(formData));
  if ("error" in result) return { error: result.error };
  redirect(`/dashboard/communication/${result.id}`);
}

export async function saveCommunicationDraft(formData: FormData) {
  const { owner } = await requireOwner();
  const result = await saveOwnerCommunicationDraft(owner.id, composeFromForm(formData));
  if ("error" in result) return { error: result.error };
  redirect(`/dashboard/communication/${result.id}/edit`);
}

export async function retryCommunication(campaignId: string) {
  const { owner } = await requireOwner();
  const result = await retryOwnerCommunication(owner.id, campaignId);
  if ("error" in result) return { error: result.error };
  redirect(`/dashboard/communication/${result.id}`);
}

/** Soft-hide a message from the Communication UI (keeps DB rows). */
export async function hideCommunication(campaignId: string) {
  const { owner } = await requireOwner();
  const id = campaignId.trim();
  if (!id) return { error: "Message not found." };
  const updated = await prisma.campaign.updateMany({
    where: { id, ownerId: owner.id, hiddenAt: null },
    data: { hiddenAt: new Date() },
  });
  if (updated.count === 0) return { error: "Message not found." };
  revalidatePath("/dashboard/communication");
  return { ok: true as const };
}

export async function saveEmailTemplate(formData: FormData) {
  const { owner } = await requireOwner();
  const { parseEmailDocument } = await import("@/lib/communication/email-document");
  const { saveOwnerEmailTemplate } = await import("@/lib/communication/email-templates");
  let document;
  try {
    document = parseEmailDocument(JSON.parse(text(formData, "documentJson")));
  } catch {
    return { error: "Email layout is invalid." };
  }
  if (!document) return { error: "Email layout is invalid." };
  const result = await saveOwnerEmailTemplate({
    ownerId: owner.id,
    name: text(formData, "templateName"),
    subject: text(formData, "subject"),
    previewText: text(formData, "previewText"),
    document,
  });
  if ("error" in result) return { error: result.error };
  revalidatePath("/dashboard/communication/new");
  return { ok: true as const, id: result.id };
}

export async function deleteEmailTemplate(templateId: string) {
  const { owner } = await requireOwner();
  const { deleteOwnerEmailTemplate } = await import("@/lib/communication/email-templates");
  const ok = await deleteOwnerEmailTemplate(owner.id, templateId.trim());
  if (!ok) return { error: "Template not found." };
  revalidatePath("/dashboard/communication/new");
  return { ok: true as const };
}

export async function previewCommunicationAudience(formData: FormData) {
  const { owner } = await requireOwner();
  const result = await countOwnerAudience(owner.id, {
    ...audienceFromForm(formData),
    recipientEmails: all(formData, "recipientEmail"),
  });
  return { count: "error" in result ? 0 : result.count };
}

export async function sendCommunicationTest(formData: FormData) {
  const { owner } = await requireOwner();
  const input = composeFromForm(formData);
  const { parseCampaignContent } = await import("@/lib/communication/content");
  const { loadProductViewsForDocument } = await import("@/lib/communication/resolve-catalog");
  const { parseEmailDocument } = await import("@/lib/communication/email-document");
  const { UNSUB_PLACEHOLDER } = await import("@/lib/communication/email-compile");

  let productViews: Awaited<ReturnType<typeof loadProductViewsForDocument>> = [];
  let shopHref = "";
  if (input.documentJson?.trim()) {
    try {
      const doc = parseEmailDocument(JSON.parse(input.documentJson));
      if (doc) {
        const stand = await prisma.stand.findFirst({
          where: { ownerId: owner.id, isActive: true },
          orderBy: { createdAt: "asc" },
          select: { slug: true },
        });
        shopHref = stand ? shopFullUrl(stand.slug) : "";
        productViews = await loadProductViewsForDocument(owner.id, doc, shopHref);
      }
    } catch {
      return { error: "Email layout is invalid." };
    }
  }
  const content = parseCampaignContent(input, {
    businessName: owner.businessName,
    productViews,
    shopHref: shopHref || undefined,
  });
  if ("error" in content) return { error: content.error };

  const html = content.value.body.includes(UNSUB_PLACEHOLDER)
    ? content.value.body.split(UNSUB_PLACEHOLDER).join("#")
    : content.value.body;

  try {
    await sendOwnerEmail(
      owner.contactEmail,
      `[Test] ${content.value.subject}`,
      html,
      { kind: "campaign_test" },
    );
    return { ok: true as const };
  } catch (err) {
    return { error: err instanceof Error ? err.message : "Test send failed." };
  }
}

export async function buyEmailCreditPack(packId: string, requestId: string) {
  const { owner, user, impersonator } = await requireOwner();
  if (impersonator) return { status: "error" as const, error: "Purchases disabled while impersonating." };
  const pack = findEmailCreditPack(packId);
  if (!pack) return { status: "error" as const, error: "That pack is not available." };
  if (!/^[a-zA-Z0-9-]{8,64}$/.test(requestId)) {
    return { status: "error" as const, error: "Invalid request — refresh and try again." };
  }
  try {
    const result = await purchaseEmailCreditPack(
      {
        id: owner.id,
        currency: creditCurrency(owner.billingCurrency),
        email: user.email ?? owner.contactEmail ?? undefined,
        name: owner.businessName,
        stripeCustomerId: owner.stripeCustomerId,
        stripeSubscriptionId: owner.stripeSubscriptionId,
      },
      pack,
      requestId,
    );
    if (result.status === "paid") revalidatePath("/dashboard/communication");
    return result;
  } catch (err) {
    console.error("[emailCredits] purchase failed", { ownerId: owner.id, packId, err });
    return { status: "error" as const, error: "Payment could not be started. Please try again." };
  }
}

export async function confirmEmailCreditPurchase(sessionId: string) {
  const { owner } = await requireOwner();
  if (!/^cs_[a-zA-Z0-9_]+$/.test(sessionId)) return { ok: false };
  try {
    const ok = await confirmEmailCreditCheckout(owner.id, sessionId);
    if (ok) revalidatePath("/dashboard/communication");
    return { ok };
  } catch (err) {
    console.error("[emailCredits] checkout confirm failed", { ownerId: owner.id, err });
    return { ok: false };
  }
}

export async function loadEmailUsageForOwner() {
  const { owner } = await requireOwner();
  const isPro = await ownerIdHasProAccess(owner.id);
  const { loadEmailCreditSummary } = await import("@/lib/emailCredits/ledger");
  const { countSentToday } = await import("@/lib/emailCredits/usage");
  const { dailyEmailCap } = await import("@/lib/emailCredits/packs");
  const [summary, sentToday] = await Promise.all([
    loadEmailCreditSummary(owner.id, isPro),
    countSentToday(owner.id),
  ]);
  return {
    isPro,
    summary,
    sentToday,
    dailyCap: dailyEmailCap(isPro),
    currency: creditCurrency(owner.billingCurrency),
  };
}

/** Active discounts for the attach-promotion picker. */
export async function listActivePromotionsForComposer() {
  const { owner } = await requireOwner();
  return prisma.promotion.findMany({
    where: { ownerId: owner.id, isActive: true },
    orderBy: { updatedAt: "desc" },
    take: 50,
    select: { id: true, name: true, code: true },
  });
}
