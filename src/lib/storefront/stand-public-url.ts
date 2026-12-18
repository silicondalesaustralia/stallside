import { prisma } from "@/lib/prisma";
import { ensureStorefront } from "@/lib/catalogue/storefront";
import { loadPrimaryCustomHostname } from "@/lib/domains/resolve";
import { getCanonicalStorefrontUrl } from "@/lib/domains/preferred-origin";
import { shopPagePath, shopProductPath } from "@/lib/storefront/paths";

export type StorefrontPublicSite = {
  storefrontSlug: string;
  primaryCustomHostname: string | null;
  published: boolean;
};

/** Owner's shop host (subdomain or custom domain). Creates the storefront row when missing. */
export async function storefrontPublicSiteForOwner(
  ownerId: string,
  businessName: string,
): Promise<StorefrontPublicSite> {
  const storefront = await ensureStorefront(ownerId, businessName);
  return {
    storefrontSlug: storefront.slug,
    primaryCustomHostname: await loadPrimaryCustomHostname(storefront.id),
    published: storefront.isPublished,
  };
}

export function storefrontPublicUrl(site: StorefrontPublicSite, path: string): string {
  return getCanonicalStorefrontUrl(
    { slug: site.storefrontSlug, primaryCustomHostname: site.primaryCustomHostname },
    path,
  );
}

/**
 * Website product URL after Publish — `https://{sub|custom}/products/…`.
 * Null until Publish so Free (and unpublished Pro) only use farmstand `/s/…` links.
 */
export async function productPublicUrl(opts: {
  ownerId: string;
  businessName: string;
  standSlug: string;
  productSlug: string;
  categorySlug?: string | null;
}): Promise<string | null> {
  try {
    const site = await storefrontPublicSiteForOwner(opts.ownerId, opts.businessName);
    if (!site.published) return null;
    return storefrontPublicUrl(
      site,
      shopProductPath(
        site.storefrontSlug,
        { slug: opts.productSlug, categorySlug: opts.categorySlug },
        false,
        "",
      ),
    );
  } catch (err) {
    console.error("[productPublicUrl] storefront lookup failed", err);
    return null;
  }
}

/** Shop catalogue home on the owner's public host — only after Publish. */
export async function shopPublicUrl(ownerId: string, businessName: string): Promise<string | null> {
  try {
    const site = await storefrontPublicSiteForOwner(ownerId, businessName);
    if (!site.published) return null;
    return storefrontPublicUrl(site, shopPagePath(site.storefrontSlug, "shop", false, ""));
  } catch (err) {
    console.error("[shopPublicUrl] storefront lookup failed", err);
    return null;
  }
}

/** Resolve a stand's owner shop host for dashboard "view on site" links. */
export async function storefrontPublicSiteForStand(
  standSlug: string,
): Promise<StorefrontPublicSite | null> {
  const stand = await prisma.stand.findUnique({
    where: { slug: standSlug.trim().toLowerCase() },
    select: {
      isActive: true,
      name: true,
      ownerId: true,
      owner: { select: { businessName: true } },
    },
  });
  if (!stand?.isActive) return null;
  return storefrontPublicSiteForOwner(
    stand.ownerId,
    stand.owner.businessName || stand.name,
  );
}
