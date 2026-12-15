"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useMemo, useState, useTransition } from "react";
import DemoCardHint from "@/components/DemoCardHint";
import RestockOptIn from "@/components/RestockOptIn";
import CheckoutCashConfirm from "./CheckoutCashConfirm";
import CheckoutLocalTransferConfirm from "./CheckoutLocalTransferConfirm";
import CheckoutPayStep from "./CheckoutPayStep";
import StandCartLineList from "./StandCartLineList";
import TapAndGoInterestCta from "./TapAndGoInterestCta";
import {
  confirmCashCheckout,
  confirmLocalTransferCheckout,
} from "./actions";
import {
  isEmbeddedCheckout,
  notifyDemoSale,
  storePendingDemoSale,
} from "@/lib/demo-sale-message";
import type { DemoProduct } from "@/lib/demo";
import {
  resolveCartUpsell,
  type CartUpsellOffer as CartUpsellConfig,
  type PagePreOrderUpsell,
} from "@/lib/cart-upsell";
import { resolveAddonPricing } from "@/lib/preorder-upsell-pricing";
import type { PublicProductCard } from "@/lib/public-product";
import { formatMoney } from "@/lib/public-product";
import { stallsidePassOnFeeCents } from "@/lib/money";
import { splitDepositBalance } from "@/lib/deposit-split";
import {
  pruneStandCart,
  productQtyInCart,
  setCartLineQuantity,
  writeStandCartLines,
  type CartLine,
} from "@/lib/stand-cart-storage";
import {
  CART_MIX_COLLECTION_DAYS,
  CART_MIX_TAKE_NOW_PREORDER,
  type PreOrderPaymentTiming,
} from "@/lib/pre-order";
import {
  applyPageScheduleToCard,
  cartScheduleToFields,
  type CartPreOrderPageSchedule,
} from "@/lib/pre-order-page-schedule";
import { DEFAULT_TIMEZONE } from "@/lib/stand-timezone";
import { cartLineKey, unitPriceWithOptions } from "@/lib/product-options";
import {
  formatTierSaving,
  lineTotalWithTiers,
} from "@/lib/price-tiers";
import { standCatalogPath } from "@/lib/stand-seo";
import PreOrderDetails from "./PreOrderDetails";
import CartUpsellOffer from "./CartUpsellOffer";
import { startCardCheckout } from "./digital-checkout-actions";
import { placePayAtPickupOrder } from "./pay-at-pickup-actions";

type LocalTransferInfo = {
  methodId: string;
  buttonLabel: string;
  aliasLabel: string;
  alias: string;
};

type FirstOrderOffer = {
  enabled: boolean;
  percent: number;
  amountCents: number | null;
};

function stockTone(label: string) {
  if (label.startsWith("Sold out") || label.startsWith("Orders closed")) {
    return "text-[var(--gone)]";
  }
  if (label === "Low stock") return "text-[var(--warn)]";
  return "text-[var(--ok)]";
}

function cartConflictMessage(
  target: PublicProductCard,
  other: PublicProductCard,
): string | null {
  if (Boolean(other.isPreOrder) !== Boolean(target.isPreOrder)) {
    return CART_MIX_TAKE_NOW_PREORDER;
  }
  if (
    target.isPreOrder &&
    other.isPreOrder &&
    other.collectionAtMs !== target.collectionAtMs
  ) {
    return CART_MIX_COLLECTION_DAYS;
  }
  return null;
}

