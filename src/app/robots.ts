import type { MetadataRoute } from "next";
import { headers } from "next/headers";
import { SITE_URL } from "@/lib/legal";
import { publicHostnameFromHeaders } from "@/lib/tenancy/request-hostname";
import { isIndexableMarketingHost } from "@/lib/seo/platform-indexing";

/** Only vendl.app / www serve an allowlist robots + sitemap. All other platform hosts disallow. */
export default async function robots(): Promise<MetadataRoute.Robots> {
  const host = publicHostnameFromHeaders(await headers());

  if (!isIndexableMarketingHost(host)) {
    return {
      rules: { userAgent: "*", disallow: "/" },
    };
  }

  return {
    rules: {
      userAgent: "*",
      allow: "/",
      disallow: [
        "/dashboard",
        "/admin",
        "/api",
        "/login",
        "/onboarding",
        "/checkout",
        "/s/*/cart",
      ],
    },
    sitemap: `${SITE_URL}/sitemap.xml`,
  };
}
