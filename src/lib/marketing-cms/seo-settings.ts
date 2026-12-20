import { cache } from "react";
import { prisma } from "@/lib/prisma";
import {
  DEFAULT_ROBOTS_ALLOW,
  DEFAULT_ROBOTS_DISALLOW,
} from "@/lib/marketing-cms/defaults";
import { normalizeMarketingPath, withLockedRobotsDisallow } from "@/lib/marketing-cms/reserved";

export { withLockedRobotsDisallow };

export type PlatformSeo = {
  robotsAllow: string[];
  robotsDisallow: string[];
  sitemapExtraPaths: string[];
  sitemapExcludePaths: string[];
};

export const loadPlatformSeo = cache(async (): Promise<PlatformSeo> => {
  try {
    const row = await prisma.platformSeoSettings.findUnique({ where: { id: "default" } });
    if (!row) {
      return {
        robotsAllow: DEFAULT_ROBOTS_ALLOW,
        robotsDisallow: DEFAULT_ROBOTS_DISALLOW,
        sitemapExtraPaths: [],
        sitemapExcludePaths: [],
      };
    }
    return {
      robotsAllow: row.robotsAllow.length ? row.robotsAllow : DEFAULT_ROBOTS_ALLOW,
      robotsDisallow: withLockedRobotsDisallow(
        row.robotsDisallow.length ? row.robotsDisallow : DEFAULT_ROBOTS_DISALLOW,
      ),
      sitemapExtraPaths: row.sitemapExtraPaths.map(normalizeMarketingPath).filter(Boolean),
      sitemapExcludePaths: row.sitemapExcludePaths.map(normalizeMarketingPath).filter(Boolean),
    };
  } catch (error) {
    console.error("[marketing-cms] seo settings load failed", error);
    return {
      robotsAllow: DEFAULT_ROBOTS_ALLOW,
      robotsDisallow: DEFAULT_ROBOTS_DISALLOW,
      sitemapExtraPaths: [],
      sitemapExcludePaths: [],
    };
  }
});
