import { escapeHtml } from "@/lib/grow/campaign-html";
import { emailPostalAddressHtml } from "@/lib/email-postal-footer";
import { compileBlock, FONT, type CartView, type ProductView } from "./email-compile-blocks";
import type { EmailDocument } from "./email-document";

export type { ProductView, CartView } from "./email-compile-blocks";

export const UNSUB_PLACEHOLDER = "{{UNSUB_URL}}";

export type CompileOptions = {
  businessName: string;
  /** Replaces {{UNSUB_URL}}. Leave unset to keep the placeholder for send-time substitution. */
  unsubHref?: string;
  preheader?: string;
  productViews?: ProductView[];
  /** Abandoned-checkout lines for cart blocks. */
  cartView?: CartView;
  /** Fallback link for category blocks without their own href. */
  shopHref?: string;
  /** Custom footer HTML (may contain {{UNSUB_URL}}). Overrides the default footer. */
  footerHtml?: string;
};

function defaultFooter(businessName: string): string {
  return `<p style="margin:0 0 6px">Sent by ${escapeHtml(businessName)}.</p><p style="margin:0 0 6px;line-height:18px">${emailPostalAddressHtml(businessName)}</p><p style="margin:0"><a href="${UNSUB_PLACEHOLDER}" style="color:#777">Unsubscribe</a></p>`;
}

/** Compile an EmailDocument to email-safe HTML. Pure: no I/O. */
export function compileEmailDocument(doc: EmailDocument, opts: CompileOptions): string {
  const ctx = {
    brand: doc.brand ?? {},
    productViews: opts.productViews ?? [],
    cartView: opts.cartView,
    shopHref: opts.shopHref,
  };
  const body = doc.blocks.map((b) => compileBlock(b, ctx)).join("\n");
  const pre = opts.preheader?.trim()
    ? `<div style="display:none;max-height:0;overflow:hidden;opacity:0;font-size:1px;line-height:1px;color:#ffffff">${escapeHtml(opts.preheader.trim())}</div>`
    : "";
  const footer = `<tr><td style="padding:20px 24px;font-family:${FONT};font-size:12px;line-height:18px;color:#777">${opts.footerHtml ?? defaultFooter(opts.businessName)}</td></tr>`;
  const html = `<!doctype html>
<html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="margin:0;padding:0;background:#f4f4f4">${pre}
<table role="presentation" width="100%" border="0" cellpadding="0" cellspacing="0" bgcolor="#f4f4f4"><tr><td align="center" style="padding:16px 8px">
<table role="presentation" width="100%" border="0" cellpadding="0" cellspacing="0" bgcolor="#ffffff" style="width:100%;max-width:600px;background:#ffffff;font-family:${FONT}">
${body}
${footer}
</table></td></tr></table></body></html>`;
  return opts.unsubHref ? html.split(UNSUB_PLACEHOLDER).join(escapeHtml(opts.unsubHref)) : html;
}
