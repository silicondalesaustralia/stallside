import { prisma } from "@/lib/prisma";
import { newClickToken } from "@/lib/grow/campaigns";
import type { EmailDocument } from "./email-document";
import type { ProductView } from "./email-compile-blocks";

async function trackUrl(
  campaignId: string,
  email: string,
  destination: string,
  base: string,
): Promise<string> {
  const click = await prisma.campaignClick.create({
    data: {
      campaignId,
      token: newClickToken(),
      email,
    },
  });
  return `${base}/c/${click.token}?to=${encodeURIComponent(destination)}`;
}

async function trackHrefAttributes(
  html: string,
  campaignId: string,
  email: string,
  base: string,
): Promise<string> {
  const re = /href=(["'])(https?:\/\/[^"']+)\1/gi;
  const matches = [...html.matchAll(re)];
  if (matches.length === 0) return html;
  let out = html;
  for (const m of matches) {
    const full = m[0];
    const quote = m[1]!;
    const dest = m[2]!;
    const tracked = await trackUrl(campaignId, email, dest, base);
    out = out.replace(full, `href=${quote}${tracked}${quote}`);
  }
  return out;
}

/** Clone the document and product views with per-recipient tracked click URLs. */
export async function withTrackedLinks(input: {
  doc: EmailDocument;
  productViews: ProductView[];
  campaignId: string;
  email: string;
  base: string;
}): Promise<{ doc: EmailDocument; productViews: ProductView[] }> {
  const { campaignId, email, base } = input;
  const blocks = [];
  for (const block of input.doc.blocks) {
    if (block.type === "button" && block.url.trim()) {
      blocks.push({
        ...block,
        url: await trackUrl(campaignId, email, block.url.trim(), base),
      });
      continue;
    }
    if (block.type === "category" && block.href?.trim()) {
      blocks.push({
        ...block,
        href: await trackUrl(campaignId, email, block.href.trim(), base),
      });
      continue;
    }
    if ((block.type === "image" || block.type === "logo") && block.href?.trim()) {
      blocks.push({
        ...block,
        href: await trackUrl(campaignId, email, block.href.trim(), base),
      });
      continue;
    }
    if (block.type === "text" && /href=/i.test(block.html)) {
      blocks.push({
        ...block,
        html: await trackHrefAttributes(block.html, campaignId, email, base),
      });
      continue;
    }
    blocks.push(block);
  }

  const productViews: ProductView[] = [];
  for (const p of input.productViews) {
    productViews.push({
      ...p,
      href: await trackUrl(campaignId, email, p.href, base),
    });
  }

  return { doc: { ...input.doc, blocks }, productViews };
}
