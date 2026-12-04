import { escapeHtml } from "@/lib/grow/campaign-html";
import type { EmailBrand, ImageSize, TextAlign } from "./email-document";

export type CartLineView = {
  name: string;
  quantity: number;
  unitPriceLabel: string;
  lineTotalLabel: string;
  imageUrl: string | null;
  optionsLabel?: string | null;
  href?: string;
};

export type CartView = {
  lines: CartLineView[];
  totalLabel?: string;
  checkoutHref?: string;
};

export const CART_THUMB_SIZE_PX: Record<ImageSize, number> = {
  sm: 56,
  md: 72,
  lg: 96,
  full: 120,
};

const FONT = "system-ui,-apple-system,'Segoe UI',Roboto,Helvetica,Arial,sans-serif";
const DEFAULT_BUTTON = "#2e7d3f";
const DEFAULT_BUTTON_TEXT = "#ffffff";

function safeUrl(raw: string | undefined): string | null {
  const u = raw?.trim() ?? "";
  return /^https?:\/\//i.test(u) && !/[\s<>"']/.test(u) ? u : null;
}

function mediaMargin(align: TextAlign): string {
  if (align === "center") return "0 auto";
  if (align === "right") return "0 0 0 auto";
  return "0";
}

function thumb(src: string | null, alt: string, size: number): string {
  const url = src ? safeUrl(src) : null;
  if (url) {
    return `<img src="${escapeHtml(url)}" alt="${escapeHtml(alt)}" width="${size}" height="${size}" style="display:block;width:${size}px;height:${size}px;object-fit:cover;border:0;border-radius:8px" />`;
  }
  return `<div style="width:${size}px;height:${size}px;background:#eee;border-radius:8px;line-height:${size}px;font-size:1px">&nbsp;</div>`;
}

function cartButton(label: string, url: string, brand: EmailBrand, align: TextAlign): string {
  const bg = brand.buttonColor || DEFAULT_BUTTON;
  const fg = brand.buttonTextColor || DEFAULT_BUTTON_TEXT;
  const a = align === "right" ? "right" : align === "center" ? "center" : "left";
  const margin =
    align === "center" ? "16px auto 0" : align === "right" ? "16px 0 0 auto" : "16px 0 0";
  return `<table role="presentation" border="0" cellpadding="0" cellspacing="0" align="${a}" style="margin:${margin}"><tr><td align="center" bgcolor="${escapeHtml(bg)}" style="border-radius:999px;background:${escapeHtml(bg)}"><a href="${escapeHtml(url)}" target="_blank" style="display:inline-block;padding:12px 24px;font-family:${FONT};font-size:16px;font-weight:600;line-height:20px;color:${escapeHtml(fg)};text-decoration:none">${escapeHtml(label)}</a></td></tr></table>`;
}

export type CartBlockOpts = {
  limit?: number;
  imageSize?: ImageSize;
  align?: TextAlign;
  showButton?: boolean;
  buttonLabel?: string;
  showTotal?: boolean;
};

/** Email-safe HTML for a dynamic abandoned-order / cart block. */
export function compileCartHtml(
  block: CartBlockOpts,
  cart: CartView | undefined,
  brand: EmailBrand,
  shopHref?: string,
): string {
  const limit = block.limit ?? 12;
  const size = CART_THUMB_SIZE_PX[block.imageSize ?? "md"];
  const align = block.align ?? "left";
  const lines = (cart?.lines ?? []).slice(0, limit);

  if (lines.length === 0) {
    return `<p style="margin:0;padding:16px;font-family:${FONT};font-size:14px;line-height:20px;color:#888;text-align:${align};border:1px dashed #ddd;border-radius:8px">Items from the abandoned checkout appear here when this email sends.</p>`;
  }

  const thumbPad = align === "right" ? "0 0 14px 12px" : "0 12px 14px 0";
  const rows = lines
    .map((line) => {
      const opts = line.optionsLabel?.trim()
        ? `<div style="font-size:12px;line-height:16px;color:#777;padding-top:2px">${escapeHtml(line.optionsLabel.trim())}</div>`
        : "";
      const detail = `<div style="font-size:13px;line-height:18px;color:#555;padding-top:4px">${line.quantity}&nbsp;×&nbsp;${escapeHtml(line.unitPriceLabel)}&nbsp;·&nbsp;<strong style="color:#1a1a1a">${escapeHtml(line.lineTotalLabel)}</strong></div>`;
      const title = `<div style="font-size:15px;font-weight:600;line-height:20px;color:#1a1a1a">${escapeHtml(line.name)}</div>`;
      const body = `${title}${opts}${detail}`;
      const href = line.href ? safeUrl(line.href) : null;
      const text = href
        ? `<a href="${escapeHtml(href)}" style="color:inherit;text-decoration:none">${body}</a>`
        : body;
      const textTd = `<td valign="top" align="${align}" style="padding:0 0 14px;font-family:${FONT};text-align:${align}">${text}</td>`;
      const thumbTd = `<td width="${size}" valign="top" align="${align}" style="padding:${thumbPad}">${thumb(line.imageUrl, line.name, size)}</td>`;
      return align === "right" ? `<tr>${textTd}${thumbTd}</tr>` : `<tr>${thumbTd}${textTd}</tr>`;
    })
    .join("");

  const showTotal = block.showTotal !== false && cart?.totalLabel;
  const totalAlign = align === "left" ? "right" : align;
  const total = showTotal
    ? `<tr><td colspan="2" align="${totalAlign}" style="padding:8px 0 0;border-top:1px solid #e5e5e5;font-family:${FONT};font-size:16px;font-weight:700;line-height:22px;color:#1a1a1a;text-align:${totalAlign}">Total ${escapeHtml(cart!.totalLabel!)}</td></tr>`
    : "";

  const href = safeUrl(cart?.checkoutHref) ?? safeUrl(shopHref);
  const showBtn = block.showButton !== false && href;
  const label = (block.buttonLabel ?? "Complete order").trim() || "Complete order";
  const btn = showBtn ? cartButton(label, href!, brand, align) : "";

  const inner = `<table role="presentation" width="100%" border="0" cellpadding="0" cellspacing="0">${rows}${total}</table>${btn}`;
  if (align === "left") return inner;

  return `<table role="presentation" border="0" cellpadding="0" cellspacing="0" width="100%" style="max-width:480px;margin:${mediaMargin(align)}" align="${align}"><tr><td align="${align}">${inner}</td></tr></table>`;
}
