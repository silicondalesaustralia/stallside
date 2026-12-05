"use client";

import Script from "next/script";
import { useEffect, useRef, useState } from "react";
import type { HandoverValue } from "@/lib/fulfilment/handover-choice";
import { startPayPalCheckout } from "./paypal-checkout-actions";
import { useCheckoutSuccessPath } from "@/components/storefront/use-cart-href";

type CartItem = {
  productId: string;
  variantId?: string;
  quantity: number;
  choiceIds?: string[];
  asUpsell?: boolean;
};

type PayPalButtonsApi = {
  FUNDING: { PAYPAL: string };
  Buttons: (config: {
    fundingSource?: string;
    style?: Record<string, string | number | boolean>;
    createOrder: () => Promise<string>;
    onApprove: (data: { orderID: string }) => Promise<void>;
    onCancel?: () => void;
    onError?: (err: unknown) => void;
  }) => { render: (selector: string) => Promise<void> };
};

declare global {
  interface Window {
    paypal?: PayPalButtonsApi;
  }
}

function buildSdkSrc(
  clientId: string,
  merchantId: string,
  currency: string,
  sandbox?: boolean,
) {
  const src = new URL("https://www.paypal.com/sdk/js");
  src.searchParams.set("client-id", clientId.trim());
  // Required when the order payee is not the client-id's own account.
  if (merchantId.trim()) src.searchParams.set("merchant-id", merchantId.trim());
  src.searchParams.set("currency", currency.toUpperCase());
  src.searchParams.set("intent", "capture");
  src.searchParams.set("components", "buttons");
  if (sandbox) {
    src.searchParams.set("enable-funding", "paypal");
    src.searchParams.set("disable-funding", "card,credit,paylater,venmo");
  }
  return src.toString();
}

