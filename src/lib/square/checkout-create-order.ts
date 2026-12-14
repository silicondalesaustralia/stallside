import { prisma } from "@/lib/prisma";
import {
  CollectionStatus,
  HandoverMode,
  OnlinePaymentProvider,
  PaymentMethod,
  PaymentStatus,
  PaymentTiming,
  ReceiptChannel,
  SaleOrigin,
} from "@/generated/prisma/client";
import {
  loadCustomerChoiceCheckout,
  loadStandCart,
  type CartItemInput,
} from "@/lib/checkout";
import { orderLineFields } from "@/lib/order-gst";
import { computeVendlCheckoutFees } from "@/lib/stallside-fee";
import { isSquarePaymentsEnabled, squareApplicationId } from "@/lib/square/config";
import { getSquareConnection } from "@/lib/square/connection";
import { saleOriginIncursVendlFee } from "@/lib/commerce/sale-origin";
import {
  squareConnectionMatchesBilling,
  squareCurrencyForBilling,
  squareRegionForBilling,
} from "@/lib/commerce/payment-rail";
import { cleanShopperDetails, planSquarePreOrder } from "@/lib/square/checkout-preorder";
import { contactError, loadedCartHandover } from "@/lib/fulfilment/cart-handover";
import { loadedCartShippingCents } from "@/lib/shipping/cart-shipping";
import { shippingTax } from "@/lib/tax/shipping-tax";
import { parseHandover, type HandoverValue } from "@/lib/fulfilment/handover-choice";
import type { CardPayTiming } from "@/lib/pre-order-pay-options";
import { captureTrackingAttribution } from "@/lib/website/tracking/server/attribution";
export type SquareCheckoutCartInput = {
  standSlug: string;
  items?: CartItemInput[];
  customerChoiceAmountCents?: number;
  customerName?: string;
  customerEmail?: string;
  customerPhone?: string;
  /** Optional SMS marketing — boolean true only; never required for purchase. */
  smsMarketingOptIn?: boolean;
  deliveryAddressLine1?: string;
  deliverySuburb?: string;
  deliveryPostcode?: string;
  deliveryNotes?: string;
  handoverMode?: HandoverValue;
  couponCode?: string | null;
  /** Pre-orders: pay in full or the deposit, when the page offers both. */
  payTiming?: CardPayTiming;
};

