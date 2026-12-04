import { formatMoney } from "@/lib/money";
import type { CartView } from "./email-cart";

export type OrderCartSource = {
  totalCents: number;
  currency: string;
  items: Array<{
    productNameSnapshot: string;
    optionsSnapshot: string | null;
    quantity: number;
    unitPriceCents: number;
    lineTotalCents: number;
    product: { imageUrl: string | null; slug: string } | null;
  }>;
};

/** Build a CartView from an abandoned / expired order for email compile. */
export function cartViewFromOrder(
  order: OrderCartSource,
  shopHref: string,
): CartView {
  const base = shopHref.replace(/\/$/, "");
  return {
    totalLabel: formatMoney(order.totalCents, order.currency),
    checkoutHref: base || undefined,
    lines: order.items.map((item) => {
      const slug = item.product?.slug;
      return {
        name: item.productNameSnapshot,
        quantity: item.quantity,
        unitPriceLabel: formatMoney(item.unitPriceCents, order.currency),
        lineTotalLabel: formatMoney(item.lineTotalCents, order.currency),
        imageUrl: item.product?.imageUrl ?? null,
        optionsLabel: item.optionsSnapshot,
        href: slug ? `${base}/product/${slug}` : base || undefined,
      };
    }),
  };
}
