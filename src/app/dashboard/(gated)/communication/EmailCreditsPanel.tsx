"use client";

import { useEffect, useState, useTransition } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  buyEmailCreditPack,
  confirmEmailCreditPurchase,
} from "./actions";
import { EMAIL_CREDIT_PACKS, formatEmailPackPrice } from "@/lib/emailCredits/packs";
import type { BillingCurrency } from "@/lib/saas-pricing";
import type { EmailCreditSummary } from "@/lib/emailCredits/ledger";

type Props = {
  summary: EmailCreditSummary;
  sentToday: number;
  dailyCap: number;
  isPro: boolean;
  currency: BillingCurrency;
};

export default function EmailCreditsPanel({
  summary,
  sentToday,
  dailyCap,
  isPro,
  currency,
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
      const result = await confirmEmailCreditPurchase(sessionId);
      setNote(result.ok ? "Credits added." : "Could not confirm payment yet — refresh shortly.");
      router.replace("/dashboard/communication");
      router.refresh();
    });
  }, [params, router]);

  async function buy(packId: string) {
    setBusy(packId);
    setNote(null);
    try {
      const result = await buyEmailCreditPack(packId, crypto.randomUUID());
      if (result.status === "checkout") {
        window.location.assign(result.url);
        return;
      }
      if (result.status === "error") setNote(result.error);
      else if (result.status === "pending") setNote("Payment processing — credits will appear shortly.");
      else {
        setNote("Credits added.");
        router.refresh();
      }
    } catch {
      setNote("Payment could not be started.");
    }
    setBusy(null);
  }

  return (
    <section className="dash-card flex flex-col gap-3 p-4 text-sm">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-base font-semibold">Email allowance</h2>
        <p className="text-[var(--muted)]">{isPro ? "Pro" : "Free"} plan</p>
      </div>
      <p>
        <span className="font-semibold">{summary.available.toLocaleString("en-AU")}</span> emails left
        this month ({summary.allowanceLeft} of {summary.allowance} included
        {summary.purchased > 0 ? ` + ${summary.purchased} bought` : ""}).{" "}
        <span className="text-[var(--muted)]">
          Today: {sentToday}/{dailyCap}
        </span>
      </p>
      <div className="flex flex-wrap gap-2">
        {EMAIL_CREDIT_PACKS.map((pack) => (
          <button
            key={pack.id}
            type="button"
            disabled={busy === pack.id}
            onClick={() => void buy(pack.id)}
            className="rounded-lg border border-[var(--line)] bg-white px-3 py-2 text-sm font-medium hover:bg-[var(--wash)] disabled:opacity-60"
          >
            +{pack.credits.toLocaleString("en-AU")} · {formatEmailPackPrice(pack, currency)}
          </button>
        ))}
      </div>
      {note ? <p className="text-[var(--muted)]">{note}</p> : null}
    </section>
  );
}