export default function PayPalCheckoutButton({
  clientId,
  merchantId,
  currency,
  standSlug,
  items,
  customerChoiceAmountCents,
  customerName = "",
  customerEmail = "",
  customerPhone = "",
  smsMarketingOptIn = false,
  deliveryAddressLine1,
  deliverySuburb,
  deliveryPostcode,
  deliveryNotes,
  handoverMode = "COLLECT",
  couponCode = null,
  sandbox,
  disabled,
  onError,
}: {
  clientId: string;
  merchantId: string;
  currency: string;
  standSlug: string;
  items?: CartItem[];
  customerChoiceAmountCents?: number;
  customerName?: string;
  customerEmail?: string;
  customerPhone?: string;
  smsMarketingOptIn?: boolean;
  deliveryAddressLine1?: string;
  deliverySuburb?: string;
  deliveryPostcode?: string;
  deliveryNotes?: string;
  handoverMode?: HandoverValue;
  couponCode?: string | null;
  sandbox?: boolean;
  disabled?: boolean;
  onError: (message: string) => void;
}) {
  const hostId = useRef(`pp-${Math.random().toString(36).slice(2, 9)}`).current;
  const orderIdRef = useRef<string | null>(null);
  const cancelTokenRef = useRef<string | null>(null);
  const itemsRef = useRef(items);
  itemsRef.current = items;
  const couponRef = useRef(couponCode);
  useEffect(() => {
    couponRef.current = couponCode;
  }, [couponCode]);
  const shopperRef = useRef({
    customerName,
    customerEmail,
    customerPhone,
    smsMarketingOptIn,
    deliveryAddressLine1,
    deliverySuburb,
    deliveryPostcode,
    deliveryNotes,
    handoverMode,
  });
  shopperRef.current = {
    customerName,
    customerEmail,
    customerPhone,
    smsMarketingOptIn,
    deliveryAddressLine1,
    deliverySuburb,
    deliveryPostcode,
    deliveryNotes,
    handoverMode,
  };
  const amountRef = useRef(customerChoiceAmountCents);
  const siteSuccessPath = useCheckoutSuccessPath();
  const successPath = customerChoiceAmountCents != null ? "/checkout/success" : siteSuccessPath;
  amountRef.current = customerChoiceAmountCents;
  const onErrorRef = useRef(onError);
  onErrorRef.current = onError;
  const [sdkReady, setSdkReady] = useState(false);
  const [fallback, setFallback] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (window.paypal) {
      setSdkReady(true);
      return;
    }
    const start = Date.now();
    const id = window.setInterval(() => {
      if (window.paypal) {
        setSdkReady(true);
        window.clearInterval(id);
      } else if (Date.now() - start > 12_000) {
        window.clearInterval(id);
        setFallback(true);
      }
    }, 200);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    if (!sdkReady || !window.paypal || disabled) return;
    const el = document.getElementById(hostId);
    if (!el || el.childElementCount > 0) return;

    void window.paypal
      .Buttons({
        ...(sandbox ? { fundingSource: window.paypal.FUNDING.PAYPAL } : {}),
        style: {
          layout: "vertical",
          color: "gold",
          shape: "rect",
          label: "paypal",
          tagline: false,
          height: 55,
        },
        createOrder: async () => {
          const amount = amountRef.current;
          const shopper = shopperRef.current;
          const result = await startPayPalCheckout(
            amount != null
              ? { standSlug, customerChoiceAmountCents: amount, ...shopper }
              : {
                  standSlug,
                  items: itemsRef.current ?? [],
                  couponCode: couponRef.current,
                  ...shopper,
                },
          );
          if ("error" in result && result.error) {
            onErrorRef.current(result.error);
            throw new Error(result.error);
          }
          if (!("paypalOrderId" in result) || !result.paypalOrderId) {
            onErrorRef.current("Could not start PayPal checkout.");
            throw new Error("missing order");
          }
          orderIdRef.current = result.orderId ?? null;
          cancelTokenRef.current =
            "cancelToken" in result ? (result.cancelToken ?? null) : null;
          return result.paypalOrderId;
        },
        onApprove: async (data) => {
          const orderId = orderIdRef.current;
          if (!orderId) {
            onErrorRef.current("PayPal order missing after approval.");
            return;
          }
          window.location.href = `${successPath}?order_id=${encodeURIComponent(orderId)}&paypal=1&token=${encodeURIComponent(data.orderID)}`;
        },
        onCancel: () => {
          const orderId = orderIdRef.current;
          const cancelToken = cancelTokenRef.current;
          if (orderId && cancelToken) {
            window.location.href = `/checkout/cancelled?order=${encodeURIComponent(orderId)}&token=${encodeURIComponent(cancelToken)}`;
          }
        },
        onError: () => onErrorRef.current("PayPal checkout failed. Try again."),
      })
      .render(`#${hostId}`)
      .catch(() => {
        setFallback(true);
        onErrorRef.current("Could not render PayPal - use Continue below.");
      });
  }, [sdkReady, disabled, hostId, standSlug, sandbox, successPath]);

  async function redirectCheckout() {
    setBusy(true);
    try {
      const shopper = shopperRef.current;
      const result = await startPayPalCheckout(
        amountRef.current != null
          ? { standSlug, customerChoiceAmountCents: amountRef.current, ...shopper }
          : {
              standSlug,
              items: itemsRef.current ?? [],
              couponCode: couponRef.current,
              ...shopper,
            },
      );
      if ("error" in result && result.error) {
        onErrorRef.current(result.error);
        return;
      }
      if ("url" in result && result.url) {
        window.location.href = result.url;
        return;
      }
      onErrorRef.current("Could not start PayPal checkout.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className={disabled ? "pointer-events-none opacity-50" : undefined}>
      <Script
        src={buildSdkSrc(clientId, merchantId, currency, sandbox)}
        strategy="afterInteractive"
        onLoad={() => {
          if (window.paypal) setSdkReady(true);
        }}
        onReady={() => {
          if (window.paypal) setSdkReady(true);
        }}
        onError={() => setFallback(true)}
      />
      <div className="overflow-hidden rounded-[var(--radius)] [&_iframe]:rounded-[var(--radius)] [&_.paypal-buttons]:rounded-[var(--radius)] [&_.paypal-buttons-context-iframe]:rounded-[var(--radius)]">
        <div id={hostId} className="min-h-[55px] w-full" />
      </div>
      {!sdkReady && !fallback ? (
        <p className="text-center text-sm text-[var(--muted)]">Loading PayPal…</p>
      ) : null}
      {fallback ? (
        <button
          type="button"
          disabled={disabled || busy}
          onClick={() => void redirectCheckout()}
          className="mt-2 w-full rounded-[var(--radius)] border border-[var(--line)] bg-[var(--panel)] px-5 py-5 text-left text-xl font-semibold disabled:opacity-50"
        >
          {busy ? "Opening PayPal…" : "Continue with PayPal"}
        </button>
      ) : null}
    </div>
  );
}
