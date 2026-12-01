import { formatMoney } from "@/lib/money";
import { orderPaymentAction, type OrderRefundFields } from "@/lib/orders/payment-action";
import type { RefundableLine } from "@/lib/refunds/refund-selection";
import CardRefundPanel from "./CardRefundPanel";
import MarkPaidPanel from "./MarkPaidPanel";
import PayPalRefundPanel from "./PayPalRefundPanel";

export type { OrderRefundFields };

export type OrderRefundSectionOrder = OrderRefundFields & {
  shippingCents: number;
  refundedShippingCents: number;
  items: {
    id: string;
    productNameSnapshot: string;
    optionsSnapshot: string | null;
    quantity: number;
    refundedQuantity: number;
    unitPriceCents: number;
    lineTotalCents: number;
  }[];
};

export default function OrderRefundSection({ order }: { order: OrderRefundSectionOrder }) {
  const action = orderPaymentAction(order);
  if (!action) return null;

  const lines: RefundableLine[] = order.items.map((item) => ({
    id: item.id,
    name: item.productNameSnapshot,
    options: item.optionsSnapshot,
    quantity: item.quantity,
    refundedQuantity: item.refundedQuantity,
    unitPriceCents: item.unitPriceCents,
    lineTotalCents: item.lineTotalCents,
  }));

  if (action.kind === "mark_paid") {
    return <MarkPaidPanel orderId={order.id} payAtPickup={action.payAtPickup} />;
  }
  if (action.kind === "paypal") {
    return (
      <PayPalRefundPanel
        orderId={order.id}
        refundUrl={action.refundUrl}
        remainingCents={action.remainingCents}
        refundedCents={action.refundedCents}
        totalCents={order.totalCents}
        currency={order.currency}
        lines={lines}
        shippingCents={order.shippingCents}
        refundedShippingCents={order.refundedShippingCents}
      />
    );
  }

  return (
    <div>
      {action.refundedCents > 0 ? (
        <span className="mt-2 inline-block rounded-full bg-[var(--marigold)]/20 px-2.5 py-0.5 text-xs font-semibold text-[var(--field)]">
          Partially refunded {formatMoney(action.refundedCents, order.currency)}
        </span>
      ) : null}
      <CardRefundPanel
        orderId={order.id}
        provider={action.provider}
        remainingCents={action.remainingCents}
        currency={order.currency}
        lines={lines}
        shippingCents={order.shippingCents}
        refundedShippingCents={order.refundedShippingCents}
      />
    </div>
  );
}
