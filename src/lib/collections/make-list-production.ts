import { prisma } from "@/lib/prisma";
import type { MakeListSku } from "./group-collections";

export type MakeListSkuWithRecipe = MakeListSku & {
  recipeId: string | null;
};

/** Attach active Product ↔ Recipe links so Collections can deep-link into Production. */
export async function attachMakeListRecipes(
  ownerId: string,
  skus: MakeListSku[],
): Promise<MakeListSkuWithRecipe[]> {
  const productIds = [
    ...new Set(skus.map((s) => s.productId).filter((id): id is string => Boolean(id))),
  ];
  if (productIds.length === 0) {
    return skus.map((s) => ({ ...s, recipeId: null }));
  }

  const links = await prisma.productRecipe.findMany({
    where: {
      productId: { in: productIds },
      product: { ownerId },
      recipe: { isActive: true, ownerId },
    },
    select: { productId: true, recipeId: true },
  });
  const recipeByProduct = new Map(links.map((l) => [l.productId, l.recipeId]));

  return skus.map((s) => ({
    ...s,
    recipeId: s.productId ? recipeByProduct.get(s.productId) ?? null : null,
  }));
}
