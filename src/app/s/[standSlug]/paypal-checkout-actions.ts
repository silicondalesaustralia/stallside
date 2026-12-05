"use server";

import { prisma } from "@/lib/prisma";
import {
  HandoverMode,
  PaymentMethod,
  PaymentStatus,
  ReceiptChannel,
} from "@/generated/prisma/client";
import {
  loadCustomerChoiceCheckout,
  loadStandCart,
  type CartItemInput,
} from "@/lib/checkout";
import { orderLineFields } from "@/lib/order-gst";
import { isPayPalConfigured, isPayPalConnectAvailable } from "@/lib/paypal";
import { createPayPalCheckoutOrder } from "@/lib/paypal-orders";
import { standOffersPayPal } from "@/lib/stand-payment-brands";
import { checkoutSuccessUrl } from "@/lib/storefront/checkout-return-url";
import {
  checkoutCancelledUrl,
  orderAccessToken,
} from "@/lib/order-access-token";
import { computeVendlCheckoutFees } from "@/lib/stallside-fee";
import { contactError, loadedCartHandover } from "@/lib/fulfilment/cart-handover";
import { parseHandover, type HandoverValue } from "@/lib/fulfilment/handover-choice";
import { loadedCartShippingCents } from "@/lib/shipping/cart-shipping";
import { shippingTax } from "@/lib/tax/shipping-tax";
import { captureTrackingAttribution } from "@/lib/website/tracking/server/attribution";

export async function startPayPalCheckout(input: {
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
}) {
  try {
    if (!isPayPalConfigured() || !isPayPalConnectAvailable()) {
      return { error: "PayPal is not available yet." };
    }

    const customerName = (input.customerName ?? "").trim();
    const email = (input.customerEmail ?? "").trim().toLowerCase();
    const customerPhone = (input.customerPhone ?? "").trim() || null;
    const smsMarketingOptIn = input.smsMarketingOptIn === true;
    const deliveryAddressLine1 = (input.deliveryAddressLine1 ?? "").trim();
    const deliverySuburb = (input.deliverySuburb ?? "").trim();
    const deliveryPostcode = (input.deliveryPostcode ?? "").trim();
    const deliveryNotes = (input.deliveryNotes ?? "").trim() || null;
    const amount = input.customerChoiceAmountCents;
    if (amount != null && input.items?.length) {
      return { error: "Invalid checkout payload." };
    }
    const loaded =
      amount != null
        ? await loadCustomerChoiceCheckout(input.standSlug, amount)
        : await loadStandCart(input.standSlug, input.items ?? [], {
            receiptEmail: email || null,
            claimFirstOrder: Boolean(email),
            couponCode: input.couponCode,
          });
    if ("error" in loaded) return { error: loaded.error };

    const {
      stand,
      lineData,
      subtotalCents,
      discountCents,
      discountLabel,
      totalCents,
      preOrderCart,
    } = loaded;
    if (preOrderCart) {
      return { error: "Pre-orders must be paid by card." };
    }
    const handover = loadedCartHandover(
      loaded,
      input.items,
      parseHandover(input.handoverMode),
    );
    if ("error" in handover) return { error: handover.error };
    const deliver = handover.mode === HandoverMode.DELIVER;
    const delivery = {
      deliveryAddressLine1,
      deliverySuburb,
      deliveryPostcode,
      deliveryNotes,
    };
    const contactProblem = contactError({
      needsContact: deliver,
      deliver,
      customerName,
      customerEmail: email,
      delivery,
    });
    if (contactProblem) return { error: contactProblem };

    const owner = stand.owner;

    if (!stand.acceptPayPal) {
      return { error: "PayPal is not enabled at this stand." };
    }
    const ownerUser = await prisma.user.findUnique({
      where: { id: owner.userId },
      select: { email: true, role: true },
    });
    if (
      !owner.paypalMerchantId ||
      !standOffersPayPal(stand, { ...owner, user: ownerUser })
    ) {
      return {
        error: "This stand cannot take PayPal yet (PayPal not connected).",
      };
    }

    const shippingCents = loadedCartShippingCents(loaded, deliver);
    const shipTax = shippingTax(loaded.taxRule, owner.taxShipping, shippingCents);
    const chargeGoodsCents = totalCents + shippingCents + shipTax.addedCents;
    const { applicationFeeCents: trackedFee, chargeTotalCents } =
      computeVendlCheckoutFees(chargeGoodsCents, owner, {
        rail: "paypal",
        currency: stand.currency,
      });
    const lineFields = orderLineFields(lineData, discountCents, loaded.taxRule);

    const orderNumber = `FS-${Date.now().toString(36).toUpperCase()}`;
    const trackingAttribution = await captureTrackingAttribution(stand.ownerId);
    let linkedCustomerId: string | null = null;
    if (email) {
      try {
        const { ensureCustomer } = await import("@/lib/catalogue/customers");
        const customer = await ensureCustomer({
          ownerId: stand.ownerId,
          email,
          name: customerName || null,
          phone: customerPhone,
          source: "order",
          smsMarketingOptIn: smsMarketingOptIn ? true : undefined,
          smsConsentSource: "checkout",
        });
        linkedCustomerId = customer?.id ?? null;
      } catch (error) {
        console.error("Ensure customer at PayPal checkout failed", error);
      }
    }
    const order = await prisma.order.create({
      data: {
        standId: stand.id,
        ownerId: stand.ownerId,
        orderNumber,
        trackingAttribution,
        customerId: linkedCustomerId,
        paymentMethod: PaymentMethod.PAYPAL,
        paymentStatus: PaymentStatus.PENDING,
        subtotalCents,
        discountCents,
        discountLabel,
        promotionId: loaded.promotionId,
        promotionCodeSnapshot: loaded.promotionCode,
        totalCents: chargeTotalCents,
        currency: stand.currency,
        platformFeeCents: trackedFee,
        receiptChannel: email ? ReceiptChannel.EMAIL : ReceiptChannel.NONE,
        receiptEmail: email || null,
        customerName: customerName || null,
        customerPhone,
        handoverMode: handover.mode,
        shippingCents,
        ...(deliver ? delivery : {}),
        ...lineFields,
        gstCents: lineFields.gstCents + shipTax.recordedCents,
      },
    });

    const successUrl = await checkoutSuccessUrl(stand.slug, amount != null);
    const shippingForPayPal = shippingCents + shipTax.addedCents;
    const { paypalOrderId, approveUrl } = await createPayPalCheckoutOrder({
      merchantId: owner.paypalMerchantId,
      orderId: order.id,
      currency: stand.currency,
      totalCents: chargeTotalCents,
      shippingCents: deliver ? shippingForPayPal : 0,
      description: `${stand.name} · ${orderNumber}`,
      successUrl: `${successUrl}?order_id=${order.id}&paypal=1`,
      cancelUrl: checkoutCancelledUrl(order.id),
      shipping: deliver
        ? {
            fullName: customerName,
            addressLine1: deliveryAddressLine1,
            suburb: deliverySuburb,
            postcode: deliveryPostcode,
            countryCode: owner.country || "AU",
          }
        : null,
    });

    await prisma.order.update({
      where: { id: order.id },
      data: { paypalOrderId },
    });

    return {
      orderId: order.id,
      cancelToken: orderAccessToken(order.id, "cancel"),
      paypalOrderId,
      url: approveUrl,
    };
  } catch (error) {
    console.error("PayPal checkout failed", error);
    return { error: "Could not start PayPal checkout." };
  }
}
