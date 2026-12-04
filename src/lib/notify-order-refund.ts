import { APP_NAME } from "@/lib/constants";
import { formatMoney } from "@/lib/money";
import { sendOwnerEmail } from "@/lib/notify-email";
import { escapeHtml } from "@/lib/lifecycle-emails/html";
import { prisma } from "@/lib/prisma";

/** Email the buyer that money was returned to their card. Returns false when there's no receipt email. */
export async function notifyOrderRefund(
  orderId: string,
  refundedThisTimeCents: number,
): Promise<boolean> {
  if (refundedThisTimeCents <= 0) return false;

  const order = await prisma.order.findUnique({
    where: { id: orderId },
    select: {
      receiptEmail: true,
      customerName: true,
      orderNumber: true,
      currency: true,
      totalCents: true,
      refundedCents: true,
      paymentStatus: true,
      stand: { select: { name: true } },
    },
  });
  if (!order?.receiptEmail) return false;

  const greet = order.customerName ? `Hi ${escapeHtml(order.customerName)},` : "Hi,";
  const shop = escapeHtml(order.stand.name);
  const amount = escapeHtml(formatMoney(refundedThisTimeCents, order.currency));
  const full = order.paymentStatus === "REFUNDED";
  const lead = full
    ? `<p>We've refunded your order from <strong>${shop}</strong> in full (${amount}). The money goes back to the card you paid with.</p>`
    : `<p>We've refunded <strong>${amount}</strong> from your order at <strong>${shop}</strong>. The money goes back to the card you paid with.</p>`;

  await sendOwnerEmail(
    order.receiptEmail,
    `[${APP_NAME}] Refund for order ${order.orderNumber} · ${order.stand.name}`,
    `<p>${greet}</p>
     ${lead}
     <p><strong>Order ${escapeHtml(order.orderNumber)}</strong></p>
     <p style="font-size:12px;color:#56684F">It can take a few business days to show on your statement. Questions? Reply to ${shop}.</p>`,
    { kind: "order_customer" },
  );
  void import("@/lib/sms/transactional-hooks")
    .then(({ hookOrderRefundTransactionalSms }) =>
      hookOrderRefundTransactionalSms(orderId, refundedThisTimeCents),
    )
    .catch((error) => {
      console.error("Transactional SMS refund enqueue failed", error);
    });
  return true;
}
