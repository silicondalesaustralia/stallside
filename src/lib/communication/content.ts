import {
  communicationInput,
  type CommunicationInput,
} from "@/contracts/mobile/communication";
import { campaignBodyHasText } from "@/lib/grow/campaign-html";
import { compileEmailDocument } from "./email-compile";
import {
  parseEmailDocument,
  type EmailDocument,
} from "./email-document";
import type { ProductView } from "./email-compile-blocks";

export { communicationInput };
export type { CommunicationInput };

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
  document: EmailDocument | null;
};

export type CompileContext = {
  businessName: string;
  shopHref?: string;
  productViews?: ProductView[];
};

/** Validate compose input; prefer block document when present. */
export function parseCampaignContent(
  input: CommunicationInput,
  ctx: CompileContext,
): { ok: true; value: ParsedCampaignContent } | { error: string } {
  const subject = input.subject.trim();
  if (!subject) return { error: "Subject is required." };

  let scheduledAt: Date | null = null;
  if (input.scheduledAt) {
    const d = new Date(input.scheduledAt);
    if (Number.isNaN(d.getTime())) return { error: "Schedule time is invalid." };
    if (d.getTime() < Date.now() - 60_000) return { error: "Schedule a time in the future." };
    scheduledAt = d;
  }

  const rawDoc = input.documentJson?.trim();
  let document: EmailDocument | null = null;
  if (rawDoc) {
    try {
      document = parseEmailDocument(JSON.parse(rawDoc));
    } catch {
      return { error: "Email layout is invalid. Refresh and try again." };
    }
    if (!document) return { error: "Email layout is invalid. Refresh and try again." };
  }

  if (document) {
    const body = compileEmailDocument(document, {
      businessName: ctx.businessName,
      preheader: (input.previewText ?? "").trim() || undefined,
      productViews: ctx.productViews,
      shopHref: ctx.shopHref,
    });
    if (!body.includes("<table") || document.blocks.length === 0) {
      return { error: "Add at least one content block to the email." };
    }
    const hero = document.blocks.find((b) => b.type === "hero");
    const button = document.blocks.find((b) => b.type === "button" && b.url.trim());
    return {
      ok: true,
      value: {
        subject,
        previewText: (input.previewText ?? "").trim().slice(0, 200) || null,
        heading: hero && "heading" in hero ? hero.heading?.trim() || null : null,
        body,
        ctaLabel: button && button.type === "button" ? button.label : null,
        ctaUrl: button && button.type === "button" ? button.url : null,
        imageUrl: hero && "imageUrl" in hero ? hero.imageUrl?.trim() || null : null,
        promotionId: input.promotionId?.trim() || null,
        templateKey: (input.templateKey ?? "").trim().slice(0, 40) || null,
        scheduledAt,
        name: subject.slice(0, 80) || "Message",
        document,
      },
    };
  }

  const body = (input.body ?? "").trim();
  if (!campaignBodyHasText(body)) return { error: "Subject and message are required." };
  return {
    ok: true,
    value: {
      subject,
      previewText: (input.previewText ?? "").trim().slice(0, 200) || null,
      heading: (input.heading ?? "").trim() || null,
      body,
      ctaLabel: null,
      ctaUrl: null,
      imageUrl: (input.imageUrl ?? "").trim() || null,
      promotionId: input.promotionId?.trim() || null,
      templateKey: (input.templateKey ?? "").trim().slice(0, 40) || null,
      scheduledAt,
      name: subject.slice(0, 80) || "Message",
      document: null,
    },
  };
}
