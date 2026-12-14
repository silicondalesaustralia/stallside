import { createHash } from "node:crypto";
import { prisma } from "@/lib/prisma";
import { notifyOrderRefund } from "@/lib/notify-order-refund";
import { revalidateOrderViews } from "@/lib/orders/service";
import { allocateRefund, remainingCents, type PaymentState } from "./payment-state";
import { loadOrderRefundContext, type OrderRefundContext } from "./order-refund-context";
import { refundPayPalCapture } from "@/lib/paypal-refund-capture";
import { refundStripePayment } from "./stripe-refund";
import { refundSquare } from "./square-refund";
import { refundTotals, saveRefundTotals } from "./sync-order-refunds";
import { restockRefundLines } from "./restock-refund-lines";
import { sellerRefundError } from "./seller-refund-error";
import {
  type RefundLinePick,
  type RefundableLine,
  refundableQty,
  refundableShippingCents,
  suggestedRefundCents,
  validateRefundPicks,
} from "./refund-selection";

export type IssueRefundResult =
  | { ok: true; refundedCents: number; fullyRefunded: boolean }
  | { ok: false; error: string };

export type IssueRefundInput = {
  ownerId: string;
  orderId: string;
  /** Explicit amount; when omitted, computed from line/shipping picks. */
  amountCents?: number;
  restock: boolean;
  lines?: RefundLinePick[];
  /** Shipping amount to include (usually full remaining shipping, or 0). */
  shippingCents?: number;
};

/** Same click → same key, so a retried request can't refund twice. Square caps keys at 45 chars. */
function refundKey(orderId: string, payment: PaymentState, amountCents: number): string {
  const raw = `${orderId}:${payment.id}:${payment.refundedCents}:${amountCents}`;
  return createHash("sha256").update(raw).digest("hex").slice(0, 40);
}

async function refundOne(ctx: OrderRefundContext, payment: PaymentState, amountCents: number) {
  const idempotencyKey = refundKey(ctx.order.id, payment, amountCents);
  if (ctx.rail.kind === "stripe") {
    await refundStripePayment({
      stripe: ctx.rail.stripe,
      stripeAccount: ctx.rail.stripeAccount,
      paymentIntentId: payment.id,
      amountCents,
      idempotencyKey,
      refundApplicationFee: payment.appFeeCents > 0,
    });
    return;
  }
  if (ctx.rail.kind === "square") {
    await refundSquare({
      accessToken: ctx.rail.accessToken,
      payment,
      amountCents,
      currency: ctx.order.currency,
      idempotencyKey,
    });
    return;
  }
  await refundPayPalCapture({
    captureId: ctx.rail.captureId,
    merchantId: ctx.rail.merchantId,
    amountCents,
    currency: ctx.order.currency,
    idempotencyKey,
  });
}

async function loadRefundableLines(orderId: string): Promise<{
  lines: (RefundableLine & { productId: string; variantId: string | null })[];
  shippingCents: number;
  refundedShippingCents: number;
}> {
  const order = await prisma.order.findUnique({
    where: { id: orderId },
    select: {
      shippingCents: true,
      refundedShippingCents: true,
      items: {
        select: {
          id: true,
          productId: true,
          variantId: true,
          productNameSnapshot: true,
          optionsSnapshot: true,
          quantity: true,
          refundedQuantity: true,
          unitPriceCents: true,
          lineTotalCents: true,
        },
      },
    },
  });
  if (!order) return { lines: [], shippingCents: 0, refundedShippingCents: 0 };
  return {
    shippingCents: order.shippingCents,
    refundedShippingCents: order.refundedShippingCents,
    lines: order.items.map((i) => ({
      id: i.id,
      productId: i.productId,
      variantId: i.variantId,
      name: i.productNameSnapshot,
      options: i.optionsSnapshot,
      quantity: i.quantity,
      refundedQuantity: i.refundedQuantity,
      unitPriceCents: i.unitPriceCents,
      lineTotalCents: i.lineTotalCents,
    })),
  };
}

