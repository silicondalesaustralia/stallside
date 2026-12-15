import { prisma } from "@/lib/prisma";
import { pickMainCategory, productRelativePath } from "@/lib/catalogue/main-category";
import { productLiveWhere } from "@/lib/product-visibility";
import { mapLegacyStandRest } from "./legacy-stand-rest";

export { mapLegacyStandRest };

/**
 * Maps a legacy `/s/{stand}/…` path onto the storefront path (no host).
 * Returns null when this stand path should stay on the farmstand (e.g. /pay),
 * or when a product slug does not exist on the website stand (avoid dumping
 * visitors on `/shop`).
 */
export async function storefrontPathFromLegacyStand(
  standSlug: string,
  pathname: string,
  websiteStandId?: string,
): Promise<string | null> {
  const parts = pathname.split("/").filter(Boolean);
  if (parts[0] !== "s" || !parts[1]) return null;
  const mapped = mapLegacyStandRest(parts.slice(2));
  if (mapped == null || typeof mapped === "string") return mapped;
  const categorySlug = await mainCategorySlugForProduct(
    standSlug,
    mapped.product,
    websiteStandId,
  );
  // Unknown product on the website — keep the farmstand page instead of /shop.
  if (categorySlug === undefined) return null;
  return productRelativePath(mapped.product, categorySlug);
}

/**
 * Main category slug for a live product, or `null` when uncategorised.
 * `undefined` means the product is not on the website stand.
 */
async function mainCategorySlugForProduct(
  standSlug: string,
  productSlug: string,
  websiteStandId?: string,
): Promise<string | null | undefined> {
  try {
    const standKey = standSlug.trim().toLowerCase();
    const productKey = productSlug.trim().toLowerCase();
    const product = await prisma.product.findFirst({
      where: {
        slug: productKey,
        ...productLiveWhere,
        ...(websiteStandId
          ? { standId: websiteStandId }
          : { stand: { slug: standKey } }),
      },
      select: {
        primaryCategoryId: true,
        categoryLinks: { select: { categoryId: true } },
        ownerId: true,
      },
    });
    if (!product) return undefined;
    const categories = await prisma.category.findMany({
      where: { ownerId: product.ownerId, isActive: true },
      orderBy: [{ sortOrder: "asc" }, { title: "asc" }],
      select: { id: true, slug: true, showOnWebsite: true },
    });
    const linked = new Set(product.categoryLinks.map((l) => l.categoryId));
    return pickMainCategory(product.primaryCategoryId, linked, categories)?.slug ?? null;
  } catch (err) {
    console.error("[legacy-stand-path] category lookup failed", standSlug, productSlug, err);
    return undefined;
  }
}
