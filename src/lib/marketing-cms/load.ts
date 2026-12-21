import { cache } from "react";
import type { Metadata } from "next";
import { prisma } from "@/lib/prisma";
import { SYSTEM_MARKETING_PAGES } from "@/lib/marketing-cms/defaults";
import { parseHomeCopy, type HomeCopy } from "@/lib/marketing-cms/copy";
import { brandedTitle } from "@/lib/seo/branded-title";

export type ResolvedMarketingPage = {
  path: string;
  kind: "SYSTEM" | "CUSTOM";
  title: string;
  seoTitle: string;
  seoDescription: string;
  copy: unknown;
  bodyHtml: string;
  status: "DRAFT" | "PUBLISHED";
  noindex: boolean;
};

function fallbackFor(path: string): ResolvedMarketingPage | null {
  const found = SYSTEM_MARKETING_PAGES.find((page) => page.path === path);
  if (!found) return null;
  return {
    path: found.path,
    kind: "SYSTEM",
    title: found.title,
    seoTitle: found.seoTitle,
    seoDescription: found.seoDescription,
    copy: {},
    bodyHtml: "",
    status: "PUBLISHED",
    noindex: false,
  };
}

export const loadMarketingPage = cache(async (path: string): Promise<ResolvedMarketingPage | null> => {
  const fallback = fallbackFor(path);
  try {
    const row = await prisma.marketingPage.findUnique({ where: { path } });
    if (!row) return fallback;
    return {
      path: row.path,
      kind: row.kind,
      title: row.title || fallback?.title || "",
      seoTitle: row.seoTitle || fallback?.seoTitle || row.title,
      seoDescription: row.seoDescription || fallback?.seoDescription || "",
      copy: row.copy,
      bodyHtml: row.bodyHtml,
      status: row.status,
      noindex: row.noindex,
    };
  } catch (error) {
    console.error("[marketing-cms] load failed", path, error);
    return fallback;
  }
});

export async function marketingMetadata(
  path: string,
  fallback: { title: string; description: string },
): Promise<Metadata> {
  const page = await loadMarketingPage(path);
  const title = page?.seoTitle || fallback.title;
  const description = page?.seoDescription || fallback.description;
  return {
    title: path === "/" ? { absolute: title } : brandedTitle(title),
    description,
    alternates: { canonical: path },
    robots: page?.noindex ? { index: false, follow: false } : undefined,
  };
}

export async function loadHomeCopy(): Promise<HomeCopy> {
  const page = await loadMarketingPage("/");
  return parseHomeCopy(page?.copy);
}

export async function listPublishedCustomPages() {
  try {
    return await prisma.marketingPage.findMany({
      where: { kind: "CUSTOM", status: "PUBLISHED" },
      orderBy: { path: "asc" },
      select: { path: true, updatedAt: true, noindex: true },
    });
  } catch (error) {
    console.error("[marketing-cms] custom page list failed", error);
    return [];
  }
}