export async function issueOrderRefund(input: IssueRefundInput): Promise<IssueRefundResult> {
  const ctx = await loadOrderRefundContext(input.orderId, input.ownerId);
  const remaining = ctx.payments.reduce((sum, p) => sum + remainingCents(p), 0);
  if (remaining <= 0) return { ok: false, error: "This order is already fully refunded." };

  const catalog = await loadRefundableLines(ctx.order.id);
  const picks = (input.lines ?? []).filter((p) => p.quantity > 0);
  const shippingPick = input.shippingCents ?? 0;
  const selection = {
    lines: catalog.lines,
    shippingCents: catalog.shippingCents,
    refundedShippingCents: catalog.refundedShippingCents,
    remainingCents: remaining,
  };

  if (picks.length > 0 || shippingPick > 0) {
    const valid = validateRefundPicks(selection, picks, shippingPick);
    if (!valid.ok) return valid;
  }

  const fromSelection =
    picks.length > 0 || shippingPick > 0
      ? suggestedRefundCents(selection, picks, shippingPick)
      : null;

  let amountCents = input.amountCents;
  if (amountCents == null) {
    if (fromSelection == null || fromSelection <= 0) {
      return { ok: false, error: "Choose items or shipping, and check the refund amount." };
    }
    amountCents = fromSelection;
  }

  if (!Number.isInteger(amountCents) || amountCents <= 0) {
    return { ok: false, error: "Enter how much to refund." };
  }
  if (amountCents > remaining) {
    return { ok: false, error: "That's more than is left to refund on this order." };
  }

  const beforeRefunded = ctx.payments.reduce((sum, p) => sum + p.refundedCents, 0);
  let failure: string | null = null;
  for (const step of allocateRefund(ctx.payments, amountCents)) {
    try {
      await refundOne(ctx, step.payment, step.amountCents);
      step.payment.refundedCents += step.amountCents;
    } catch (error) {
      console.error("Order refund failed", { orderId: ctx.order.id, error });
      failure = sellerRefundError(error);
      break;
    }
  }

  const totals = refundTotals(ctx);
  const shipApply = Math.min(shippingPick, refundableShippingCents(selection));

  await prisma.$transaction(async (tx) => {
    const { becameRefunded } = await saveRefundTotals(ctx, totals, tx);

    if (shipApply > 0) {
      await tx.order.update({
        where: { id: ctx.order.id },
        data: { refundedShippingCents: { increment: shipApply } },
      });
    }

    const restockRows: { productId: string; variantId: string | null; quantity: number }[] = [];
    for (const pick of picks) {
      if (pick.quantity <= 0) continue;
      const line = catalog.lines.find((l) => l.id === pick.orderItemId);
      if (!line) continue;
      const qty = Math.min(pick.quantity, refundableQty(line));
      if (qty <= 0) continue;
      await tx.orderItem.update({
        where: { id: line.id },
        data: { refundedQuantity: { increment: qty } },
      });
      restockRows.push({ productId: line.productId, variantId: line.variantId, quantity: qty });
    }

    if (input.restock) {
      if (restockRows.length > 0) {
        await restockRefundLines(tx, restockRows);
      } else if (becameRefunded) {
        // Amount-only full refund: return whatever units are still unrefunded.
        const leftover = catalog.lines
          .map((l) => ({
            id: l.id,
            productId: l.productId,
            variantId: l.variantId,
            quantity: refundableQty(l),
          }))
          .filter((l) => l.quantity > 0);
        for (const line of leftover) {
          await tx.orderItem.update({
            where: { id: line.id },
            data: { refundedQuantity: { increment: line.quantity } },
          });
        }
        await restockRefundLines(tx, leftover);
        if (shipApply === 0) {
          const shipLeft = refundableShippingCents(selection);
          if (shipLeft > 0) {
            await tx.order.update({
              where: { id: ctx.order.id },
              data: { refundedShippingCents: { increment: shipLeft } },
            });
          }
        }
      }
    }
  });
  revalidateOrderViews();

  if (failure) return { ok: false, error: failure };

  const refundedThisTime = Math.max(0, totals.refundedCents - beforeRefunded);
  // Trusted refund event id: unique per successful refund step (supports equal-value partials).
  const refundEventId = createHash("sha256")
    .update(`${ctx.order.id}:${beforeRefunded}:${totals.refundedCents}:${refundedThisTime}`)
    .digest("hex")
    .slice(0, 40);

  try {
    await notifyOrderRefund(ctx.order.id, refundedThisTime);
  } catch (error) {
    console.error("Refund email failed", { orderId: ctx.order.id, error });
  }

  // SMS is independent of email success / receipt email presence.
  try {
    const { hookOrderRefundTransactionalSms } = await import("@/lib/sms/transactional-hooks");
    hookOrderRefundTransactionalSms({
      orderId: ctx.order.id,
      refundedThisTimeCents: refundedThisTime,
      refundEventId,
    });
  } catch (error) {
    console.error("Transactional SMS refund enqueue failed", {
      orderId: ctx.order.id,
      error,
    });
  }

  try {
    const { hookStitchstackOrderSync } = await import("@/lib/stitchstack-order-hooks");
    hookStitchstackOrderSync(ctx.order.id);
  } catch (error) {
    console.error("Stitchstack order sync enqueue failed", {
      orderId: ctx.order.id,
      error,
    });
  }

  return { ok: true, ...totals };
}
