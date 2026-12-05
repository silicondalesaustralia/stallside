"use client";

import PaymentBrandIcon from "@/components/PaymentBrandIcon";
import PaymentIconRow from "@/components/PaymentIconRow";
import PoweredByRail from "@/components/PoweredByRail";
import DemoCardHint from "@/components/DemoCardHint";
import { stripeCheckoutBrandsForCurrency } from "@/lib/payment-brand-assets";
import { formatMoney } from "@/lib/public-product";
import CardInterestButton from "./CardInterestButton";
import PayPalCheckoutButton from "./PayPalCheckoutButton";
import SquareWebPayButton from "./SquareWebPayButton";
import PreOrderContactFields from "./PreOrderContactFields";
import PreOrderPayChoice, { type PreOrderPayChoiceValue } from "./PreOrderPayChoice";
import type { CardPayTiming } from "@/lib/pre-order-pay-options";
import PayAtPickupButton from "./PayAtPickupButton";
import HandoverPicker from "./HandoverPicker";
import type { HandoverValue } from "@/lib/fulfilment/handover-choice";
import SectionCopy from "@/components/studio/SectionCopy";
import { CHECKOUT_COPY } from "@/lib/storefront/checkout-copy";

type CartItem = {
  productId: string;
  variantId?: string;
  quantity: number;
  choiceIds?: string[];
  asUpsell?: boolean;
};

type CheckoutPayStepProps = {
  cashEnabled: boolean;
  cardEnabled: boolean;
  squareEnabled?: boolean;
  paypalEnabled: boolean;
  paypalClientId: string | null;
  paypalMerchantId: string | null;
  paypalSandbox: boolean;
  currency: string;
  standSlug: string;
  items?: CartItem[];
  customerChoiceAmountCents?: number;
  /** Cart total for card-demand logging. */
  subtotalCents?: number;
  /** Shipping included in subtotalCents (shipped shop orders). */
  shippingCents?: number;
  /** Pass-on Vendl fee (0 when absorb or Pro). */
  cardFeeCents?: number;
  cardTotalCents?: number;
  /** Square charge total (no Stripe fixed fee). */
  squareTotalCents?: number;
  /** Deposit carts on Square: charged now vs. charged before handover. */
  squareDeposit?: { amountCents: number; balanceCents: number } | null;
  localTransferLabel: string | null;
  pending: boolean;
  showDemoCardHint?: boolean;
  /** Pre-order carts: card only + name/email/phone. */
  preOrderOnly?: boolean;
  /** Pre-order page set to pay at pickup: no online payment, one place-order button. */
  payAtPickup?: boolean;
  onPayAtPickup?: () => void;
  /** Set when the pre-order page offers more than one way to pay. */
  payChoice?: PreOrderPayChoiceValue | null;
  /** Card option the shopper picked (full or deposit). */
  cardPayTiming?: CardPayTiming;
  /** Delivery orders: card only + contact and delivery address. */
  deliver?: boolean;
  /** Set when the cart allows both pickup and delivery. */
  handoverChoice?: { value: HandoverValue; onChange: (value: HandoverValue) => void } | null;
  /** Offer first-order discount when email provided. */
  firstOrderHint?: string | null;
  couponCode?: string | null;
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  smsMarketingOptIn?: boolean;
  deliveryAddressLine1?: string;
  deliverySuburb?: string;
  deliveryPostcode?: string;
  deliveryNotes?: string;
  onCustomerName: (v: string) => void;
  onCustomerEmail: (v: string) => void;
  onCustomerPhone: (v: string) => void;
  onSmsMarketingOptIn?: (v: boolean) => void;
  onDeliveryAddressLine1?: (v: string) => void;
  onDeliverySuburb?: (v: string) => void;
  onDeliveryPostcode?: (v: string) => void;
  onDeliveryNotes?: (v: string) => void;
  onCash: () => void;
  onLocalTransfer: () => void;
  onCard: () => void;
  onSquareSuccess?: (orderNumber: string) => void;
  onPayPalError: (message: string) => void;
  onBack: () => void;
  backLabel?: string;
};