export default function StandCartCheckout({
  standSlug,
  currency,
  products,
  cashEnabled,
  cardEnabled,
  squareEnabled = false,
  paypalEnabled,
  paypalClientId,
  paypalMerchantId,
  paypalSandbox,
  localTransfer,
  demoProduct,
  restockStandId,
  passFeeToCustomer = false,
  stallsideFeeApplies = false,
  upsell = null,
  preOrderUpsell = null,
  pagePreOrderUpsells = [],
  preOrderPages = [],
  timeZone = DEFAULT_TIMEZONE,
  firstOrder = null,
}: {
  standSlug: string;
  currency: string;
  products: PublicProductCard[];
  cashEnabled: boolean;
  cardEnabled: boolean;
  squareEnabled?: boolean;
  paypalEnabled: boolean;
  paypalClientId: string | null;
  paypalMerchantId: string | null;
  paypalSandbox: boolean;
  localTransfer: LocalTransferInfo | null;
  demoProduct?: DemoProduct | null;
  restockStandId?: string | null;
  passFeeToCustomer?: boolean;
  stallsideFeeApplies?: boolean;
  /** Stand-level default; product-level upsells on PublicProductCard win when set. */
  upsell?: CartUpsellConfig | null;
  preOrderUpsell?: CartUpsellConfig | null;
  pagePreOrderUpsells?: PagePreOrderUpsell[];
  /** Active pre-order pages so cart lines can show the page they came from. */
  preOrderPages?: CartPreOrderPageSchedule[];
  timeZone?: string;
  firstOrder?: FirstOrderOffer | null;
}) {
  const [cartLines, setCartLines] = useState<CartLine[]>([]);
  const [hydrated, setHydrated] = useState(false);
  const [step, setStep] = useState<"cart" | "pay" | "cash-confirm" | "lt-confirm">(
    "cart",
  );
  const [paidVia, setPaidVia] = useState<"cash" | "local_transfer" | "square" | "pickup" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [cardTabHint, setCardTabHint] = useState(false);
  const [done, setDone] = useState(false);
  const [pending, startTransition] = useTransition();
  const [customerName, setCustomerName] = useState("");
  const [customerEmail, setCustomerEmail] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [deliveryAddressLine1, setDeliveryAddressLine1] = useState("");
  const [deliverySuburb, setDeliverySuburb] = useState("");
  const [deliveryPostcode, setDeliveryPostcode] = useState("");
  const [deliveryNotes, setDeliveryNotes] = useState("");
  const [payPick, setPayPick] = useState<PreOrderPaymentTiming | null>(null);

  const productIds = products.map((p) => p.id).join(",");

  useEffect(() => {
    setCartLines(
      pruneStandCart(standSlug, productIds ? productIds.split(",") : []),
    );
    setHydrated(true);
  }, [standSlug, productIds]);

  function persist(next: CartLine[]) {
    setCartLines(next);
    writeStandCartLines(standSlug, next);
  }

  const lines = useMemo(() => {
    const pageById = new Map(preOrderPages.map((p) => [p.id, p]));
    return cartLines
      .map((line) => {
        const raw = products.find((p) => p.id === line.productId);
        if (!raw) return null;
        let page = line.preOrderPageId
          ? pageById.get(line.preOrderPageId) ?? null
          : null;
        if (!page && raw.isPreOrder) {
          const candidates = preOrderPages.filter((p) =>
            p.productIds.includes(raw.id),
          );
          if (candidates.length === 1) page = candidates[0];
          else if (line.collectionAtMs != null) {
            page =
              candidates.find((p) => p.collectionAtMs === line.collectionAtMs) ??
              null;
          }
        }
        const product = page
          ? applyPageScheduleToCard(raw, cartScheduleToFields(page), timeZone)
          : raw;
        const deltas = product.optionGroups.map((g, i) => {
          const choice = g.choices.find((c) => c.id === line.choiceIds[i]);
          return choice?.priceDeltaCents ?? 0;
        });
        const labels = product.optionGroups
          .map((g, i) => {
            const choice = g.choices.find((c) => c.id === line.choiceIds[i]);
            return choice ? `${g.name}: ${choice.name}` : null;
          })
          .filter(Boolean)
          .join(" · ");
        const baseUnit = unitPriceWithOptions(product.priceCents, deltas);
        const asUpsell = Boolean(line.asUpsell);
        let unitCents = baseUnit;
        let lineTotalCents = baseUnit * line.quantity;
        let usedTier = false;
        let saveCents = 0;
        if (asUpsell) {
          let priced = false;
          for (const cl of cartLines) {
            if (cl.asUpsell) continue;
            const trigger = products.find((p) => p.id === cl.productId);
            if (trigger?.preOrderUpsellProductId === product.id) {
              const list =
                trigger.preOrderUpsellPriceCents ?? product.priceCents;
              unitCents = resolveAddonPricing(
                list,
                trigger.preOrderUpsellDiscountKind,
                trigger.preOrderUpsellDiscountValue,
              ).saleCents;
              priced = true;
              break;
            }
            if (trigger?.upsellProductId === product.id) {
              unitCents = trigger.upsellPriceCents ?? product.priceCents;
              priced = true;
              break;
            }
          }
          if (!priced) {
            const pageOffer = pagePreOrderUpsells.find(
              (o) => o.productId === product.id,
            );
            if (pageOffer) {
              unitCents = pageOffer.priceCents;
              priced = true;
            }
          }
          if (!priced && preOrderUpsell?.productId === product.id) {
            unitCents = preOrderUpsell.priceCents;
          } else if (!priced && upsell?.productId === product.id) {
            unitCents = upsell.priceCents;
          }
          lineTotalCents = unitCents * line.quantity;
        } else {
          const priced = lineTotalWithTiers(
            baseUnit,
            line.quantity,
            product.priceTiers,
          );
          unitCents = priced.unitPriceCents;
          lineTotalCents = priced.lineTotalCents;
          usedTier = priced.usedTier;
          if (usedTier) {
            saveCents = formatTierSaving(
              baseUnit,
              line.quantity,
              lineTotalCents,
            );
          }
        }
        return {
          key: `${cartLineKey(line.productId, line.choiceIds)}${asUpsell ? "|u" : ""}`,
          product,
          preOrderPageId: page?.id ?? line.preOrderPageId,
          quantity: line.quantity,
          choiceIds: line.choiceIds,
          asUpsell,
          optionsLabel: labels || null,
          unitCents,
          lineTotalCents,
          usedTier,
          saveCents,
        };
      })
      .filter((l): l is NonNullable<typeof l> => Boolean(l));
  }, [
    products,
    cartLines,
    upsell,
    preOrderUpsell,
    pagePreOrderUpsells,
    preOrderPages,
    timeZone,
  ]);

  const preOrderOnly =
    lines.length > 0 && lines.every((l) => l.product.isPreOrder);
  const payOptions = preOrderOnly ? (lines[0]?.product.paymentOptions ?? []) : [];
  const payTiming = payPick && payOptions.includes(payPick) ? payPick : (payOptions[0] ?? null);
  const payAtPickup = payTiming === "PAY_AT_PICKUP";
  const cardPayTiming =
    payTiming === "PAY_UPFRONT" || payTiming === "DEPOSIT_THEN_BALANCE" ? payTiming : undefined;
  const subtotal = lines.reduce((sum, l) => sum + l.lineTotalCents, 0);
  const total = subtotal;
  const passOnApplies = stallsideFeeApplies && passFeeToCustomer && total > 0;
  const cardFeeCents = passOnApplies ? stallsidePassOnFeeCents(total) : 0;
  const cardTotalCents = total + cardFeeCents;
  const squareTotalCents =
    total + (passOnApplies ? stallsidePassOnFeeCents(total) : 0);
  const depositPercent =
    payTiming === "DEPOSIT_THEN_BALANCE" ? (lines[0]?.product.depositPercent ?? 30) : null;
  const squareDeposit = (() => {
    if (depositPercent == null || total <= 0) return null;
    const split = splitDepositBalance(total, depositPercent);
    if (split.balanceCents <= 0) return null;
    const fee = passOnApplies ? stallsidePassOnFeeCents(split.depositCents) : 0;
    return { amountCents: split.depositCents + fee, balanceCents: split.balanceCents };
  })();
  const payload = lines.map((l) => ({
    productId: l.product.id,
    quantity: l.quantity,
    choiceIds: l.choiceIds,
    asUpsell: l.asUpsell || undefined,
    preOrderPageId: l.preOrderPageId || undefined,
  }));
  const activeUpsell = useMemo(
    () =>
      resolveCartUpsell({
        cartLines,
        products,
        standUpsell: upsell,
        pagePreOrderUpsells,
        standPreOrderUpsell: preOrderUpsell,
      }),
    [cartLines, products, upsell, preOrderUpsell, pagePreOrderUpsells],
  );
  const showUpsell = Boolean(activeUpsell) && step === "cart";
  const firstOrderHint = firstOrder?.enabled
    ? firstOrder.amountCents != null && firstOrder.amountCents > 0
      ? `First visit? Enter email for ${formatMoney(firstOrder.amountCents, currency)} off`
      : `First visit? Enter email for ${firstOrder.percent}% off`
    : null;
  const deliverOnly =
    preOrderOnly && lines.every((l) => l.product.handoverMode === "DELIVER");
  const hasMixedCart =
    lines.some((l) => l.product.isPreOrder) &&
    lines.some((l) => !l.product.isPreOrder);

  function bump(line: (typeof lines)[number], delta: number) {
    const nextQty = line.quantity + delta;
    if (nextQty > 0) {
      for (const o of products) {
        if (
          o.id === line.product.id ||
          productQtyInCart(cartLines, o.id) <= 0
        ) {
          continue;
        }
        const msg = cartConflictMessage(line.product, o);
        if (msg) {
          setError(msg);
          return;
        }
      }
    }
    setError(null);
    persist(
      setCartLineQuantity(
        standSlug,
        line.product.id,
        line.choiceIds,
        nextQty,
        line.product.soldOut ? 0 : line.product.stockQuantity,
      ),
    );
  }

  function finishOk(via: "cash" | "local_transfer" | "square" | "pickup") {
    persist([]);
    const sale = {
      standSlug,
      via: via === "local_transfer" ? via : ("cash" as const),
      totalCents: total,
      currency,
    };
    if (demoProduct) {
      storePendingDemoSale(sale);
      if (isEmbeddedCheckout()) {
        notifyDemoSale(sale);
        return;
      }
      window.location.href = `/demo/owner?product=${demoProduct}`;
      return;
    }
    setPaidVia(via);
    setDone(true);
    notifyDemoSale(sale);
  }

  function payCash() {
    setError(null);
    startTransition(async () => {
      const email = customerEmail.trim();
      const result = await confirmCashCheckout({
        standSlug,
        items: payload,
        receiptEmail: email || null,
        claimFirstOrder: Boolean(firstOrder?.enabled && email),
      });
      if ("error" in result && result.error) {
        setError(result.error);
        return;
      }
      if ("orderNumber" in result) finishOk("cash");
    });
  }

  function placePickupOrder() {
    setError(null);
    startTransition(async () => {
      const result = await placePayAtPickupOrder({
        standSlug,
        items: payload,
        customerName: customerName.trim(),
        customerEmail: customerEmail.trim(),
        customerPhone: customerPhone.trim(),
      });
      if ("error" in result) {
        setError(result.error);
        return;
      }
      finishOk("pickup");
    });
  }

  function payLocalTransfer() {
    setError(null);
    startTransition(async () => {
      const email = customerEmail.trim();
      const result = await confirmLocalTransferCheckout({
        standSlug,
        items: payload,
        receiptEmail: email || null,
        claimFirstOrder: Boolean(firstOrder?.enabled && email),
      });
      if ("error" in result && result.error) {
        setError(result.error);
        return;
      }
      if ("orderNumber" in result) finishOk("local_transfer");
    });
  }

  function payCard() {
    setError(null);
    setCardTabHint(false);
    if (preOrderOnly && !customerName.trim()) {
      setError(
        deliverOnly
          ? "Enter your name for delivery."
          : "Enter your name for collection.",
      );
      return;
    }
    if (preOrderOnly && !customerEmail.trim()) {
      setError("Enter your email for order details.");
      return;
    }
    if (
      deliverOnly &&
      (!deliveryAddressLine1.trim() ||
        !deliverySuburb.trim() ||
        !deliveryPostcode.trim())
    ) {
      setError("Enter a delivery address.");
      return;
    }
    startTransition(async () => {
      const result = await startCardCheckout({
        standSlug,
        items: payload,
        customerName: preOrderOnly ? customerName.trim() : undefined,
        customerEmail: customerEmail.trim() || undefined,
        customerPhone: preOrderOnly ? customerPhone.trim() : undefined,
        deliveryAddressLine1: deliverOnly
          ? deliveryAddressLine1.trim()
          : undefined,
        deliverySuburb: deliverOnly ? deliverySuburb.trim() : undefined,
        deliveryPostcode: deliverOnly ? deliveryPostcode.trim() : undefined,
        deliveryNotes: deliverOnly ? deliveryNotes.trim() : undefined,
        payTiming: cardPayTiming,
      });
      if ("error" in result && result.error) {
        setError(result.error);
        return;
      }
      if ("url" in result && result.url) {
        if (isEmbeddedCheckout()) {
          const opened = window.open(result.url, "_blank", "noopener,noreferrer");
          if (!opened) {
            setError(
              "Allow pop-ups to open Stripe Checkout, or use Open full screen.",
            );
            return;
          }
          setCardTabHint(true);
          return;
        }
        persist([]);
        window.location.href = result.url;
      }
    });
  }

  if (!hydrated) {
    return <p className="mt-8 text-[var(--muted)]">Loading cart…</p>;
  }

  if (done) {
    return (
      <div className="mt-10 flex flex-col gap-4">
        <div className="relative overflow-hidden rounded-[var(--radius)] border border-[var(--line)] bg-[var(--panel)] p-8">
          <div
            aria-hidden
            className="absolute left-4 top-4 size-8 border-l-[3px] border-t-[3px] border-[var(--leaf)]"
            style={{ borderTopLeftRadius: 8 }}
          />
          <h2 className="font-[family-name:var(--font-display)] text-3xl font-bold tracking-tight">
            Thank you
          </h2>
          <p className="mt-3 text-xl text-[var(--muted)]">
            {paidVia === "local_transfer"
              ? "Marked as paid. The owner will see this in their account shortly."
              : paidVia === "pickup"
                ? "Pre-order placed. We've emailed your order details. Pay when you collect."
                : paidVia === "square"
                  ? "Card payment confirmed. You're all set."
                  : "Cash payment confirmed. You're all set."}
          </p>
          {restockStandId ? (
            <RestockOptIn standId={restockStandId} inputId="restock-email-cash" />
          ) : null}
        </div>
        {!cardEnabled && !squareEnabled && !paypalEnabled ? (
          <TapAndGoInterestCta standSlug={standSlug} />
        ) : null}
        <Link
          href={standCatalogPath(standSlug)}
          className="text-center font-semibold text-[var(--leaf-dark)] underline"
        >
          Back to shop
        </Link>
      </div>
    );
  }

  if (lines.length === 0) {
    return (
      <div className="mt-10 flex flex-col gap-4">
        <p className="text-xl text-[var(--muted)]">Your cart is empty.</p>
        <Link
          href={standCatalogPath(standSlug)}
          className="font-semibold text-[var(--leaf-dark)] underline"
        >
          Browse products
        </Link>
      </div>
    );
  }

  return (
    <div className="mt-6 flex flex-col gap-4 pb-40">
      <StandCartLineList
        lines={lines}
        currency={currency}
        step={step}
        cartLines={cartLines}
        onBump={bump}
      />

      {showUpsell && activeUpsell ? (
        <CartUpsellOffer
          name={activeUpsell.name}
          priceCents={activeUpsell.priceCents}
          compareAtCents={activeUpsell.compareAtCents}
          currency={currency}
          onAdd={() => {
            const from = cartLines.find((l) => l.preOrderPageId);
            persist([
              ...cartLines,
              {
                productId: activeUpsell.productId,
                quantity: 1,
                choiceIds: [],
                asUpsell: true,
                ...(from?.preOrderPageId
                  ? {
                      preOrderPageId: from.preOrderPageId,
                      collectionAtMs: from.collectionAtMs,
                    }
                  : {}),
              },
            ]);
          }}
        />
      ) : null}

      {hasMixedCart ? (
        <p className="text-lg text-[var(--gone)]">{CART_MIX_TAKE_NOW_PREORDER}</p>
      ) : error ? (
        <p className="text-lg text-[var(--gone)]">{error}</p>
      ) : null}
      {cardTabHint ? (
        <p className="rounded-lg border border-[var(--line)] bg-[var(--panel)] px-4 py-3 text-sm">
          Stripe Checkout opened in a new tab.
        </p>
      ) : null}
      {step === "cart" && demoProduct && cardEnabled ? <DemoCardHint /> : null}

      {step === "pay" ? (
        <CheckoutPayStep
          cashEnabled={cashEnabled}
          cardEnabled={cardEnabled}
          squareEnabled={squareEnabled}
          paypalEnabled={paypalEnabled}
          paypalClientId={paypalClientId}
          paypalMerchantId={paypalMerchantId}
          paypalSandbox={paypalSandbox}
          currency={currency}
          standSlug={standSlug}
          items={payload}
          subtotalCents={total}
          cardFeeCents={cardFeeCents}
          cardTotalCents={cardTotalCents}
          squareTotalCents={squareTotalCents}
          squareDeposit={squareDeposit}
          localTransferLabel={localTransfer?.buttonLabel ?? null}
          pending={pending}
          showDemoCardHint={Boolean(demoProduct)}
          preOrderOnly={preOrderOnly}
          deliverOnly={deliverOnly}
          payAtPickup={payAtPickup}
          onPayAtPickup={placePickupOrder}
          payChoice={
            payTiming && payOptions.length > 1
              ? {
                  options: payOptions,
                  value: payTiming,
                  depositPercent: lines[0]?.product.depositPercent ?? null,
                  onChange: setPayPick,
                }
              : null
          }
          cardPayTiming={cardPayTiming}
          firstOrderHint={firstOrderHint}
          customerName={customerName}
          customerEmail={customerEmail}
          customerPhone={customerPhone}
          deliveryAddressLine1={deliveryAddressLine1}
          deliverySuburb={deliverySuburb}
          deliveryPostcode={deliveryPostcode}
          deliveryNotes={deliveryNotes}
          onCustomerName={setCustomerName}
          onCustomerEmail={setCustomerEmail}
          onCustomerPhone={setCustomerPhone}
          onDeliveryAddressLine1={setDeliveryAddressLine1}
          onDeliverySuburb={setDeliverySuburb}
          onDeliveryPostcode={setDeliveryPostcode}
          onDeliveryNotes={setDeliveryNotes}
          onCash={() => setStep("cash-confirm")}
          onLocalTransfer={() => setStep("lt-confirm")}
          onCard={payCard}
          onSquareSuccess={() => {
            finishOk("square");
          }}
          onPayPalError={setError}
          onBack={() => setStep("cart")}
        />
      ) : null}

      {step === "cash-confirm" ? (
        <CheckoutCashConfirm
          amountLabel={formatMoney(total, currency)}
          pending={pending}
          onConfirm={payCash}
          onBack={() => setStep("pay")}
        />
      ) : null}

      {step === "lt-confirm" && localTransfer ? (
        <CheckoutLocalTransferConfirm
          amountLabel={formatMoney(total, currency)}
          aliasLabel={localTransfer.aliasLabel}
          alias={localTransfer.alias}
          buttonLabel={localTransfer.buttonLabel}
          pending={pending}
          onConfirm={payLocalTransfer}
          onBack={() => setStep("pay")}
        />
      ) : null}

      {step === "cart" ? (
        <div className="fixed inset-x-0 bottom-0 z-20 border-t border-[var(--line)] bg-[var(--panel)]/95 px-4 py-4 backdrop-blur pb-[max(1rem,env(safe-area-inset-bottom))]">
          <div className="mx-auto flex max-w-lg flex-col gap-3">
            <div className="flex items-baseline justify-between gap-3">
              <p className="text-base text-[var(--muted)]">Total</p>
              <p className="font-receipt text-3xl font-semibold tabular-nums">
                {formatMoney(total, currency)}
              </p>
            </div>
            <button
              type="button"
              disabled={pending || total <= 0}
              onClick={() => {
                if (hasMixedCart) {
                  setError(CART_MIX_TAKE_NOW_PREORDER);
                  return;
                }
                setError(null);
                setStep("pay");
              }}
              className="w-full rounded-[var(--radius-pill)] bg-[var(--leaf)] px-6 py-4 text-lg font-semibold text-white disabled:opacity-50"
            >
              Continue to payment
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
