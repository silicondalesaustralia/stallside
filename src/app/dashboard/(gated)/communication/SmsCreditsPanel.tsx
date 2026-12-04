"use client";

import { useEffect, useState, useTransition } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  buySmsCreditPack,
  confirmSmsCreditPurchase,
} from "./sms-credit-actions";
import {
  SMS_CREDIT_PACKS,
  formatSmsPackPrice,
} from "@/lib/sms/packs";
import type { BillingCurrency } from "@/lib/saas-pricing";
import type { SmsCreditSummary, SmsCreditHistoryRow } from "@/lib/sms/ledger";

type Props = {
  liveSummary: SmsCreditSummary;
  practiceSummary: SmsCreditSummary;
  isPro: boolean;
  currency: BillingCurrency;
  purchaseEnabled: boolean;
  history: SmsCreditHistoryRow[];
};

export default function SmsCreditsPanel({
  liveSummary,
  practiceSummary,
  isPro,
  currency,
  purchaseEnabled,
  history,
}: Props) {
  const router = useRouter();
  const params = useSearchParams();
  const [busy, setBusy] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [, startTransition] = useTransition();

  useEffect(() => {
    const sessionId = params.get("session_id");
    if (!sessionId) return;
    startTransition(async () => {
      const result = await confirmSmsCreditPurchase(sessionId);
      setNote(
        result.ok
          ? "Credits added."
          : result.error ?? "Could not confirm payment yet — refresh shortly.",
      );
      router.replace("/dashboard/communication?tab=sms&sms=credits");
      router.refresh();
    });
  }, [params, router]);

  async function buy(packId: string) {
    setBusy(packId);
    setNote(null);
    try {
      const result = await buySmsCreditPack(packId, crypto.randomUUID());
      if (result.status === "checkout") {
        window.location.assign(result.url);
        return;
      }
      if (result.status === "disabled") {
        setNote(result.error);
      } else if (result.status === "error") {
        setNote(result.error);
      } else if (result.status === "pending") {
        setNote("Payment processing — credits will appear shortly.");
      } else if (result.status === "paid") {
        setNote("Credits added.");
        router.refresh();
      }
    } catch {
      setNote("Payment could not be started.");
    }
    setBusy(null);
  }

  return (
    <div className="flex flex-col gap-6">
      <section className="dash-card flex flex-col gap-3 p-4 text-sm">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="text-base font-semibold">SMS credits</h2>
          <p className="text-[var(--muted)]">{isPro ? "Pro" : "Free"} plan</p>
        </div>
        <p>
          <span className="font-semibold">
            {liveSummary.available.toLocaleString("en-AU")}
          </span>{" "}
          commercial SMS credits available ({liveSummary.allowanceLeft} of{" "}
          {liveSummary.allowance} included
          {liveSummary.purchased > 0
            ? ` + ${liveSummary.purchased.toLocaleString("en-AU")} purchased`
            : ""}
          ).
        </p>
        <p className="text-[var(--muted)]">
          Included monthly allowance resets {liveSummary.nextAllowanceResetLabel}{" "}
          (Adelaide). Purchased credits carry forward.
        </p>
        {liveSummary.lowCredit ? (
          <p className="rounded-lg bg-amber-50 px-3 py-2 text-amber-900">
            Low commercial SMS balance. Buying packs stays disabled until commercial
            approval — this panel is ready for Stripe test mode when the purchase
            flag is enabled.
          </p>
        ) : null}

        <div className="mt-2 rounded-lg bg-[var(--wash)] px-4 py-3 text-[var(--muted)]">
          <p>
            <span className="font-medium text-[var(--ink)]">Practice credits</span>{" "}
            (isolated): {practiceSummary.available.toLocaleString("en-AU")} left this
            month — never convertible to paid credits.
          </p>
        </div>

        <div className="mt-2">
          <h3 className="text-sm font-semibold">Buy SMS credits</h3>
          {!purchaseEnabled ? (
            <p className="mt-1 text-[var(--muted)]">
              Purchasing is turned off until commercial pricing is approved
              (`SMS_CREDIT_PURCHASE_ENABLED`). Pack buttons below show placeholder
              prices only.
            </p>
          ) : (
            <p className="mt-1 text-[var(--muted)]">
              Charges the Vendl platform billing account (Stripe test mode locally).
            </p>
          )}
          <div className="mt-3 flex flex-wrap gap-2">
            {SMS_CREDIT_PACKS.map((pack) => (
              <button
                key={pack.id}
                type="button"
                disabled={!purchaseEnabled || busy === pack.id}
                title={
                  purchaseEnabled
                    ? undefined
                    : "SMS credit purchasing disabled until commercial approval"
                }
                onClick={() => void buy(pack.id)}
                className="rounded-lg border border-[var(--line)] bg-white px-3 py-2 text-sm font-medium hover:bg-[var(--wash)] disabled:cursor-not-allowed disabled:opacity-60"
              >
                +{pack.credits.toLocaleString("en-AU")} ·{" "}
                {formatSmsPackPrice(pack, currency)}
                {!purchaseEnabled ? " · unavailable" : ""}
              </button>
            ))}
          </div>
          {note ? <p className="mt-2 text-[var(--muted)]">{note}</p> : null}
        </div>
      </section>

      <section className="dash-card flex flex-col gap-3 px-5 py-6">
        <h3 className="text-base font-semibold">Usage & purchases</h3>
        {history.length === 0 ? (
          <p className="text-sm text-[var(--muted)]">
            No commercial credit activity yet. Practice and controlled-test ledgers
            stay on the History tab.
          </p>
        ) : (
          <ul className="divide-y divide-[var(--line)] text-sm">
            {history.map((row) => (
              <li
                key={row.id}
                className="flex flex-col gap-0.5 py-3 sm:flex-row sm:items-start sm:justify-between sm:gap-4"
              >
                <div>
                  <p className="font-medium capitalize">
                    {row.source.replace(/_/g, " ")}
                    {row.packId ? ` · ${row.packId}` : ""}
                  </p>
                  <p className="text-[var(--muted)]">
                    {row.reason}
                    {row.note ? ` — ${row.note}` : ""}
                  </p>
                </div>
                <p
                  className={`shrink-0 font-semibold ${
                    row.delta >= 0 ? "text-emerald-800" : "text-[var(--ink)]"
                  }`}
                >
                  {row.delta >= 0 ? "+" : ""}
                  {row.delta.toLocaleString("en-AU")}
                  {row.amountCents != null && row.currency
                    ? ` · ${(row.amountCents / 100).toFixed(2)} ${row.currency.toUpperCase()}`
                    : ""}
                  <span className="ml-2 font-normal text-[var(--muted)]">
                    {row.createdAt.toLocaleString
                      ? row.createdAt.toLocaleString("en-AU", {
                          dateStyle: "medium",
                          timeStyle: "short",
                        })
                      : new Date(row.createdAt).toLocaleString("en-AU", {
                          dateStyle: "medium",
                          timeStyle: "short",
                        })}
                  </span>
                </p>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
