"use client";

import { useMemo, useState, useTransition } from "react";
import { formatMoney } from "@/lib/money";
import {
  type RefundableLine,
  lineRefundCents,
  refundableQty,
  refundableShippingCents,
  suggestedRefundCents,
} from "@/lib/refunds/refund-selection";
import { refundCardOrder } from "./refund-actions";

const buttonClass =
  "rounded-lg border border-[var(--line)] bg-white px-3 py-1.5 font-semibold disabled:opacity-50";

function toCents(value: string): number | null {
  const n = Number.parseFloat(value);
  return Number.isFinite(n) && n > 0 ? Math.round(n * 100) : null;
}

export default function CardRefundPanel({
  orderId,
  provider,
  remainingCents,
  currency,
  lines,
  shippingCents,
  refundedShippingCents,
}: {
  orderId: string;
  provider: "Stripe" | "Square" | "PayPal";
  remainingCents: number;
  currency: string;
  lines: RefundableLine[];
  shippingCents: number;
  refundedShippingCents: number;
}) {
  const [open, setOpen] = useState(false);
  const [qtyById, setQtyById] = useState<Record<string, number>>({});
  const [refundShipping, setRefundShipping] = useState(false);
  const [amount, setAmount] = useState("");
  const [restock, setRestock] = useState(true);
  const [message, setMessage] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const selection = useMemo(
    () => ({ lines, shippingCents, refundedShippingCents, remainingCents }),
    [lines, shippingCents, refundedShippingCents, remainingCents],
  );
  const shipLeft = refundableShippingCents(selection);
  const picks = lines
    .map((l) => ({ orderItemId: l.id, quantity: qtyById[l.id] ?? 0 }))
    .filter((p) => p.quantity > 0);
  const shipAmount = refundShipping ? shipLeft : 0;
  const hasSelection = picks.length > 0 || shipAmount > 0;
  const suggested = suggestedRefundCents(selection, picks, shipAmount);
  // Keep amount tied to the selection so picking a qty fills the dollar field.
  const amountCents = hasSelection ? suggested : toCents(amount);
  const displayAmount =
    hasSelection && suggested > 0
      ? (suggested / 100).toFixed(2)
      : amount;
  const valid = hasSelection && amountCents != null && amountCents > 0 && amountCents <= remainingCents;
  const hasLinePicks = picks.length > 0;

  function setLineQty(id: string, qty: number, max: number) {
    setQtyById((prev) => ({ ...prev, [id]: Math.max(0, Math.min(max, qty)) }));
    setMessage(null);
  }

  function onRefund() {
    if (!valid || amountCents == null) return;
    setMessage(null);
    startTransition(async () => {
      const result = await refundCardOrder({
        orderId,
        amountCents,
        restock: hasLinePicks ? restock : false,
        lines: picks,
        shippingCents: shipAmount,
      });
      setMessage(result.message);
      if (result.ok) {
        setOpen(false);
        setQtyById({});
        setRefundShipping(false);
        setAmount("");
      }
    });
  }

  const refundHint = !hasSelection
    ? "Choose items or shipping first"
    : !valid
      ? "Enter a refund amount"
      : `Refund ${formatMoney(amountCents!, currency)}`;

  if (!open) {
    return (
      <div className="mt-2 flex flex-wrap items-center gap-2 text-sm">
        <button type="button" className={buttonClass} onClick={() => setOpen(true)}>
          Refund
        </button>
        {message ? <span className="text-[var(--muted)]">{message}</span> : null}
      </div>
    );
  }

  return (
    <div className="mt-2 space-y-3 rounded-xl border border-[var(--line)] bg-white p-3 text-sm">
      <p className="font-semibold">Refund</p>
      <p className="text-xs text-[var(--muted)]">
        Set how many of each item to refund (and shipping if needed). The amount updates for you.
        {" "}
        {formatMoney(remainingCents, currency)} left to refund.
      </p>

      <ul className="space-y-2">
        {lines.map((line) => {
          const max = refundableQty(line);
          if (max <= 0) {
            return (
              <li key={line.id} className="text-[var(--muted)]">
                {line.name}
                {line.options ? ` (${line.options})` : ""} — fully refunded
              </li>
            );
          }
          const qty = qtyById[line.id] ?? 0;
          return (
            <li key={line.id} className="flex flex-wrap items-center gap-2">
              <label className="flex min-w-0 flex-1 flex-col gap-0.5">
                <span className="truncate font-medium">
                  {line.name}
                  {line.options ? (
                    <span className="font-normal text-[var(--muted)]"> · {line.options}</span>
                  ) : null}
                </span>
                <span className="text-xs text-[var(--muted)]">
                  {qty > 0
                    ? `${formatMoney(lineRefundCents(line, qty), currency)} selected`
                    : `${formatMoney(lineRefundCents(line, 1), currency)} / unit`}{" "}
                  · {max} left
                </span>
              </label>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  className={buttonClass}
                  disabled={qty <= 0}
                  onClick={() => setLineQty(line.id, qty - 1, max)}
                  aria-label={`Fewer ${line.name}`}
                >
                  −
                </button>
                <input
                  type="number"
                  min={0}
                  max={max}
                  step={1}
                  value={qty}
                  onChange={(e) => setLineQty(line.id, Number.parseInt(e.target.value, 10) || 0, max)}
                  className="w-14 rounded-lg border border-[var(--line)] px-2 py-1 text-center"
                  aria-label={`Quantity to refund for ${line.name}`}
                />
                <button
                  type="button"
                  className={buttonClass}
                  disabled={qty >= max}
                  onClick={() => setLineQty(line.id, qty + 1, max)}
                  aria-label={`More ${line.name}`}
                >
                  +
                </button>
              </div>
            </li>
          );
        })}
      </ul>

      {shipLeft > 0 ? (
        <label className="flex items-center gap-2">
          <input
            type="checkbox"
            checked={refundShipping}
            onChange={(e) => {
              setRefundShipping(e.target.checked);
              setMessage(null);
            }}
          />
          Refund shipping ({formatMoney(shipLeft, currency)})
        </label>
      ) : shippingCents > 0 ? (
        <p className="text-xs text-[var(--muted)]">Shipping already refunded.</p>
      ) : null}

      <div className="flex flex-wrap gap-2">
        {shipLeft > 0 ? (
          <button
            type="button"
            className={buttonClass}
            onClick={() => {
              setQtyById({});
              setRefundShipping(true);
              setMessage(null);
            }}
          >
            Shipping only
          </button>
        ) : null}
        <button
          type="button"
          className={buttonClass}
          onClick={() => {
            const next: Record<string, number> = {};
            for (const line of lines) next[line.id] = refundableQty(line);
            setQtyById(next);
            setRefundShipping(shipLeft > 0);
            setMessage(null);
          }}
        >
          Everything left
        </button>
      </div>

      <label className="flex flex-wrap items-center gap-2">
        <span className="font-semibold">Amount</span>
        <input
          type="number"
          inputMode="decimal"
          min="0.01"
          step="0.01"
          max={(remainingCents / 100).toFixed(2)}
          value={displayAmount}
          readOnly={hasSelection}
          onChange={(e) => {
            if (hasSelection) return;
            setAmount(e.target.value);
          }}
          className="w-28 rounded-lg border border-[var(--line)] px-2 py-1 read-only:bg-[var(--panel)]"
        />
        <span className="text-[var(--muted)]">of {formatMoney(remainingCents, currency)}</span>
      </label>

      {hasLinePicks ? (
        <label className="flex items-center gap-2">
          <input type="checkbox" checked={restock} onChange={(e) => setRestock(e.target.checked)} />
          Return selected items to stock
        </label>
      ) : null}

      <p className="text-xs text-[var(--muted)]">
        {provider === "PayPal"
          ? "Goes back to the customer through PayPal."
          : `Goes back to the customer's card through ${provider}.`}{" "}
        We email them when it succeeds. This can&apos;t be undone.
      </p>
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={onRefund}
          disabled={!valid || pending}
          className="rounded-lg bg-[var(--field)] px-3 py-1.5 font-semibold text-white disabled:opacity-50"
        >
          {pending ? "Refunding…" : refundHint}
        </button>
        <button type="button" className={buttonClass} onClick={() => setOpen(false)} disabled={pending}>
          Cancel
        </button>
        {message ? <span className="text-[var(--muted)]">{message}</span> : null}
      </div>
    </div>
  );
}
