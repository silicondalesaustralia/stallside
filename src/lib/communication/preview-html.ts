import { campaignBodyToEmailHtml, escapeHtml } from "@/lib/grow/campaign-html";
import { emailPostalAddressHtml } from "@/lib/email-postal-footer";

export type CampaignPreviewInput = {
  businessName: string;
  subject: string;
  previewText: string;
  heading: string;
  body: string;
  imageUrl: string;
  ctaLabel: string;
  ctaUrl: string;
};

/** Same shape as the campaign send template, for the composer live preview. */
export function buildCampaignPreviewHtml(input: CampaignPreviewInput): string {
  const bodyHtml = campaignBodyToEmailHtml(input.body);
  const headingHtml = input.heading.trim()
    ? `<h1 style="font-size:22px;margin:0 0 12px">${escapeHtml(input.heading.trim())}</h1>`
    : "";
  const imageHtml =
    input.imageUrl.trim() && /^https:\/\//i.test(input.imageUrl.trim())
      ? `<p style="margin:0 0 16px"><img src="${escapeHtml(input.imageUrl.trim())}" alt="" style="max-width:100%;height:auto;border-radius:8px"/></p>`
      : "";
  const label = input.ctaLabel.trim();
  const url = input.ctaUrl.trim();
  const ctaHtml =
    label && url
      ? `<p style="margin:24px 0"><a href="${escapeHtml(url)}" style="background:#2e7d3f;color:#fff;padding:12px 18px;border-radius:999px;text-decoration:none;font-weight:600;display:inline-block">${escapeHtml(label)}</a></p>`
      : "";

  return `
    <div style="font-family:system-ui,sans-serif;line-height:1.5;color:#182C1B;max-width:560px;margin:0 auto">
      <p style="font-size:12px;color:#666;margin:0 0 12px">${escapeHtml(input.businessName || "Your business")}</p>
      ${imageHtml}
      ${headingHtml}
      <div>${bodyHtml || `<p style="color:#999">Your message will show here.</p>`}</div>
      ${ctaHtml}
      <hr style="border:none;border-top:1px solid #ddd;margin:28px 0"/>
      <p style="font-size:12px;color:#666;margin:0;line-height:18px">
        You're receiving this because you shopped with ${escapeHtml(input.businessName || "this business")} or opted in.
        <br>${emailPostalAddressHtml(input.businessName || "Your business")}
        <br><a href="#">Unsubscribe</a>
      </p>
    </div>
  `;
}
