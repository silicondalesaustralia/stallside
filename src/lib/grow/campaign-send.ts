import { prisma } from "@/lib/prisma";
import {
  isMarketingSuppressed,
  signUnsubLink,
} from "@/lib/grow/consent";
import { sendOwnerEmail } from "@/lib/notify-email";
import { appBaseUrl } from "@/lib/app-url";
import {
  CAMPAIGN_SEND_BATCH,
  newClickToken,
} from "@/lib/grow/campaigns";
import {
  campaignBodyToEmailHtml,
  escapeHtml,
} from "@/lib/grow/campaign-html";

export async function processCampaignSendBatch(limit = CAMPAIGN_SEND_BATCH) {
  const campaign = await prisma.campaign.findFirst({
    where: { status: "SENDING" },
    orderBy: { updatedAt: "asc" },
    include: {
      owner: { select: { businessName: true, contactEmail: true } },
    },
  });
  if (!campaign) return { processed: 0 };

  const pending = await prisma.campaignRecipient.findMany({
    where: { campaignId: campaign.id, status: "PENDING" },
    take: limit,
  });

  if (pending.length === 0) {
    await prisma.campaign.update({
      where: { id: campaign.id },
      data: { status: "SENT", sentAt: new Date() },
    });
    return { processed: 0, finished: true as const };
  }

  const base = appBaseUrl();
  let sent = 0;
  let failed = 0;
  const showCta = Boolean(campaign.ctaLabel?.trim() && campaign.ctaUrl?.trim());
  const bodyHtml = campaignBodyToEmailHtml(campaign.body);

  for (const row of pending) {
    if (await isMarketingSuppressed(campaign.ownerId, row.email)) {
      await prisma.campaignRecipient.update({
        where: { id: row.id },
        data: { status: "SKIPPED", errorMessage: "suppressed" },
      });
      continue;
    }

    const unsub = `${base}/unsubscribe/marketing?t=${signUnsubLink(campaign.ownerId, row.email)}`;
    const headingHtml = campaign.heading
      ? `<h1 style="font-size:22px">${escapeHtml(campaign.heading)}</h1>`
      : "";
    const preheader = campaign.previewText
      ? `<div style="display:none;max-height:0;overflow:hidden;opacity:0">${escapeHtml(campaign.previewText)}</div>`
      : "";
    const imageHtml =
      campaign.imageUrl && /^https:\/\//i.test(campaign.imageUrl)
        ? `<p style="margin:0 0 16px"><img src="${escapeHtml(campaign.imageUrl)}" alt="" style="max-width:100%;height:auto;border-radius:8px"/></p>`
        : "";

    let ctaHtml = "";
    if (showCta && campaign.ctaLabel && campaign.ctaUrl) {
      const click = await prisma.campaignClick.create({
        data: {
          campaignId: campaign.id,
          token: newClickToken(),
          email: row.email,
        },
      });
      const trackUrl = `${base}/c/${click.token}`;
      const ctaHref = `${trackUrl}?to=${encodeURIComponent(campaign.ctaUrl)}`;
      ctaHtml = `<p style="margin:24px 0"><a href="${ctaHref}" style="background:#2e7d3f;color:#fff;padding:12px 18px;border-radius:999px;text-decoration:none;font-weight:600">${escapeHtml(campaign.ctaLabel)}</a></p>`;
    }

    try {
      await sendOwnerEmail(
        row.email,
        campaign.subject,
        `
        ${preheader}
        <div style="font-family:system-ui,sans-serif;line-height:1.5;color:#182C1B;max-width:560px">
          <p style="font-size:12px;color:#666">${escapeHtml(campaign.owner.businessName)}</p>
          ${imageHtml}
          ${headingHtml}
          <div>${bodyHtml}</div>
          ${ctaHtml}
          <hr style="border:none;border-top:1px solid #ddd;margin:28px 0"/>
          <p style="font-size:12px;color:#666">
            You're receiving this because you shopped with ${escapeHtml(campaign.owner.businessName)} or opted in.
            <a href="${unsub}">Unsubscribe</a>
          </p>
        </div>
        `,
        {
          kind: "campaign",
          headers: {
            "List-Unsubscribe": `<${unsub}>`,
            "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
          },
        },
      );
      await prisma.campaignRecipient.update({
        where: { id: row.id },
        data: { status: "SENT", sentAt: new Date() },
      });
      sent += 1;
    } catch (err) {
      await prisma.campaignRecipient.update({
        where: { id: row.id },
        data: {
          status: "FAILED",
          errorMessage: err instanceof Error ? err.message : "send failed",
        },
      });
      failed += 1;
    }
  }

  await prisma.campaign.update({
    where: { id: campaign.id },
    data: {
      sentCount: { increment: sent },
      failedCount: { increment: failed },
    },
  });

  const remaining = await prisma.campaignRecipient.count({
    where: { campaignId: campaign.id, status: "PENDING" },
  });
  if (remaining === 0) {
    await prisma.campaign.update({
      where: { id: campaign.id },
      data: { status: "SENT", sentAt: new Date() },
    });
  }

  return { processed: pending.length, sent, failed };
}
