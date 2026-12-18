"use client";

import { useState, useTransition } from "react";
import { startShopperSubscriptionCheckout } from "../enroll-actions";
import SquareSubscriptionCardStep from "../SquareSubscriptionCardStep";
import type { SquareSubscriptionSession } from "@/lib/square-subscriptions/enrol-start";
import { formatMoney } from "@/lib/money";
import { useSectionText } from "@/components/studio/SectionStyleContext";
import AutoRenewalDisclosure from "@/components/AutoRenewalDisclosure";
import {
  intervalLabel,
  type ShopperInterval,
} from "@/lib/subscription-offer";

type Line = { name: string; quantity: number; lineTotalCents: number };

/** Box (non-membership) subscription enroll form. */
export default function SubscriptionEnrollForm({
  standSlug,
  offerSlug,
  title,
  interval,
  priceCents,
  currency,
  handoverDeliver,
  lines,
}: {
  standSlug: string;
  offerSlug: string;
  title: string;
  interval: ShopperInterval;
  priceCents: number;
  currency: string;
  handoverDeliver: boolean;
  lines: Line[];
}) {
  const [message, setMessage] = useState<string | null>(null);
  const [squareSession, setSquareSession] = useState<SquareSubscriptionSession | null>(null);
  const [pending, startTransition] = useTransition();
  const payLabel = useSectionText("payButton", "Continue to payment");

  if (squareSession) return <SquareSubscriptionCardStep session={squareSession} />;

  function onSubmit(formData: FormData) {
    setMessage(null);
    startTransition(async () => {
      const result = await startShopperSubscriptionCheckout({
        standSlug,
        offerSlug,
        customerName: String(formData.get("customerName") ?? ""),
        customerEmail: String(formData.get("customerEmail") ?? ""),
        customerPhone: String(formData.get("customerPhone") ?? ""),
        smsMarketingOptIn: formData.get("smsMarketingOptIn") === "on",
        deliveryAddressLine1: String(
          formData.get("deliveryAddressLine1") ?? "",
        ),
        deliverySuburb: String(formData.get("deliverySuburb") ?? ""),
        deliveryPostcode: String(formData.get("deliveryPostcode") ?? ""),
        deliveryNotes: String(formData.get("deliveryNotes") ?? ""),
      });
      if ("error" in result) {
        setMessage(result.error ?? "Could not start checkout. Try again.");
        return;
      }
      if ("square" in result) {
        setSquareSession(result.square);
        return;
      }
      window.location.href = result.url;
    });
  }

  return (
    <form action={onSubmit} className="flex flex-col gap-4">
      <div className="rounded-xl border border-[var(--line)] bg-[var(--panel)] p-4 text-sm">
        <p className="font-semibold">{title}</p>
        <p className="mt-1 text-[var(--muted)]">
          {intervalLabel(interval)} · {formatMoney(priceCents, currency)}
        </p>
        {lines.length > 0 ? (
          <ul className="mt-3 flex flex-col gap-1">
            {lines.map((l) => (
              <li key={l.name} className="flex justify-between gap-2">
                <span>
                  {l.name}
                  {l.quantity > 1 ? ` × ${l.quantity}` : ""}
                </span>
                <span>{formatMoney(l.lineTotalCents, currency)}</span>
              </li>
            ))}
          </ul>
        ) : null}
      </div>
      <label className="flex flex-col gap-1 text-sm">
        <span className="font-medium">Name</span>
        <input
          name="customerName"
          required
          className="rounded-lg border border-[var(--line)] bg-white px-3 py-2.5"
        />
      </label>
      <label className="flex flex-col gap-1 text-sm">
        <span className="font-medium">Email</span>
        <input
          name="customerEmail"
          type="email"
          required
          className="rounded-lg border border-[var(--line)] bg-white px-3 py-2.5"
        />
      </label>
      <label className="flex flex-col gap-1 text-sm">
        <span className="font-medium">Phone (optional)</span>
        <input
          name="customerPhone"
          className="rounded-lg border border-[var(--line)] bg-white px-3 py-2.5"
        />
      </label>
      <label className="flex items-start gap-2.5 text-sm text-[var(--muted)]">
        <input
          type="checkbox"
          name="smsMarketingOptIn"
          className="mt-1 size-4 shrink-0 rounded border-[var(--line)]"
        />
        <span>Text me offers and updates (optional). Reply STOP anytime.</span>
      </label>
      {handoverDeliver ? (
        <>
          <label className="flex flex-col gap-1 text-sm">
            <span className="font-medium">Address</span>
            <input
              name="deliveryAddressLine1"
              required
              className="rounded-lg border border-[var(--line)] bg-white px-3 py-2.5"
            />
          </label>
          <div className="grid grid-cols-2 gap-3">
            <label className="flex flex-col gap-1 text-sm">
              <span className="font-medium">Suburb</span>
              <input
                name="deliverySuburb"
                required
                className="rounded-lg border border-[var(--line)] bg-white px-3 py-2.5"
              />
            </label>
            <label className="flex flex-col gap-1 text-sm">
              <span className="font-medium">Postcode</span>
              <input
                name="deliveryPostcode"
                required
                className="rounded-lg border border-[var(--line)] bg-white px-3 py-2.5"
              />
            </label>
          </div>
          <label className="flex flex-col gap-1 text-sm">
            <span className="font-medium">Delivery notes</span>
            <input
              name="deliveryNotes"
              className="rounded-lg border border-[var(--line)] bg-white px-3 py-2.5"
            />
          </label>
        </>
      ) : null}
      {message ? (
        <p className="text-sm text-[var(--warn)]">{message}</p>
      ) : null}
      <AutoRenewalDisclosure
        amountLabel={formatMoney(priceCents, currency)}
        intervalLabel={intervalLabel(interval).toLowerCase()}
      />
      <button
        type="submit"
        disabled={pending}
        className="offer-btn rounded-lg bg-[var(--section-btn-bg,var(--site-btn-bg,var(--leaf)))] px-4 py-3 text-sm font-semibold text-[var(--section-btn-ink,var(--site-btn-ink,#fff))] disabled:opacity-60"
      >
        {pending ? "Starting…" : payLabel}
      </button>
    </form>
  );
}
