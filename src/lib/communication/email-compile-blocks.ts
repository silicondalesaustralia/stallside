import { escapeHtml, sanitizeCampaignHtml } from "@/lib/grow/campaign-html";
import type { EmailBlock, EmailBrand, ImageSize, TextAlign } from "./email-document";

export type ProductView = {
  id: string;
  name: string;
  priceLabel: string;
  /** Strikethrough "was" price when on sale. */
  compareAtLabel?: string | null;
  /** e.g. 25 for a "25% off" badge when on sale. */
  percentOff?: number | null;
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
const DEFAULT_SALE_BADGE = "#8a2e2e";
const DEFAULT_SALE_BADGE_TEXT = "#ffffff";
const SPACER_PX = { sm: 12, md: 24, lg: 40 } as const;

/** Content image widths inside the 600px email. */
export const IMAGE_SIZE_PX: Record<ImageSize, number> = {
  sm: 160,
  md: 280,
  lg: 400,
  full: 600,
};

/** Logo widths (smaller than content images). */
export const LOGO_SIZE_PX: Record<ImageSize, number> = {
  sm: 96,
  md: 140,
  lg: 180,
  full: 240,
};

function safeUrl(raw: string | undefined, allowMailto = true): string | null {
  const u = raw?.trim() ?? "";
  const re = allowMailto ? /^(https?:\/\/|mailto:)/i : /^https?:\/\//i;
  return re.test(u) && !/[\s<>"']/.test(u) ? u : null;
}

function img(src: string, alt: string, width: number): string {
  return `<img src="${escapeHtml(src)}" alt="${escapeHtml(alt)}" width="${width}" style="display:block;width:100%;max-width:${width}px;height:auto;border:0" />`;
}

function row(inner: string, padding = "0 24px", align: TextAlign | "left" = "left"): string {
  return `<tr><td align="${align}" style="padding:${padding};font-family:${FONT};text-align:${align}">${inner}</td></tr>`;
}

function button(label: string, url: string, align: string, brand: EmailBrand): string {
  const bg = brand.buttonColor || DEFAULT_BUTTON;
  const fg = brand.buttonTextColor || DEFAULT_BUTTON_TEXT;
  const full = align === "full";
  const a = `<a href="${escapeHtml(url)}" target="_blank" style="display:block;padding:12px 24px;font-family:${FONT};font-size:16px;font-weight:600;line-height:20px;color:${escapeHtml(fg)};text-decoration:none">${escapeHtml(label)}</a>`;
  const td = `<td align="center" bgcolor="${escapeHtml(bg)}" style="border-radius:999px;background:${escapeHtml(bg)}">${a}</td>`;
  const tableAlign = align === "center" || align === "full" ? "center" : align === "right" ? "right" : "left";
  return `<table role="presentation" border="0" cellpadding="0" cellspacing="0" ${full ? 'width="100%"' : `align="${tableAlign}"`}><tr>${td}</tr></table>`;
}

function smallButton(label: string, url: string, brand: EmailBrand): string {
  const bg = brand.buttonColor || DEFAULT_BUTTON;
  const fg = brand.buttonTextColor || DEFAULT_BUTTON_TEXT;
  return `<table role="presentation" border="0" cellpadding="0" cellspacing="0" align="center" style="margin:10px auto 0"><tr><td align="center" bgcolor="${escapeHtml(bg)}" style="border-radius:999px;background:${escapeHtml(bg)}"><a href="${escapeHtml(url)}" target="_blank" style="display:inline-block;padding:8px 16px;font-family:${FONT};font-size:13px;font-weight:600;line-height:16px;color:${escapeHtml(fg)};text-decoration:none">${escapeHtml(label)}</a></td></tr></table>`;
}

/** Square crop so every product card image is the same height in a row. */
function productThumb(src: string | null, alt: string, width: number): string {
  const safe = src ? safeUrl(src, false) : null;
  if (safe) {
    return `<img src="${escapeHtml(safe)}" alt="${escapeHtml(alt)}" width="${width}" height="${width}" style="display:block;width:100%;max-width:${width}px;height:${width}px;object-fit:cover;border:0;margin:0 auto" />`;
  }
  return `<div style="display:block;width:100%;max-width:${width}px;height:${width}px;background:#eee;line-height:${width}px;font-size:1px;margin:0 auto">&nbsp;</div>`;
}

function productPriceHtml(p: ProductView, brand: EmailBrand): string {
  const now = escapeHtml(p.priceLabel);
  const was = p.compareAtLabel?.trim();
  const pct = p.percentOff != null && p.percentOff > 0 ? p.percentOff : null;
  if (!was || pct == null) {
    return `<div style="font-size:14px;line-height:20px;color:#555;padding-bottom:2px;text-align:center">${now}</div>`;
  }
  const bg = escapeHtml(brand.saleBadgeColor || DEFAULT_SALE_BADGE);
  const fg = escapeHtml(brand.saleBadgeTextColor || DEFAULT_SALE_BADGE_TEXT);
  const badge = `<span style="display:inline-block;padding:2px 7px;border-radius:999px;background:${bg};color:${fg};font-size:11px;font-weight:700;line-height:14px;vertical-align:middle">${pct}%&nbsp;off</span>`;
  return `<div style="font-size:14px;line-height:22px;color:#555;padding-bottom:2px;text-align:center"><span style="text-decoration:line-through;color:#999">${escapeHtml(was)}</span>&nbsp;<span style="font-weight:700;color:#1a1a1a">${now}</span>&nbsp;${badge}</div>`;
}

function productCell(
  p: ProductView,
  width: number,
  brand: EmailBrand,
  buttonLabel: string,
  showButton: boolean,
): string {
  const image = productThumb(p.imageUrl, p.name, width);
  const href = escapeHtml(p.href);
  const buy = showButton ? smallButton(buttonLabel, p.href, brand) : "";
  return `<a href="${href}" style="color:inherit;text-decoration:none">${image}<div style="padding:8px 4px 0;font-size:15px;font-weight:600;line-height:20px;min-height:40px;text-align:center">${escapeHtml(p.name)}</div>${productPriceHtml(p, brand)}</a>${buy}`;
}

function productsGrid(
  ids: string[],
  cols: number,
  limit: number,
  views: ProductView[],
  brand: EmailBrand,
  buttonLabel: string,
  showButton: boolean,
): string {
  const byId = new Map(views.map((v) => [v.id, v]));
  const items = ids
    .map((i) => byId.get(i))
    .filter((v): v is ProductView => Boolean(v))
    .slice(0, limit);
  if (items.length === 0) return "";
  const cellW = Math.floor((552 - 12 * (cols - 1)) / cols);
  const rows: string[] = [];
  for (let i = 0; i < items.length; i += cols) {
    const slice = items.slice(i, i + cols);
    const cells = slice.map(
      (p) =>
        `<td width="${100 / cols}%" valign="top" align="center" style="padding:0 6px 16px;text-align:center">${productCell(p, cellW, brand, buttonLabel, showButton)}</td>`,
    );
    while (cells.length < cols) cells.push(`<td width="${100 / cols}%"></td>`);
    rows.push(`<tr>${cells.join("")}</tr>`);
  }
  return `<table role="presentation" width="100%" border="0" cellpadding="0" cellspacing="0">${rows.join("")}</table>`;
}

function sizedImg(
  src: string,
  alt: string,
  size: ImageSize,
  map: Record<ImageSize, number>,
): string {
  const width = map[size];
  return `<img src="${escapeHtml(src)}" alt="${escapeHtml(alt)}" width="${width}" style="display:inline-block;width:100%;max-width:${width}px;height:auto;border:0" />`;
}

export function compileBlock(block: EmailBlock, ctx: BlockContext): string {
  switch (block.type) {
    case "hero": {
      const src = safeUrl(block.imageUrl, false);
      const size = block.imageSize ?? "full";
      const align = block.align ?? "left";
      const image = src
        ? `<!-- hero image: recommended 1200x600 -->\n${row(sizedImg(src, block.alt ?? "", size, IMAGE_SIZE_PX), "0", align)}`
        : "";
      const color = ctx.brand.primaryColor || "#1a1a1a";
      const text = [
        block.heading
          ? `<h1 style="margin:0 0 8px;font-size:26px;line-height:32px;color:${escapeHtml(color)};text-align:${align}">${escapeHtml(block.heading)}</h1>`
          : "",
        block.subheading
          ? `<p style="margin:0;font-size:16px;line-height:24px;color:#555;text-align:${align}">${escapeHtml(block.subheading)}</p>`
          : "",
      ].join("");
      return image + (text ? row(text, "20px 24px 8px", align) : "");
    }
    case "text": {
      const html = sanitizeCampaignHtml(block.html);
      const align = block.align ?? "left";
      return html
        ? row(
            `<div style="font-size:16px;line-height:24px;color:#222;text-align:${align}">${html}</div>`,
            "8px 24px",
            align,
          )
        : "";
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
      const size = block.size ?? "full";
      const align = block.align ?? "center";
      const tag = sizedImg(src, block.alt ?? "", size, IMAGE_SIZE_PX);
      const href = safeUrl(block.href);
      return row(href ? `<a href="${escapeHtml(href)}">${tag}</a>` : tag, "8px 24px", align);
    }
    case "logo": {
      const src = safeUrl(block.imageUrl, false);
      if (!src) return "";
      const size = block.size ?? "md";
      const align = block.align ?? "center";
      const tag = sizedImg(src, block.alt ?? "", size, LOGO_SIZE_PX);
      const href = safeUrl(block.href) ?? safeUrl(ctx.shopHref);
      return row(href ? `<a href="${escapeHtml(href)}">${tag}</a>` : tag, "16px 24px 8px", align);
    }
    case "products": {
      const limit = block.limit ?? Math.min(6, Math.max(1, block.productIds.length || 6));
      const grid = productsGrid(
        block.productIds,
        block.columns ?? 2,
        limit,
        ctx.productViews,
        ctx.brand,
        (block.buttonLabel ?? "Shop").trim() || "Shop",
        block.showButton !== false,
      );
      return grid ? row(grid, "12px 18px") : "";
    }
    case "category": {
      const href = safeUrl(block.href) ?? safeUrl(ctx.shopHref);
      const src = safeUrl(block.imageUrl, false);
      const label = block.label?.trim();
      const align = block.align ?? "left";
      if (!href || (!src && !label)) return "";
      const inner = `${src ? img(src, label ?? "", 552) : ""}${label ? `<div style="padding:8px 0 0;font-size:18px;font-weight:600;color:#1a1a1a;text-align:${align}">${escapeHtml(label)} &rarr;</div>` : ""}`;
      return row(`<a href="${escapeHtml(href)}" style="text-decoration:none">${inner}</a>`, "12px 24px", align);
    }
    case "spacer": {
      const h = SPACER_PX[block.size ?? "md"];
      return `<tr><td height="${h}" style="height:${h}px;line-height:${h}px;font-size:1px">&nbsp;</td></tr>`;
    }
  }
}
