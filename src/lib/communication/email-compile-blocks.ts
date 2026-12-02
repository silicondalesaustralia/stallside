import { escapeHtml, sanitizeCampaignHtml } from "@/lib/grow/campaign-html";
import type { EmailBlock, EmailBrand } from "./email-document";

export type ProductView = {
  id: string;
  name: string;
  priceLabel: string;
  imageUrl: string | null;
  href: string;
};

export type BlockContext = {
  brand: EmailBrand;
  productViews: ProductView[];
  /** Fallback link for category blocks without their own href. */
  shopHref?: string;
};

export const FONT = "system-ui,-apple-system,'Segoe UI',Roboto,Helvetica,Arial,sans-serif";
const DEFAULT_BUTTON = "#2e7d3f";
const DEFAULT_BUTTON_TEXT = "#ffffff";
const SPACER_PX = { sm: 12, md: 24, lg: 40 } as const;

function safeUrl(raw: string | undefined, allowMailto = true): string | null {
  const u = raw?.trim() ?? "";
  const re = allowMailto ? /^(https?:\/\/|mailto:)/i : /^https?:\/\//i;
  return re.test(u) && !/[\s<>"']/.test(u) ? u : null;
}

function img(src: string, alt: string, width: number): string {
  return `<img src="${escapeHtml(src)}" alt="${escapeHtml(alt)}" width="${width}" style="display:block;width:100%;max-width:${width}px;height:auto;border:0" />`;
}

function row(inner: string, padding = "0 24px"): string {
  return `<tr><td style="padding:${padding};font-family:${FONT}">${inner}</td></tr>`;
}

function button(label: string, url: string, align: string, brand: EmailBrand): string {
  const bg = brand.buttonColor || DEFAULT_BUTTON;
  const fg = brand.buttonTextColor || DEFAULT_BUTTON_TEXT;
  const full = align === "full";
  const a = `<a href="${escapeHtml(url)}" target="_blank" style="display:block;padding:12px 24px;font-family:${FONT};font-size:16px;font-weight:600;line-height:20px;color:${escapeHtml(fg)};text-decoration:none">${escapeHtml(label)}</a>`;
  const td = `<td align="center" bgcolor="${escapeHtml(bg)}" style="border-radius:999px;background:${escapeHtml(bg)}">${a}</td>`;
  const tableAlign = align === "center" ? "center" : "left";
  return `<table role="presentation" border="0" cellpadding="0" cellspacing="0" ${full ? 'width="100%"' : `align="${tableAlign}"`}><tr>${td}</tr></table>`;
}

function productCell(p: ProductView, width: number): string {
  const image = p.imageUrl && safeUrl(p.imageUrl, false) ? img(p.imageUrl, p.name, width) : "";
  const href = escapeHtml(p.href);
  return `<a href="${href}" style="color:inherit;text-decoration:none">${image}<div style="padding:8px 0 0;font-size:15px;font-weight:600">${escapeHtml(p.name)}</div><div style="font-size:14px;color:#555">${escapeHtml(p.priceLabel)}</div></a>`;
}

function productsGrid(ids: string[], cols: number, views: ProductView[]): string {
  const byId = new Map(views.map((v) => [v.id, v]));
  const items = ids.map((i) => byId.get(i)).filter((v): v is ProductView => Boolean(v));
  if (items.length === 0) return "";
  const cellW = Math.floor((552 - 12 * (cols - 1)) / cols);
  const rows: string[] = [];
  for (let i = 0; i < items.length; i += cols) {
    const slice = items.slice(i, i + cols);
    const cells = slice.map((p) => `<td width="${100 / cols}%" valign="top" style="padding:0 6px 16px">${productCell(p, cellW)}</td>`);
    while (cells.length < cols) cells.push(`<td width="${100 / cols}%"></td>`);
    rows.push(`<tr>${cells.join("")}</tr>`);
  }
  return `<table role="presentation" width="100%" border="0" cellpadding="0" cellspacing="0">${rows.join("")}</table>`;
}

export function compileBlock(block: EmailBlock, ctx: BlockContext): string {
  switch (block.type) {
    case "hero": {
      const src = safeUrl(block.imageUrl, false);
      // Recommended hero image: 1200x600 (2x of 600px width) JPG/PNG, under 200 KB.
      const image = src ? `<!-- hero image: recommended 1200x600 -->\n<tr><td style="font-family:${FONT}">${img(src, block.alt ?? "", 600)}</td></tr>` : "";
      const color = ctx.brand.primaryColor || "#1a1a1a";
      const text = [
        block.heading ? `<h1 style="margin:0 0 8px;font-size:26px;line-height:32px;color:${escapeHtml(color)}">${escapeHtml(block.heading)}</h1>` : "",
        block.subheading ? `<p style="margin:0;font-size:16px;line-height:24px;color:#555">${escapeHtml(block.subheading)}</p>` : "",
      ].join("");
      return image + (text ? row(text, "20px 24px 8px") : "");
    }
    case "text": {
      const html = sanitizeCampaignHtml(block.html);
      return html ? row(`<div style="font-size:16px;line-height:24px;color:#222">${html}</div>`, "8px 24px") : "";
    }
    case "button": {
      const url = safeUrl(block.url);
      if (!url || !block.label.trim()) return "";
      return row(button(block.label.trim(), url, block.align ?? "left", ctx.brand), "12px 24px");
    }
    case "divider":
      return row(`<hr style="border:0;border-top:1px solid #e5e5e5;margin:0" />`, "12px 24px");
    case "image": {
      const src = safeUrl(block.imageUrl, false);
      if (!src) return "";
      const tag = img(src, block.alt ?? "", 600);
      const href = safeUrl(block.href);
      return `<tr><td style="font-family:${FONT}">${href ? `<a href="${escapeHtml(href)}">${tag}</a>` : tag}</td></tr>`;
    }
    case "products": {
      const grid = productsGrid(block.productIds, block.columns ?? 2, ctx.productViews);
      return grid ? row(grid, "12px 18px") : "";
    }
    case "category": {
      const href = safeUrl(block.href) ?? safeUrl(ctx.shopHref);
      const src = safeUrl(block.imageUrl, false);
      const label = block.label?.trim();
      if (!href || (!src && !label)) return "";
      const inner = `${src ? img(src, label ?? "", 552) : ""}${label ? `<div style="padding:8px 0 0;font-size:18px;font-weight:600;color:#1a1a1a">${escapeHtml(label)} &rarr;</div>` : ""}`;
      return row(`<a href="${escapeHtml(href)}" style="text-decoration:none">${inner}</a>`, "12px 24px");
    }
    case "spacer": {
      const h = SPACER_PX[block.size ?? "md"];
      return `<tr><td height="${h}" style="height:${h}px;line-height:${h}px;font-size:1px">&nbsp;</td></tr>`;
    }
  }
}
