import { CartMode, StorefrontDomainStatus } from "@/generated/prisma/client";
import { isDemoStandSlug, isWebsiteDemoStandSlug } from "@/lib/demo";
import { pickWebsiteStand } from "@/lib/storefront/website-stand";

/**
 * Known test / scratch stands that must never appear in the platform sitemap.
 * Add more via `SITEMAP_EXCLUDED_STAND_SLUGS=slug-a,slug-b`, or any `test-*` slug.
 */
const HARD_EXCLUDED_STAND_SLUGS = new Set([
  "test-customer-choice",
  "alexa-s-egg-stand",
  "alexa-s-egg-stand-2",
  "alexa-s-egg-stand-3",
  "alexa-s-egg-stand-4",
]);

/** Extra exclusions from `SITEMAP_EXCLUDED_STAND_SLUGS=slug-a,slug-b`. */
function envExcludedStandSlugs(): Set<string> {
  const raw = process.env.SITEMAP_EXCLUDED_STAND_SLUGS?.trim();
  if (!raw) return new Set();
  return new Set(
    raw
      .split(",")
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean),
  );
}

/**
 * Test / demo stand flag for the platform sitemap.
 * True for hardcoded test accounts, `test-*` slugs, demo env stands, and env overrides.
 */
export function isExcludedFromPlatformSitemap(slug: string): boolean {
  const key = slug.trim().toLowerCase();
  if (!key) return true;
  if (HARD_EXCLUDED_STAND_SLUGS.has(key)) return true;
  if (envExcludedStandSlugs().has(key)) return true;
  if (isDemoStandSlug(key) || isWebsiteDemoStandSlug(key)) return true;
  if (key.startsWith("test-")) return true;
  return false;
}

export type SitemapStandRow = {
  id: string;
  slug: string;
  cartMode: CartMode;
  owner: {
    storefront: {
      isPublished: boolean;
      draftConfig: unknown;
      domains: { id: string }[];
    } | null;
    stands: { id: string }[];
  };
};

/**
 * Apex `/s/{slug}` URLs that redirect (custom domain, published website, or
 * customer-choice → /pay) must not appear in the platform sitemap.
 */
export function standBelongsInPlatformSitemap(stand: SitemapStandRow): boolean {
  if (isExcludedFromPlatformSitemap(stand.slug)) return false;
  if (stand.cartMode === CartMode.CUSTOMER_CHOICE) return false;

  const storefront = stand.owner.storefront;
  if (!storefront) return true;

  if (storefront.domains.length > 0) return false;

  if (
    storefront.isPublished &&
    pickWebsiteStand(stand.owner.stands, storefront.draftConfig)?.id === stand.id
  ) {
    return false;
  }

  return true;
}

/** Prisma `where` fragment: active custom domains on a storefront. */
export const activeCustomDomainSelect = {
  where: {
    type: "CUSTOM" as const,
    status: StorefrontDomainStatus.ACTIVE,
  },
  select: { id: true },
};