export default function CheckoutPayStep({
  cashEnabled,
  cardEnabled,
  squareEnabled = false,
  paypalEnabled,
  paypalClientId,
  paypalMerchantId,
  paypalSandbox,
  currency,
  standSlug,
  items = [],
  customerChoiceAmountCents,
  subtotalCents = 0,
  shippingCents = 0,
  cardFeeCents = 0,
  cardTotalCents = 0,
  squareTotalCents,
  squareDeposit = null,
  localTransferLabel,
  pending,
  showDemoCardHint = false,
  preOrderOnly = false,
  payAtPickup = false,
  onPayAtPickup,
  payChoice = null,
  cardPayTiming,
  deliver = false,
  handoverChoice = null,
  firstOrderHint = null,
  couponCode = null,
  customerName,
  customerEmail,
  customerPhone,
  smsMarketingOptIn = false,
  deliveryAddressLine1 = "",
  deliverySuburb = "",
  deliveryPostcode = "",
  deliveryNotes = "",
  onCustomerName,
  onCustomerEmail,
  onCustomerPhone,
  onSmsMarketingOptIn,
  onDeliveryAddressLine1,
  onDeliverySuburb,
  onDeliveryPostcode,
  onDeliveryNotes,
  onCash,
  onLocalTransfer,
  onCard,
  onSquareSuccess,
  onPayPalError,
  onBack,
  backLabel,
}: CheckoutPayStepProps) {
  // Cash / bank transfer stay pickup-only; card, Square and PayPal can ship.
  const cashOnlyBlocked = preOrderOnly || deliver;
  const online = !payAtPickup;
  const showCash = cashEnabled && !cashOnlyBlocked;
  const showLt = Boolean(localTransferLabel) && !cashOnlyBlocked;
  const showPayPal =
    !preOrderOnly &&
    paypalEnabled &&
    Boolean(paypalClientId && paypalMerchantId);
  const deliveryContactIncomplete =
    deliver &&
    (!customerName.trim() ||
      !customerEmail.trim() ||
      !deliveryAddressLine1.trim() ||
      !deliverySuburb.trim() ||
      !deliveryPostcode.trim());
  const preOrderContactIncomplete =
    preOrderOnly && (!customerName.trim() || !customerEmail.trim());
  const onlinePayDisabled = pending || deliveryContactIncomplete || preOrderContactIncomplete;

  return (
    <div className="flex flex-col gap-3">
      {payAtPickup ? (
        <SectionCopy k="pickupHeading" fallback={CHECKOUT_COPY.pickupHeading} as="p" className="block text-xl font-semibold" />
      ) : preOrderOnly ? (
        <SectionCopy k="reserveHeading" fallback={CHECKOUT_COPY.reserveHeading} as="p" className="block text-xl font-semibold" />
      ) : (
        <SectionCopy k="payHeading" fallback={CHECKOUT_COPY.payHeading} as="p" className="block text-xl font-semibold" />
      )}
      {handoverChoice ? (
        <HandoverPicker value={handoverChoice.value} onChange={handoverChoice.onChange} />
      ) : null}
      {deliver && !preOrderOnly ? (
        <p className="rounded-[var(--radius)] border border-[var(--line)] bg-[var(--panel)] px-4 py-3 text-sm">
          Shipping: <strong>{shippingCents > 0 ? formatMoney(shippingCents, currency) : "Free"}</strong>
          <span className="text-[var(--muted)]"> · Total {formatMoney(subtotalCents, currency)}</span>
        </p>
      ) : null}
      {preOrderOnly || deliver ? (
        <PreOrderContactFields
          customerName={customerName}
          customerEmail={customerEmail}
          customerPhone={customerPhone}
          onCustomerName={onCustomerName}
          onCustomerEmail={onCustomerEmail}
          onCustomerPhone={onCustomerPhone}
          smsMarketingOptIn={smsMarketingOptIn}
          onSmsMarketingOptIn={onSmsMarketingOptIn}
          deliver={deliver}
          deliveryAddressLine1={deliveryAddressLine1}
          deliverySuburb={deliverySuburb}
          deliveryPostcode={deliveryPostcode}
          deliveryNotes={deliveryNotes}
          onDeliveryAddressLine1={onDeliveryAddressLine1}
          onDeliverySuburb={onDeliverySuburb}
          onDeliveryPostcode={onDeliveryPostcode}
          onDeliveryNotes={onDeliveryNotes}
        />
      ) : firstOrderHint ? (
        <label className="flex flex-col gap-1 text-sm">
          <span className="font-medium">{firstOrderHint}</span>
          <input
            type="email"
            autoComplete="email"
            value={customerEmail}
            onChange={(e) => onCustomerEmail(e.target.value)}
            placeholder="you@example.com"
            className="rounded-lg border border-[var(--line)] bg-white px-3 py-2.5 text-base"
          />
        </label>
      ) : null}
      {payChoice ? <PreOrderPayChoice {...payChoice} /> : null}
      {payAtPickup && onPayAtPickup ? (
        <PayAtPickupButton
          amountLabel={formatMoney(subtotalCents, currency)}
          pending={pending}
          disabled={!customerName.trim() || !customerEmail.trim()}
          onPlace={onPayAtPickup}
        />
      ) : null}
      {showCash ? (
        <button
          type="button"
          disabled={pending}
          onClick={onCash}
          className="flex items-center gap-4 rounded-[var(--radius)] bg-[var(--site-btn-bg,var(--leaf))] px-5 py-5 text-left text-xl font-semibold text-[var(--site-btn-ink,#fff)] disabled:opacity-50"
        >
          <span className="flex size-12 shrink-0 items-center justify-center rounded-full bg-white/15 text-white">
            <PaymentBrandIcon brand="cash" className="size-7" />
          </span>
          <SectionCopy k="payCash" fallback={CHECKOUT_COPY.payCash} />
        </button>
      ) : null}
      {showLt ? (
        <button
          type="button"
          disabled={pending}
          onClick={onLocalTransfer}
          className="flex items-center gap-4 rounded-[var(--radius)] border border-[var(--line)] bg-[var(--panel)] px-5 py-5 text-left text-xl font-semibold disabled:opacity-50"
        >
          <span className="flex size-12 shrink-0 items-center justify-center rounded-full bg-[var(--wash)]">
            <PaymentBrandIcon brand="payid" className="size-7" />
          </span>
          <span>{localTransferLabel}</span>
        </button>
      ) : null}
      {(squareEnabled || cardEnabled) && online && squareDeposit ? (
        <p className="rounded-[var(--radius)] border border-[var(--line)] bg-[var(--panel)] px-4 py-3 text-sm text-[var(--muted)]">
          Deposit {formatMoney(squareDeposit.amountCents, currency)} now · Balance{" "}
          {formatMoney(squareDeposit.balanceCents, currency)} charged to the same card before handover
        </p>
      ) : null}
      {squareEnabled && online ? (
        <SquareWebPayButton
          standSlug={standSlug}
          items={customerChoiceAmountCents != null ? undefined : items}
          customerChoiceAmountCents={customerChoiceAmountCents}
          customerName={customerName}
          customerEmail={customerEmail}
          customerPhone={customerPhone}
          smsMarketingOptIn={smsMarketingOptIn}
          deliveryAddressLine1={deliver ? deliveryAddressLine1 : undefined}
          deliverySuburb={deliver ? deliverySuburb : undefined}
          deliveryPostcode={deliver ? deliveryPostcode : undefined}
          deliveryNotes={deliver ? deliveryNotes : undefined}
          handoverMode={deliver ? "DELIVER" : "COLLECT"}
          couponCode={couponCode}
          payTiming={cardPayTiming}
          depositMode={Boolean(squareDeposit)}
          amountCents={
            squareDeposit?.amountCents ||
            squareTotalCents ||
            cardTotalCents ||
            subtotalCents + cardFeeCents ||
            subtotalCents
          }
          currency={currency}
          disabled={onlinePayDisabled}
          onError={onPayPalError}
          onSuccess={(orderNumber) => onSquareSuccess?.(orderNumber)}
        />
      ) : null}
      {cardEnabled && online ? (
        <>
          {cardFeeCents > 0 && !squareDeposit ? (
            <p className="rounded-[var(--radius)] border border-[var(--line)] bg-[var(--panel)] px-4 py-3 text-sm text-[var(--muted)]">
              Subtotal {formatMoney(subtotalCents, currency)} · Card fee{" "}
              {formatMoney(cardFeeCents, currency)} · Total{" "}
              {formatMoney(cardTotalCents || subtotalCents + cardFeeCents, currency)}
            </p>
          ) : null}
          <button
            type="button"
            disabled={onlinePayDisabled}
            onClick={onCard}
            className="flex flex-col gap-3 rounded-[var(--radius)] border-2 border-[var(--field)] bg-[var(--panel)] px-5 py-4 text-left disabled:opacity-50"
          >
            <span className="min-w-0">
              <span className="block text-xl font-semibold text-[var(--ink)]">
                {pending ? "Opening checkout…" : <SectionCopy k="cardButton" fallback={CHECKOUT_COPY.cardButton} />}
              </span>
              {!pending ? (
                <span className="mt-0.5 block text-base font-normal text-[var(--muted)]">
                  Card, Apple Pay, Google Pay
                  {currency.toUpperCase() === "AUD" ? ", PayTo" : ""} - and pay
                  later on larger orders
                </span>
              ) : null}
            </span>
            {!pending ? (
              <span className="flex w-full justify-center rounded-[var(--radius)] bg-[var(--wash)] px-3 py-3 text-[var(--ink)]">
                <PaymentIconRow
                  brands={stripeCheckoutBrandsForCurrency(currency)}
                  className="w-full justify-center gap-2.5"
                  size="lg"
                />
              </span>
            ) : null}
            <PoweredByRail rail="stripe" />
          </button>
          {showDemoCardHint ? <DemoCardHint /> : null}
        </>
      ) : null}
      {showPayPal && paypalClientId && paypalMerchantId ? (
        <PayPalCheckoutButton
          clientId={paypalClientId}
          merchantId={paypalMerchantId}
          currency={currency}
          standSlug={standSlug}
          items={customerChoiceAmountCents != null ? undefined : items}
          customerChoiceAmountCents={customerChoiceAmountCents}
          customerName={customerName}
          customerEmail={customerEmail}
          customerPhone={customerPhone}
          smsMarketingOptIn={smsMarketingOptIn}
          deliveryAddressLine1={deliver ? deliveryAddressLine1 : undefined}
          deliverySuburb={deliver ? deliverySuburb : undefined}
          deliveryPostcode={deliver ? deliveryPostcode : undefined}
          deliveryNotes={deliver ? deliveryNotes : undefined}
          handoverMode={deliver ? "DELIVER" : "COLLECT"}
          couponCode={couponCode}
          sandbox={paypalSandbox}
          disabled={onlinePayDisabled}
          onError={onPayPalError}
        />
      ) : null}
      {online && !showCash && !showLt && !cardEnabled && !squareEnabled && !showPayPal ? (
        <p className="rounded-[var(--radius)] border border-dashed border-[var(--line)] bg-[var(--panel)] px-5 py-5 text-lg text-[var(--muted)]">
          <SectionCopy k="noPayment" fallback={CHECKOUT_COPY.noPayment} />
        </p>
      ) : null}
      {!cardEnabled && !squareEnabled && !cashOnlyBlocked ? (
        <CardInterestButton
          standSlug={standSlug}
          subtotalCents={subtotalCents}
          currency={currency}
        />
      ) : null}
      <button
        type="button"
        onClick={onBack}
        className="mt-1 w-full rounded-[var(--radius)] border border-[var(--line)] bg-[var(--panel)] px-5 py-4 text-lg font-semibold text-[var(--ink)]"
      >
        {backLabel ?? <SectionCopy k="backToCart" fallback={CHECKOUT_COPY.backToCart} />}
      </button>
    </div>
  );
}
