import { prisma } from "@/lib/prisma";
import { formatMoney } from "@/lib/money";
import { appBaseUrl } from "@/lib/app-url";
import { isOnSale, salePercentOff } from "@/lib/product-sale-price";
import type { ProductView } from "./email-compile-blocks";
import type { EmailDocument } from "./email-document";

/** Product ids referenced by products blocks. */
export function productIdsFromDocument(doc: EmailDocument): string[] {
  const ids = new Set<string>();
  for (const b of doc.blocks) {
    if (b.type === "products") for (const id of b.productIds) ids.add(id);
  }
  return [...ids];
}

/** Load product card data for compile/preview. */
export async function loadProductViewsForDocument(
  ownerId: string,
  doc: EmailDocument,
  shopBaseHref: string,
): Promise<ProductView[]> {
  const ids = productIdsFromDocument(doc);
  if (ids.length === 0) return [];
  const products = await prisma.product.findMany({
    where: { ownerId, id: { in: ids }, isArchived: false },
    select: {
      id: true,
      name: true,
      priceCents: true,
      compareAtPriceCents: true,
      imageUrl: true,
      slug: true,
      stand: { select: { slug: true, currency: true } },
    },
  });
  const base = shopBaseHref.replace(/\/$/, "") || appBaseUrl();
  return products.map((p) => {
    const onSale = isOnSale(p.priceCents, p.compareAtPriceCents);
    return {
      id: p.id,
      name: p.name,
      priceLabel: formatMoney(p.priceCents, p.stand.currency),
      compareAtLabel: onSale ? formatMoney(p.compareAtPriceCents!, p.stand.currency) : null,
      percentOff: salePercentOff(p.priceCents, p.compareAtPriceCents),
      imageUrl: p.imageUrl,
      href: `${base}/product/${p.slug}`,
    };
  });
}
