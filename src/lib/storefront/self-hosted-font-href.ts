const GOOGLE_CSS = "https://fonts.googleapis.com/css2";

/** Rewrite a Google Fonts CSS URL to our same-origin proxy (visitor never hits Google). */
export function toSelfHostedFontHref(href: string | null | undefined): string | null {
  if (!href) return null;
  if (href.startsWith("/api/site-fonts/")) return href;
  if (!href.startsWith(GOOGLE_CSS)) return href;
  try {
    const query = new URL(href).searchParams.toString();
    return query ? `/api/site-fonts/css?${query}` : null;
  } catch {
    return null;
  }
}

export function selfHostedFontHrefs(hrefs: Array<string | null | undefined>): string[] {
  return hrefs
    .map(toSelfHostedFontHref)
    .filter((href, i, all): href is string => Boolean(href) && all.indexOf(href) === i);
}
