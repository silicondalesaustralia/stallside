import { paypalDirectMerchantId, paypalFetch } from "@/lib/paypal";
import {
  paypalAmountWithBreakdown,
  paypalShippingUnit,
  type PayPalShippingAddressInput,
} from "@/lib/paypal-shipping";

type Link = { href: string; rel: string; method?: string };

function approveUrl(links: Link[] | undefined): string | null {
  return (
    links?.find((l) => l.rel === "approve" || l.rel === "payer-action")?.href ??
    null
  );
}

type PayPalOrderResult = {
  id: string;
  status?: string;
  purchase_units?: Array<{
    payments?: { captures?: Array<{ id: string; status?: string }> };
  }>;
};

export async function createPayPalCheckoutOrder(input: {
  merchantId: string;
  orderId: string;
  currency: string;
  totalCents: number;
  /** Goods + fees portion after shipping is separated for PayPal's amount breakdown. */
  shippingCents?: number;
  description: string;
  cancelUrl: string;
  successUrl: string;
  /** When set, PayPal stores this address (Seller Protection) and the buyer cannot change it. */
  shipping?: PayPalShippingAddressInput | null;
}): Promise<{ paypalOrderId: string; approveUrl: string }> {
  // Own-account / direct mode: omit payee (platform REST app receives funds).
  // Marketplace: set payee to the seller merchant id.
  const platformId = paypalDirectMerchantId();
  const useOwnAccount =
    Boolean(platformId) && input.merchantId === platformId;
  const hasShipping = Boolean(input.shipping?.addressLine1?.trim());
  const purchaseUnit: Record<string, unknown> = {
    reference_id: input.orderId,
    custom_id: input.orderId,
    description: input.description.slice(0, 127),
    amount: paypalAmountWithBreakdown({
      currency: input.currency,
      totalCents: input.totalCents,
      shippingCents: input.shippingCents ?? 0,
    }),
  };
  if (!useOwnAccount) {
    purchaseUnit.payee = { merchant_id: input.merchantId };
  }
  if (hasShipping && input.shipping) {
    purchaseUnit.shipping = paypalShippingUnit(input.shipping);
  }

  const data = await paypalFetch<{ id: string; links?: Link[] }>(
    "/v2/checkout/orders",
    {
      method: "POST",
      body: JSON.stringify({
        intent: "CAPTURE",
        purchase_units: [purchaseUnit],
        application_context: {
          brand_name: "Vendl",
          // Prefer login in sandbox; live allows login or guest card.
          landing_page:
            (process.env.PAYPAL_MODE || "sandbox").toLowerCase() === "live"
              ? "NO_PREFERENCE"
              : "LOGIN",
          user_action: "PAY_NOW",
          shipping_preference: hasShipping
            ? "SET_PROVIDED_ADDRESS"
            : "NO_SHIPPING",
          return_url: input.successUrl,
          cancel_url: input.cancelUrl,
        },
      }),
    },
  );

  const url = approveUrl(data.links);
  if (!url) throw new Error("PayPal did not return an approve URL.");
  return { paypalOrderId: data.id, approveUrl: url };
}

export async function getPayPalOrder(paypalOrderId: string) {
  return paypalFetch<PayPalOrderResult>(
    `/v2/checkout/orders/${paypalOrderId}`,
  );
}

export async function capturePayPalOrder(paypalOrderId: string) {
  try {
    return await paypalFetch<PayPalOrderResult>(
      `/v2/checkout/orders/${paypalOrderId}/capture`,
      { method: "POST", body: "{}" },
    );
  } catch (error) {
    const existing = await getPayPalOrder(paypalOrderId);
    if (existing.status === "COMPLETED") return existing;
    throw error;
  }
}
