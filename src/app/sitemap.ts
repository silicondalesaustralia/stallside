import type { MetadataRoute } from "next";
import { SITE_URL } from "@/lib/legal";
import { prisma } from "@/lib/prisma";
import { newsIndexPath } from "@/lib/farms-stand-news";
import {
  authorsIndexPath,
  editorialPolicyPath,
  guidesIndexPath,
} from "@/lib/blog/paths";
import { blogSitemapEntries } from "@/lib/blog/sitemap-entries";
import { isReservedProductSlug } from "@/lib/slug";
import {
  standCatalogPath,
  standProductPath,
} from "@/lib/stand-seo";
import { businessPageProductWhere } from "@/lib/product-visibility";
import {
  AU_HUB_PATH,
  US_HUB_PATH,
  councilsPath,
  localAgenciesPath,
  isPageIndexable,
  jurisdictionPathFor,
  loadAllAuJurisdictionRecords,
  loadAllUsJurisdictionRecords,
  loadJurisdictionCouncils,
} from "@/lib/jurisdictions";
import { getPublishedMarkets } from "@/lib/sell";
import { getAllFeatures } from "@/lib/features";
import {
  activeCustomDomainSelect,
  standBelongsInPlatformSitemap,
} from "@/lib/seo/sitemap-stands";
import { listPublishedCustomPages, loadMarketingPage } from "@/lib/marketing-cms/load";
import { loadPlatformSeo } from "@/lib/marketing-cms/seo-settings";
import { SYSTEM_MARKETING_PAGES } from "@/lib/marketing-cms/defaults";

/** Refresh storefront URLs hourly so new stands/products show up for crawlers. */
export const revalidate = 3600;

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const lastModified = new Date();
  const marketing = [
    "",
    "/sell",
    "/features",
    "/stall",
    "/pre-orders",
    "/pre-orders/bakers",
    "/pre-orders/farm-stalls",
    "/pre-orders/firewood",
    "/stall/farm-gate",
    "/stall/honesty-parking",
    "/stall/campsites",
    "/stall/community-fridges",
    "/about",
    "/testimonials-and-gallery",
    "/featured-on",
    "/changelog",
    "/contact",
    "/privacy",
    "/terms",
    newsIndexPath(),
    guidesIndexPath(),
    authorsIndexPath(),
    editorialPolicyPath(),
  ] as const;

  const entries: MetadataRoute.Sitemap = marketing.map((path) => ({
    url: `${SITE_URL}${path}`,
    lastModified,
    changeFrequency: path === "" || path === "/sell" ? "weekly" : "monthly",
    priority: path === "" ? 1 : path === "/sell" ? 0.8 : 0.6,
  }));

  for (const feature of getAllFeatures()) {
    entries.push({
      url: `${SITE_URL}/features/${feature.slug}`,
      lastModified,
      changeFrequency: "monthly",
      priority: 0.6,
    });
  }

  for (const market of getPublishedMarkets()) {
    entries.push({
      url: `${SITE_URL}/sell/${market.slug}`,
      lastModified,
      changeFrequency: "monthly",
      priority: 0.7,
    });
  }

  const publishedAu = loadAllAuJurisdictionRecords().filter(isPageIndexable);
  if (publishedAu.length > 0) {
    entries.push({
      url: `${SITE_URL}${AU_HUB_PATH}`,
      lastModified,
      changeFrequency: "weekly",
      priority: 0.7,
    });
    for (const record of publishedAu) {
      entries.push({
        url: `${SITE_URL}${jurisdictionPathFor(record)}`,
        lastModified: new Date(record.meta.last_verified),
        changeFrequency: "monthly",
        priority: 0.7,
      });
      entries.push({
        url: `${SITE_URL}${councilsPath(record.slug)}`,
        lastModified: new Date(record.meta.last_verified),
        changeFrequency: "monthly",
        priority: 0.5,
      });
    }
  }

  const publishedUs = loadAllUsJurisdictionRecords().filter(isPageIndexable);
  if (publishedUs.length > 0) {
    entries.push({
      url: `${SITE_URL}${US_HUB_PATH}`,
      lastModified,
      changeFrequency: "weekly",
      priority: 0.7,
    });
    for (const record of publishedUs) {
      entries.push({
        url: `${SITE_URL}${jurisdictionPathFor(record)}`,
        lastModified: new Date(record.meta.last_verified),
        changeFrequency: "monthly",
        priority: 0.7,
      });
      if (loadJurisdictionCouncils(record.code, "US")) {
        entries.push({
          url: `${SITE_URL}${localAgenciesPath(record.slug)}`,
          lastModified: new Date(record.meta.last_verified),
          changeFrequency: "monthly",
          priority: 0.5,
        });
      }
    }
  }

  entries.push(...(await blogSitemapEntries()));

  try {
    const stands = await prisma.stand.findMany({
      where: { isActive: true },
      select: {
        id: true,
        slug: true,
        cartMode: true,
        updatedAt: true,
        products: {
          where: businessPageProductWhere,
          select: { slug: true, updatedAt: true },
        },
        owner: {
          select: {
            storefront: {
              select: {
                isPublished: true,
                draftConfig: true,
                domains: activeCustomDomainSelect,
              },
            },
            stands: {
              select: { id: true },
              orderBy: { createdAt: "asc" },
            },
          },
        },
      },
      orderBy: { updatedAt: "desc" },
    });

    for (const stand of stands) {
      // Skip custom-domain / published-website / test / /pay-redirect stands.
      if (!standBelongsInPlatformSitemap(stand)) continue;

      entries.push({
        url: `${SITE_URL}${standCatalogPath(encodeURIComponent(stand.slug))}`,
        lastModified: stand.updatedAt,
        changeFrequency: "daily",
        priority: 0.8,
      });

      for (const product of stand.products) {
        if (!product.slug || isReservedProductSlug(product.slug)) continue;
        entries.push({
          url: `${SITE_URL}${standProductPath(encodeURIComponent(stand.slug), encodeURIComponent(product.slug))}`,
          lastModified: product.updatedAt,
          changeFrequency: "daily",
          priority: 0.7,
        });
      }
    }
  } catch (error) {
    console.error("Sitemap stand query failed", error);
  }

  const [customPages, seo, systemPages] = await Promise.all([
    listPublishedCustomPages(),
    loadPlatformSeo(),
    Promise.all(SYSTEM_MARKETING_PAGES.map((page) => loadMarketingPage(page.path))),
  ]);

  for (const page of customPages) {
    if (page.noindex) continue;
    entries.push({
      url: `${SITE_URL}${page.path}`,
      lastModified: page.updatedAt,
      changeFrequency: "monthly",
      priority: 0.5,
    });
  }

  const seen = new Set(entries.map((entry) => entry.url));
  for (const path of seo.sitemapExtraPaths) {
    const url = `${SITE_URL}${path === "/" ? "" : path}`;
    if (seen.has(url)) continue;
    seen.add(url);
    entries.push({
      url,
      lastModified,
      changeFrequency: "monthly",
      priority: 0.5,
    });
  }

  const excluded = new Set(seo.sitemapExcludePaths);
  for (const page of systemPages) {
    if (page?.noindex) excluded.add(page.path);
  }

  return entries.filter((entry) => {
    const path = entry.url.replace(SITE_URL, "") || "/";
    return !excluded.has(path);
  });
}
