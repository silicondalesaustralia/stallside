"use client";

import { useState, useTransition } from "react";
import { formatMoney } from "@/lib/money";
import type { RefundableLine } from "@/lib/refunds/refund-selection";
import CardRefundPanel from "./CardRefundPanel";
import { checkPayPalRefund } from "./refund-actions";

export default function PayPalRefundPanel({
  orderId,
  refundUrl,
  remainingCents,
  refundedCents,
  totalCents,
  currency,
  lines,
  shippingCents,
  refundedShippingCents,
}: {
  orderId: string;
  refundUrl: string;
  remainingCents: number;
  refundedCents: number;
  totalCents: number;
  currency: string;
  lines: RefundableLine[];
  shippingCents: number;
  refundedShippingCents: number;
}) {
  const [message, setMessage] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const partial = refundedCents > 0 && refundedCents < totalCents;

  function onCheck() {
    setMessage(null);
    startTransition(async () => {
      const result = await checkPayPalRefund(orderId);
      setMessage(result.message);
    });
  }

  return (
    <div>
      {partial ? (
        <span className="mt-2 inline-block rounded-full bg-[var(--marigold)]/20 px-2.5 py-0.5 text-xs font-semibold text-[var(--field)]">
          Partially refunded {formatMoney(refundedCents, currency)}
        </span>
      ) : null}
      {remainingCents > 0 ? (
        <CardRefundPanel
          orderId={orderId}
          provider="PayPal"
          remainingCents={remainingCents}
          currency={currency}
          lines={lines}
          shippingCents={shippingCents}
          refundedShippingCents={refundedShippingCents}
        />
      ) : null}
      <div className="mt-2 flex flex-wrap items-center gap-2 text-sm">
        <a
          href={refundUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="rounded-lg border border-[var(--line)] bg-white px-3 py-1.5 font-semibold"
        >
          Open in PayPal
        </a>
        <button
          type="button"
          onClick={onCheck}
          disabled={pending}
          className="rounded-lg border border-[var(--line)] bg-white px-3 py-1.5 font-semibold disabled:opacity-50"
        >
          {pending ? "Checking…" : "Check refund status"}
        </button>
        {message ? <span className="text-[var(--muted)]">{message}</span> : null}
      </div>
    </div>
  );
}
