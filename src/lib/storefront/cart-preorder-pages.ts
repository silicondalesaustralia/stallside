import { prisma } from "@/lib/prisma";
import type { PreOrderPaymentTiming } from "@/lib/pre-order";
import { payOptionsOf } from "@/lib/pre-order-pay-options";
import type { CartPreOrderPageSchedule } from "@/lib/pre-order-page-schedule";

/** Active pre-order pages for cart overlay + checkout stamping. */
export async function standCartPreOrderPages(
  standId: string,
): Promise<CartPreOrderPageSchedule[]> {
  const pages = await prisma.preOrderPage.findMany({
    where: { standId, isActive: true },
    select: {
      id: true,
      orderByAt: true,
      collectionAt: true,
      collectionNote: true,
      handoverMode: true,
      paymentTiming: true,
      paymentOptions: true,
      depositPercent: true,
      items: { select: { productId: true } },
    },
  });
  return pages.map((page) => {
    const paymentOptions = payOptionsOf({
      paymentTiming: page.paymentTiming as PreOrderPaymentTiming,
      paymentOptions: page.paymentOptions as PreOrderPaymentTiming[],
    });
    return {
      id: page.id,
      collectionAtMs: page.collectionAt.getTime(),
      orderByAtMs: page.orderByAt.getTime(),
      collectionNote: page.collectionNote,
      handoverMode: page.handoverMode === "DELIVER" ? "DELIVER" : "COLLECT",
      paymentTiming: paymentOptions[0] ?? "PAY_UPFRONT",
      paymentOptions,
      depositPercent: page.depositPercent,
      productIds: page.items.map((i) => i.productId),
    };
  });
}
