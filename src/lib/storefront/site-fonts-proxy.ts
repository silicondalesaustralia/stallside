const GSTATIC_HOST = "fonts.gstatic.com";
const GOOGLE_CSS = "https://fonts.googleapis.com/css2";

/** Only allow proxying Google Fonts CSS query strings (family=…&display=…). */
export function googleFontsCssUrl(searchParams: URLSearchParams): string | null {
  const family = searchParams.getAll("family");
  if (family.length === 0) return null;
  const out = new URL(GOOGLE_CSS);
  for (const f of family) out.searchParams.append("family", f);
  const display = searchParams.get("display");
  out.searchParams.set("display", display || "swap");
  return out.toString();
}

/** Rewrite gstatic font URLs in CSS to our same-origin file proxy. */
export function rewriteFontCss(css: string, fileProxyPath: string): string {
  return css.replace(
    /url\((['"]?)(https:\/\/fonts\.gstatic\.com\/[^)'"]+)\1\)/g,
    (_m, _q, url: string) => `url(${fileProxyPath}?u=${encodeURIComponent(url)})`,
  );
}

export function isAllowedGstaticUrl(raw: string): boolean {
  try {
    const u = new URL(raw);
    return u.protocol === "https:" && u.hostname === GSTATIC_HOST;
  } catch {
    return false;
  }
}
