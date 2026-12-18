import type { MetadataRoute } from "next";
import { headers } from "next/headers";
import { SITE_URL } from "@/lib/legal";
import { NOISY_SCRAPER_USER_AGENTS } from "@/lib/seo/noisy-scrapers";
import { isIndexableMarketingHost } from "@/lib/seo/platform-indexing";
import { publicHostnameFromHeaders } from "@/lib/tenancy/request-hostname";

/** Only vendl.app serves marketing robots + sitemap. Seller hosts use /shop/[slug]/robots.txt. */
export default async function robots(): Promise<MetadataRoute.Robots> {
  const host = publicHostnameFromHeaders(await headers());

  if (!isIndexableMarketingHost(host)) {
    return {
      rules: { userAgent: "*", disallow: "/" },
    };
  }

  return {
    rules: [
      {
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
          "/studio-preview",
          "/craft-preview",
          "/puck-preview",
          "/*?draft=1",
        ],
      },
      {
        userAgent: [...NOISY_SCRAPER_USER_AGENTS],
        disallow: "/",
      },
    ],
    sitemap: `${SITE_URL}/sitemap.xml`,
  };
}
