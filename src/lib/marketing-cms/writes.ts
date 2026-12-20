import type { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import { sanitizeBlogHtml } from "@/lib/blog/sanitize-blog-html";
import { HTML_OVERRIDE_PATHS } from "@/lib/marketing-cms/defaults";
import { isCustomMarketingPath, normalizeMarketingPath } from "@/lib/marketing-cms/reserved";
import { revalidateMarketing } from "@/lib/marketing-cms/revalidate";
import { withLockedRobotsDisallow } from "@/lib/marketing-cms/reserved";

export class MarketingCmsError extends Error {}

function cleanPathList(values: string[]): string[] {
  return [...new Set(values.map(normalizeMarketingPath).filter(Boolean))];
}

export async function updateMarketingPage(input: {
  path: string;
  title?: string;
  seoTitle?: string;
  seoDescription?: string;
  copy?: unknown;
  bodyHtml?: string;
  noindex?: boolean;
}) {
  const path = normalizeMarketingPath(input.path);
  const existing = await prisma.marketingPage.findUnique({ where: { path } });
  if (!existing) throw new MarketingCmsError("Page not found");
  const bodyHtml =
    input.bodyHtml === undefined
      ? undefined
      : HTML_OVERRIDE_PATHS.has(path) || existing.kind === "CUSTOM"
        ? sanitizeBlogHtml(input.bodyHtml)
        : existing.bodyHtml;
  const page = await prisma.marketingPage.update({
    where: { path },
    data: {
      title: input.title?.trim() ?? undefined,
      seoTitle: input.seoTitle?.trim() ?? undefined,
      seoDescription: input.seoDescription?.trim() ?? undefined,
      copy: input.copy === undefined ? undefined : (input.copy as Prisma.InputJsonValue),
      bodyHtml,
      noindex: input.noindex,
    },
  });
  revalidateMarketing(path);
  return page;
}

export async function createCustomMarketingPage(input: {
  path: string;
  title: string;
  seoTitle?: string;
  seoDescription?: string;
  bodyHtml?: string;
}) {
  const path = normalizeMarketingPath(input.path);
  if (!isCustomMarketingPath(path)) {
    throw new MarketingCmsError("Path is reserved or invalid. Use a single slug like /makers.");
  }
  const title = input.title.trim();
  if (title.length < 2) throw new MarketingCmsError("Title is required");
  const page = await prisma.marketingPage.create({
    data: {
      path,
      kind: "CUSTOM",
      title,
      seoTitle: (input.seoTitle ?? title).trim(),
      seoDescription: (input.seoDescription ?? "").trim(),
      bodyHtml: sanitizeBlogHtml(input.bodyHtml ?? ""),
      status: "DRAFT",
    },
  });
  revalidateMarketing(path);
  return page;
}

export async function setMarketingPageStatus(path: string, status: "DRAFT" | "PUBLISHED") {
  const normalized = normalizeMarketingPath(path);
  const existing = await prisma.marketingPage.findUnique({ where: { path: normalized } });
  if (!existing) throw new MarketingCmsError("Page not found");
  if (existing.kind === "SYSTEM" && status === "DRAFT") {
    throw new MarketingCmsError("System pages stay published. Use noindex to hide them from search.");
  }
  const page = await prisma.marketingPage.update({
    where: { path: normalized },
    data: { status },
  });
  revalidateMarketing(normalized);
  return page;
}

export async function updatePlatformSeo(input: {
  robotsAllow?: string[];
  robotsDisallow?: string[];
  sitemapExtraPaths?: string[];
  sitemapExcludePaths?: string[];
}) {
  const current = await prisma.platformSeoSettings.upsert({
    where: { id: "default" },
    update: {},
    create: { id: "default" },
  });
  const row = await prisma.platformSeoSettings.update({
    where: { id: "default" },
    data: {
      robotsAllow: input.robotsAllow ? cleanPathList(input.robotsAllow) : current.robotsAllow,
      robotsDisallow: input.robotsDisallow
        ? withLockedRobotsDisallow(cleanPathList(input.robotsDisallow))
        : current.robotsDisallow,
      sitemapExtraPaths: input.sitemapExtraPaths
        ? cleanPathList(input.sitemapExtraPaths)
        : current.sitemapExtraPaths,
      sitemapExcludePaths: input.sitemapExcludePaths
        ? cleanPathList(input.sitemapExcludePaths)
        : current.sitemapExcludePaths,
    },
  });
  revalidateMarketing();
  return row;
}
