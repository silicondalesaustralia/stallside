import { formatMoney } from "@/lib/money";
import { formatCollectionLabel } from "@/lib/pre-order";
import { customerFirstName } from "./personalize";

export type OrderSmsContext = {
  orderNumber: string;
  customerName: string | null;
  currency: string;
  totalCents: number;
  refundedCents?: number | null;
  collectionAt: Date | null;
  collectionNote: string | null;
  handoverMode: string;
  deliveryAddressLine1?: string | null;
  deliverySuburb?: string | null;
  deliveryPostcode?: string | null;
  trackingNumber?: string | null;
  trackingUrl?: string | null;
  shippingCarrier?: string | null;
  standName: string;
  businessName: string;
  timezone?: string | null;
  customerFirstName?: string | null;
};

/** Build approved template vars from trusted order/server data only. */
export function buildTransactionalSmsVars(
  order: OrderSmsContext,
  extras?: { paymentAmountCents?: number },
): Record<string, string> {
  const firstName =
    order.customerFirstName?.trim() ||
    customerFirstName(order.customerName) ||
    "there";
  const businessName = (order.businessName || order.standName || "Vendl").trim();
  const orderRef = order.orderNumber;

  const amountCents = extras?.paymentAmountCents ?? order.totalCents;
  const paymentAmount = formatMoney(amountCents, order.currency);

  let pickupWhen = "";
  if (order.collectionAt) {
    pickupWhen = ` ${formatCollectionLabel(order.collectionAt, order.timezone ?? undefined)}`;
  }

  let pickupLocation = "";
  if (order.handoverMode === "DELIVER") {
    const parts = [
      order.deliveryAddressLine1,
      order.deliverySuburb,
      order.deliveryPostcode,
    ]
      .map((p) => p?.trim())
      .filter(Boolean);
    if (parts.length) pickupLocation = ` · deliver to ${parts.join(", ")}`;
  } else if (order.collectionNote?.trim()) {
    pickupLocation = ` · ${order.collectionNote.trim()}`;
  } else if (order.standName) {
    pickupLocation = ` at ${order.standName}`;
  }

  let tracking = "";
  if (order.trackingNumber || order.trackingUrl) {
    const bits = [
      order.shippingCarrier,
      order.trackingNumber,
      order.trackingUrl,
    ]
      .map((p) => p?.trim())
      .filter(Boolean);
    tracking = bits.length ? ` (${bits.join(" ")})` : "";
  }

  return {
    firstName,
    businessName,
    orderRef,
    paymentAmount,
    pickupWhen,
    pickupLocation,
    tracking,
  };
}
