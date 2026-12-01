import { paypalAuthAssertion } from "@/lib/paypal-auth-assertion";
import { paypalDirectMerchantId, paypalFetch } from "@/lib/paypal";
import { paypalMoneyValue } from "@/lib/paypal-shipping";

/** Refund via Payments API; marketplace sellers need partner REFUND consent + auth assertion. */
export async function refundPayPalCapture(input: {
  captureId: string;
  merchantId: string;
  amountCents: number;
  currency: string;
  idempotencyKey: string;
}): Promise<void> {
  const platformId = paypalDirectMerchantId();
  const useOwnAccount =
    Boolean(platformId) && input.merchantId === platformId;
  const headers: Record<string, string> = {
    "PayPal-Request-Id": input.idempotencyKey,
  };
  if (!useOwnAccount) {
    headers["PayPal-Auth-Assertion"] = paypalAuthAssertion(input.merchantId);
  }

  await paypalFetch(
    `/v2/payments/captures/${encodeURIComponent(input.captureId)}/refund`,
    {
      method: "POST",
      headers,
      body: JSON.stringify({
        amount: {
          currency_code: input.currency.toUpperCase(),
          value: paypalMoneyValue(input.amountCents),
        },
      }),
    },
  );
}
