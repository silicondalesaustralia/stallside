import type { MetadataRoute } from "next";
import { headers } from "next/headers";
import { SITE_URL } from "@/lib/legal";
import { NOISY_SCRAPER_USER_AGENTS } from "@/lib/seo/noisy-scrapers";
import { isIndexableMarketingHost } from "@/lib/seo/platform-indexing";
import { isCrawlableStagingHost } from "@/lib/seo/staging-noindex";
import { publicHostnameFromHeaders } from "@/lib/tenancy/request-hostname";
import { loadPlatformSeo } from "@/lib/marketing-cms/seo-settings";

/** Only vendl.app serves marketing robots + sitemap. Seller hosts use /shop/[slug]/robots.txt. */
export default async function robots(): Promise<MetadataRoute.Robots> {
  const host = publicHostnameFromHeaders(await headers());

  if (!isIndexableMarketingHost(host) && !isCrawlableStagingHost(host)) {
    return {
      rules: { userAgent: "*", disallow: "/" },
    };
  }

  const seo = await loadPlatformSeo();
  return {
    rules: [
      {
        userAgent: "*",
        allow: seo.robotsAllow,
        disallow: seo.robotsDisallow,
      },
      {
        userAgent: [...NOISY_SCRAPER_USER_AGENTS],
        disallow: "/",
      },
    ],
    sitemap: `${SITE_URL}/sitemap.xml`,
  };
}
