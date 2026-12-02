import { z } from "zod";
import {
  communicationInput,
  type CommunicationInput,
} from "@/contracts/mobile/communication";
import { campaignBodyHasText, sanitizeCampaignHtml } from "@/lib/grow/campaign-html";

export { communicationInput };
export type { CommunicationInput };

const httpsUrl = z
  .string()
  .max(500)
  .refine((v) => !v || /^https:\/\//i.test(v), "Image URL must start with https://");

export type ParsedCampaignContent = {
  subject: string;
  previewText: string | null;
  heading: string | null;
  body: string;
  ctaLabel: string | null;
  ctaUrl: string | null;
  imageUrl: string | null;
  promotionId: string | null;
  templateKey: string | null;
  scheduledAt: Date | null;
  name: string;
};

export function parseCampaignContent(
  input: CommunicationInput,
): { ok: true; value: ParsedCampaignContent } | { error: string } {
  const subject = input.subject.trim();
  const body = sanitizeCampaignHtml(input.body.trim());
  const ctaLabelRaw = input.ctaLabel.trim();
  const ctaUrlRaw = input.ctaUrl.trim();
  if (!subject || !campaignBodyHasText(body)) return { error: "Subject and message are required." };
  if (ctaLabelRaw && !ctaUrlRaw) return { error: "Add a button URL, or clear the button label." };
  if (ctaUrlRaw && !ctaLabelRaw) return { error: "Add a button label, or clear the button URL." };

  const imageRaw = (input.imageUrl ?? "").trim();
  if (imageRaw) {
    const checked = httpsUrl.safeParse(imageRaw);
    if (!checked.success) return { error: "Hero image must be an https:// URL." };
  }

  let scheduledAt: Date | null = null;
  if (input.scheduledAt) {
    const d = new Date(input.scheduledAt);
    if (Number.isNaN(d.getTime())) return { error: "Schedule time is invalid." };
    if (d.getTime() < Date.now() - 60_000) return { error: "Schedule a time in the future." };
    scheduledAt = d;
  }

  return {
    ok: true,
    value: {
      subject,
      previewText: (input.previewText ?? "").trim().slice(0, 200) || null,
      heading: input.heading.trim() || null,
      body,
      ctaLabel: ctaLabelRaw && ctaUrlRaw ? ctaLabelRaw : null,
      ctaUrl: ctaLabelRaw && ctaUrlRaw ? ctaUrlRaw : null,
      imageUrl: imageRaw || null,
      promotionId: input.promotionId?.trim() || null,
      templateKey: (input.templateKey ?? "").trim().slice(0, 40) || null,
      scheduledAt,
      name: subject.slice(0, 80) || "Message",
    },
  };
}
