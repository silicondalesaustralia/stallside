import { revalidatePath } from "next/cache";
import { CollectionStatus, PaymentStatus } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import { orderFullyPaidForCollection } from "@/lib/deposit-order";
import { awaitingPickupPayment } from "@/lib/pay-at-pickup";

const NEXT: Partial<Record<CollectionStatus, CollectionStatus | null>> = {
  ORDERED: CollectionStatus.READY,
  READY: CollectionStatus.COLLECTED,
  COLLECTED: null,
};

/** Ordered → Ready → Collected, only once the order is fully paid. */
export async function advanceOwnerCollection(
  ownerId: string,
  orderId: string,
): Promise<{ ok: true; status: CollectionStatus } | { error: string }> {
  const order = await prisma.order.findFirst({
    where: { id: orderId, ownerId, isPreOrder: true },
    select: { id: true, collectionStatus: true, paymentStatus: true, paymentTiming: true },
  });
  if (!order || !order.collectionStatus) return { error: "Order not found." };

  if (!orderFullyPaidForCollection(order.paymentStatus)) {
    return { error: "Balance must clear before this order can be marked ready or collected." };
  }

  const next = NEXT[order.collectionStatus];
  if (!next) return { error: "Already collected." };

  const paidOnCollect = next === CollectionStatus.COLLECTED && awaitingPickupPayment(order);
  await prisma.order.update({
    where: { id: order.id },
    data: {
      collectionStatus: next,
      ...(paidOnCollect ? { paymentStatus: PaymentStatus.PAID } : {}),
    },
  });

  // Transactional SMS after successful collection advance — never throws into ops.
  if (next === CollectionStatus.READY) {
    void import("@/lib/sms/transactional-hooks")
      .then(({ hookOrderReadyTransactionalSms }) =>
        hookOrderReadyTransactionalSms(ownerId, order.id),
      )
      .catch((error) => {
        console.error("Transactional SMS ready enqueue failed", error);
      });
  }
  if (next === CollectionStatus.COLLECTED) {
    void import("@/lib/sms/transactional-enqueue")
      .then(({ cancelPendingTransactionalSms }) =>
        cancelPendingTransactionalSms({
          ownerId,
          orderId: order.id,
          automationKey: "pickup_reminder",
          reason: "collected",
        }),
      )
      .catch((error) => {
        console.error("Transactional SMS pickup cancel failed", error);
      });
  }
  if (paidOnCollect) {
    void import("@/lib/sms/transactional-hooks")
      .then(({ hookOrderFullyPaidTransactionalSms }) =>
        hookOrderFullyPaidTransactionalSms(order.id),
      )
      .catch((error) => {
        console.error("Transactional SMS fully-paid enqueue failed", error);
      });
    void import("@/lib/stitchstack-order-hooks")
      .then(({ hookStitchstackOrderSync }) => hookStitchstackOrderSync(order.id))
      .catch((error) => {
        console.error("Stitchstack order sync enqueue failed", error);
      });
    revalidatePath("/dashboard/orders", "layout");
  }
  revalidatePath("/dashboard/collections", "layout");
  return { ok: true, status: next };
}