export async function createPendingSquareOrder(input: SquareCheckoutCartInput) {
  if (!isSquarePaymentsEnabled()) {
    return { error: "Square payments are not enabled." };
  }

  const shopper = cleanShopperDetails(input);
  const amount = input.customerChoiceAmountCents;
  const loaded =
    amount != null
      ? await loadCustomerChoiceCheckout(input.standSlug, amount)
      : await loadStandCart(input.standSlug, input.items ?? [], {
          receiptEmail: shopper.customerEmail || null,
          claimFirstOrder: Boolean(shopper.customerEmail),
          couponCode: input.couponCode,
          payTiming: input.payTiming,
        });
  if ("error" in loaded) return { error: loaded.error };

  const { stand, lineData, subtotalCents, discountCents, discountLabel, totalCents, preOrderCart } =
    loaded;
  if (!stand.acceptSquare) {
    return { error: "This shop is not accepting card payments." };
  }
  const region = squareRegionForBilling(stand.owner.billingCurrency);
  const squareCurrency = squareCurrencyForBilling(stand.owner.billingCurrency);
  if (!region || stand.currency.trim().toUpperCase() !== squareCurrency) {
    return { error: "Square checkout isn't available for this business's currency." };
  }
  const applicationId = squareApplicationId(region);
  if (!applicationId) return { error: "Square is not configured." };

  const conn = await getSquareConnection(stand.ownerId);
  if (
    !conn ||
    conn.status !== "ACTIVE" ||
    !conn.paymentsEnabled ||
    !conn.primaryLocationId ||
    !squareConnectionMatchesBilling(conn, stand.owner.billingCurrency)
  ) {
    return { error: "Seller Square connection is not ready." };
  }
  if (stand.owner.onlinePaymentProvider !== OnlinePaymentProvider.SQUARE) {
    return { error: "Seller is not using Square for online payments." };
  }

  const plan = preOrderCart
    ? await planSquarePreOrder({
        preOrderCart,
        shopper,
        totalCents,
        ownerId: stand.ownerId,
        grantedScopes: conn.scopes,
      })
    : null;
  if (plan && "error" in plan) return { error: plan.error };
  const handover = loadedCartHandover(loaded, input.items, parseHandover(input.handoverMode));
  if ("error" in handover) return { error: handover.error };
  const deliver = handover.mode === HandoverMode.DELIVER;
  const delivery = {
    deliveryAddressLine1: shopper.deliveryAddressLine1,
    deliverySuburb: shopper.deliverySuburb,
    deliveryPostcode: shopper.deliveryPostcode,
    deliveryNotes: shopper.deliveryNotes,
  };
  const contactProblem = contactError({
    needsContact: deliver,
    deliver,
    customerName: shopper.customerName,
    customerEmail: shopper.customerEmail,
    delivery,
  });
  if (contactProblem) return { error: contactProblem };

  const shippingCents = loadedCartShippingCents(loaded, deliver);
  const shipTax = shippingTax(loaded.taxRule, stand.owner.taxShipping, shippingCents);
  const lineFields = orderLineFields(lineData, discountCents, loaded.taxRule);
  const { applicationFeeCents, chargeTotalCents, passedOn } = computeVendlCheckoutFees(
    plan?.chargeGoodsCents ?? totalCents + shippingCents + shipTax.addedCents,
    stand.owner,
    { rail: "square", currency: stand.currency },
  );
  const saleOrigin = SaleOrigin.VENDL_WEB;
  const platformFeeCents = saleOriginIncursVendlFee(saleOrigin) ? applicationFeeCents : 0;
  const deposit = plan?.deposit ?? null;
  const trackingAttribution = await captureTrackingAttribution(stand.ownerId);

  const order = await prisma.order.create({
    data: {
      standId: stand.id,
      ownerId: stand.ownerId,
      trackingAttribution,
      customerId: await (async () => {
        if (!shopper.customerEmail) return null;
        try {
          const { ensureCustomer } = await import("@/lib/catalogue/customers");
          const customer = await ensureCustomer({
            ownerId: stand.ownerId,
            email: shopper.customerEmail,
            name: shopper.customerName || null,
            phone: shopper.customerPhone,
            source: "order",
            smsMarketingOptIn: input.smsMarketingOptIn === true ? true : undefined,
            smsConsentSource: "checkout",
          });
          return customer?.id ?? null;
        } catch (error) {
          console.error("Ensure customer at Square checkout failed", error);
          return null;
        }
      })(),
      orderNumber: `FS-${Date.now().toString(36).toUpperCase()}`,
      paymentMethod: PaymentMethod.SQUARE,
      paymentStatus: PaymentStatus.PENDING,
      saleOrigin,
      onlinePaymentProvider: OnlinePaymentProvider.SQUARE,
      subtotalCents,
      totalCents: deposit ? totalCents + (passedOn ? applicationFeeCents : 0) : chargeTotalCents,
      discountCents,
      discountLabel,
      promotionId: loaded.promotionId,
      promotionCodeSnapshot: loaded.promotionCode,
      currency: stand.currency,
      platformFeeCents,
      squareLocationId: conn.primaryLocationId,
      receiptEmail: shopper.customerEmail || null,
      receiptChannel: shopper.customerEmail ? ReceiptChannel.EMAIL : ReceiptChannel.NONE,
      customerName: shopper.customerName || null,
      customerPhone: shopper.customerPhone,
      isPreOrder: Boolean(preOrderCart),
      preOrderPageId: preOrderCart?.preOrderPageId ?? null,
      collectionAt: preOrderCart?.collectionAt ?? null,
      collectionNote: preOrderCart?.collectionNote ?? null,
      collectionStatus: preOrderCart ? CollectionStatus.ORDERED : null,
      paymentTiming: preOrderCart?.paymentTiming ?? PaymentTiming.PAY_NOW,
      handoverMode: handover.mode,
      shippingCents,
      ...(deposit ?? {}),
      ...(deliver ? delivery : {}),
      ...lineFields,
      gstCents: lineFields.gstCents + shipTax.recordedCents,
    },
  });

  return {
    orderId: order.id,
    applicationId,
    locationId: conn.primaryLocationId,
    amountCents: chargeTotalCents,
    currency: stand.currency,
    appFeeCents: platformFeeCents,
    saveCard: Boolean(deposit),
  };
}
