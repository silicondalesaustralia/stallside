import { prisma } from "@/lib/prisma";
import type { CartMode } from "@/generated/prisma/client";
import { ensureStorefront } from "@/lib/catalogue/storefront";
import { loadPrimaryCustomHostname } from "@/lib/domains/resolve";
import { getCanonicalStorefrontUrl } from "@/lib/domains/preferred-origin";
import { pickWebsiteStand } from "@/lib/storefront/website-stand";
import { standCheckoutUrl } from "@/lib/stand-qr";
import { storefrontSubdomainPrimaryEnabled } from "@/lib/tenancy/public-url";
import { farmstandRootPath, withCartModePath } from "./paths";

/**
 * Public farmstand on the seller host — only after the website is Published (Pro).
 * Until then Free (and unpublished Pro) keep `vendl.app/s/{stand}`.
 */
export async function farmstandSubdomainBase(standSlug: string): Promise<string | null> {
  if (!storefrontSubdomainPrimaryEnabled()) return null;
  const slug = standSlug.trim().toLowerCase();
  const stand = await prisma.stand.findUnique({
    where: { slug },
    select: { id: true, ownerId: true, isActive: true, name: true, owner: { select: { businessName: true } } },
  });
  if (!stand?.isActive) return null;
  const storefront =
    (await prisma.storefront.findUnique({
      where: { ownerId: stand.ownerId },
      select: { id: true, slug: true, isPublished: true, draftConfig: true },
    })) ?? (await ensureStorefront(stand.ownerId, stand.owner.businessName || stand.name));
  if (!storefront.isPublished) return null;
  const stands = await prisma.stand.findMany({
    where: { ownerId: stand.ownerId },
    orderBy: { createdAt: "asc" },
    select: { id: true },
  });
  const isMain = pickWebsiteStand(stands, storefront.draftConfig)?.id === stand.id;
  const primaryCustomHostname = await loadPrimaryCustomHostname(storefront.id);
  return getCanonicalStorefrontUrl(
    { slug: storefront.slug, primaryCustomHostname },
    farmstandRootPath(slug, isMain),
  );
}

/** The farmstand's home, falling back to `vendl.app/s/{stand}` until Publish. Never throws. */
export async function standFarmstandBase(standSlug: string): Promise<string> {
  try {
    const base = await farmstandSubdomainBase(standSlug);
    if (base) return base;
  } catch (err) {
    console.error("[farmstand] public host lookup failed; using the vendl.app/s link", standSlug, err);
  }
  return standCheckoutUrl(standSlug);
}

/** Where a stand's QR code and "view shop" links open. */
export async function standFarmstandUrl(
  standSlug: string,
  cartMode: CartMode | "PRODUCT" | "CUSTOMER_CHOICE" = "PRODUCT",
): Promise<string> {
  return withCartModePath(await standFarmstandBase(standSlug), cartMode);
}

/** Product page on the farmstand: `{host}/farmstand/{product}` (or `/farmstand/{stand}/{product}`). */
export async function productFarmstandUrl(
  standSlug: string,
  productSlug: string,
): Promise<string> {
  const base = await standFarmstandBase(standSlug);
  const product = encodeURIComponent(productSlug.trim().toLowerCase());
  return `${base.replace(/\/$/, "")}/${product}`;
}
