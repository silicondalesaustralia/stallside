import { googleFontsCssUrl, rewriteFontCss } from "@/lib/storefront/site-fonts-proxy";

export const runtime = "nodejs";

/** Same-origin Google Fonts CSS so storefront visitors never contact Google. */
export async function GET(request: Request) {
  const cssUrl = googleFontsCssUrl(new URL(request.url).searchParams);
  if (!cssUrl) {
    return new Response("Missing family", { status: 400 });
  }

  try {
    const upstream = await fetch(cssUrl, {
      headers: {
        // Request woff2 faces; without a browser UA Google may return ttf.
        "User-Agent":
          "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
        Accept: "text/css,*/*;q=0.1",
      },
      next: { revalidate: 86_400 },
    });
    if (!upstream.ok) {
      return new Response("Font CSS unavailable", { status: 502 });
    }
    const raw = await upstream.text();
    const origin = new URL(request.url).origin;
    const css = rewriteFontCss(raw, `${origin}/api/site-fonts/file`);
    return new Response(css, {
      headers: {
        "Content-Type": "text/css; charset=utf-8",
        "Cache-Control": "public, max-age=86400, stale-while-revalidate=604800",
      },
    });
  } catch (error) {
    console.error("site-fonts css proxy failed", error);
    return new Response("Font CSS unavailable", { status: 502 });
  }
}
