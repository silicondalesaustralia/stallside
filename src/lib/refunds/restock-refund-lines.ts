import type { Prisma } from "@/generated/prisma/client";
import { restockOrderVariants } from "@/lib/product-variants/sync-product-total";

type Tx = Prisma.TransactionClient;

/** Put selected units back into stock (product + variant). */
export async function restockRefundLines(
  tx: Tx,
  lines: { productId: string; variantId: string | null; quantity: number }[],
): Promise<void> {
  for (const line of lines) {
    if (line.quantity <= 0) continue;
    await tx.product.update({
      where: { id: line.productId },
      data: { stockQuantity: { increment: line.quantity } },
    });
  }
  await restockOrderVariants(
    tx,
    lines.filter((l) => l.quantity > 0).map((l) => ({ variantId: l.variantId, quantity: l.quantity })),
  );
}
