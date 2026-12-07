import type { HandoverMode, PaymentTiming, Prisma } from "@/generated/prisma/client";

type ScheduleData = {
  isPreOrder: true;
  orderByAt: Date;
  collectionAt: Date;
  collectionNote: string | null;
  showExactStock: boolean;
  paymentTiming: PaymentTiming;
  paymentOptions: PaymentTiming[];
  depositPercent: number | null;
  handoverMode: HandoverMode;
};

/**
 * Copy a page's schedule onto its products, skipping products that also sit on
 * another page with a different collection day.
 */
export async function syncPageScheduleToProducts(
  tx: Prisma.TransactionClient,
  input: {
    standId: string;
    pageId: string | null;
    productIds: string[];
    schedule: ScheduleData;
  },
) {
  if (input.productIds.length === 0) return;

  const other = await tx.preOrderPageProduct.findMany({
    where: {
      productId: { in: input.productIds },
      ...(input.pageId ? { preOrderPageId: { not: input.pageId } } : {}),
    },
    select: {
      productId: true,
      preOrderPage: { select: { collectionAt: true } },
    },
  });
  const targetMs = input.schedule.collectionAt.getTime();
  const skip = new Set(
    other
      .filter((row) => row.preOrderPage.collectionAt.getTime() !== targetMs)
      .map((row) => row.productId),
  );
  const syncIds = input.productIds.filter((id) => !skip.has(id));
  if (syncIds.length === 0) return;

  await tx.product.updateMany({
    where: { id: { in: syncIds }, standId: input.standId },
    data: input.schedule,
  });
}
