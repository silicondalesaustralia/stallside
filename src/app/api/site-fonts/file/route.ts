import { isAllowedGstaticUrl } from "@/lib/storefront/site-fonts-proxy";

export const runtime = "nodejs";

/** Proxy a single fonts.gstatic.com file; reject any other host. */
export async function GET(request: Request) {
  const raw = new URL(request.url).searchParams.get("u") ?? "";
  if (!isAllowedGstaticUrl(raw)) {
    return new Response("Forbidden", { status: 403 });
  }

  try {
    const upstream = await fetch(raw, {
      headers: { Accept: "font/woff2,*/*;q=0.1" },
      next: { revalidate: 604_800 },
    });
    if (!upstream.ok) {
      return new Response("Font unavailable", { status: 502 });
    }
    const type = upstream.headers.get("content-type") || "font/woff2";
    return new Response(upstream.body, {
      headers: {
        "Content-Type": type,
        "Cache-Control": "public, max-age=31536000, immutable",
      },
    });
  } catch (error) {
    console.error("site-fonts file proxy failed", error);
    return new Response("Font unavailable", { status: 502 });
  }
}
