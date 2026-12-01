"use server";

import { revalidatePath, revalidateTag } from "next/cache";
import { prisma } from "@/lib/prisma";
import { requireOwnerWrite } from "@/lib/session";
import { standCatalogTag } from "@/lib/stand-catalog-tag";
import {
  revalidateProductPaths,
  setOwnerProductStatus,
  type ProductStatusAction,
} from "@/lib/products/lifecycle";

const MAX_BULK = 100;

export type BulkProductResult = {
  ok: true;
  updated: number;
  skipped: number;
  message: string;
};

function normalizeIds(productIds: string[]): string[] | { error: string } {
  const ids = [...new Set(productIds.map((id) => id.trim()).filter(Boolean))];
  if (ids.length === 0) return { error: "Select at least one product." };
  if (ids.length > MAX_BULK) {
    return { error: `Select up to ${MAX_BULK} products at a time.` };
  }
  return ids;
}

async function bulkStatus(
  productIds: string[],
  action: ProductStatusAction,
  verb: string,
): Promise<BulkProductResult | { error: string }> {
  const { owner } = await requireOwnerWrite();
  const ids = normalizeIds(productIds);
  if ("error" in ids) return ids;

  let updated = 0;
  let skipped = 0;
  for (const id of ids) {
    const result = await setOwnerProductStatus(owner.id, id, action);
    if ("ok" in result) updated += 1;
    else skipped += 1;
  }

  revalidatePath("/dashboard/products");
  const message =
    skipped === 0
      ? `${verb} ${updated} product${updated === 1 ? "" : "s"}.`
      : `${verb} ${updated}, skipped ${skipped}.`;
  return { ok: true, updated, skipped, message };
}

export async function bulkUnpublishProducts(
  productIds: string[],
): Promise<BulkProductResult | { error: string }> {
  return bulkStatus(productIds, "archive", "Unpublished");
}

export async function bulkPublishProducts(
  productIds: string[],
): Promise<BulkProductResult | { error: string }> {
  return bulkStatus(productIds, "restore", "Published");
}

/**
 * Deletes products with no order history. Products that have been ordered are
 * unpublished (draft) instead so history stays intact.
 */
export async function bulkDeleteProducts(
  productIds: string[],
): Promise<BulkProductResult | { error: string }> {
  const { owner } = await requireOwnerWrite();
  const ids = normalizeIds(productIds);
  if ("error" in ids) return ids;

  const products = await prisma.product.findMany({
    where: { ownerId: owner.id, id: { in: ids } },
    select: {
      id: true,
      slug: true,
      memberId: true,
      standId: true,
      stand: { select: { slug: true } },
      _count: { select: { orderItems: true } },
    },
  });

  let deleted = 0;
  let unpublished = 0;
  let skipped = 0;
  const standSlugs = new Set<string>();

  for (const product of products) {
    if (product.memberId) {
      skipped += 1;
      continue;
    }
    if (product._count.orderItems > 0) {
      const result = await setOwnerProductStatus(owner.id, product.id, "archive");
      if ("ok" in result) unpublished += 1;
      else skipped += 1;
      continue;
    }
    try {
      await prisma.product.delete({ where: { id: product.id } });
      deleted += 1;
      standSlugs.add(product.stand.slug);
      revalidateProductPaths({
        standId: product.standId,
        standSlug: product.stand.slug,
        productId: product.id,
        slug: product.slug,
      });
    } catch (err) {
      console.error("bulkDeleteProducts failed", product.id, err);
      skipped += 1;
    }
  }

  for (const slug of standSlugs) {
    revalidateTag(standCatalogTag(slug), "max");
  }
  revalidatePath("/dashboard/products");

  const parts: string[] = [];
  if (deleted > 0) parts.push(`deleted ${deleted}`);
  if (unpublished > 0) {
    parts.push(`unpublished ${unpublished} (have orders)`);
  }
  if (skipped > 0) parts.push(`skipped ${skipped}`);
  return {
    ok: true,
    updated: deleted + unpublished,
    skipped,
    message:
      parts.length > 0
        ? `${parts.join(" · ")}.`
        : "No products changed.",
  };
}
