"use client";

import { useMemo, useState } from "react";
import AutoRenewalDisclosure from "@/components/AutoRenewalDisclosure";
import PlanFeatureBlock from "@/components/PlanFeatureBlock";
import { formatMoney } from "@/lib/money";
import {
  BILLING_CURRENCIES,
  annualPlanCents,
  cardPlanCents,
  isBillingCurrency,
  type BillingCurrency,
  type BillingInterval,
} from "@/lib/saas-pricing";
import { trackProUpgrade } from "@/lib/pro-upgrade-track";
import { startProPlanCheckout } from "./actions";
import BillingIntervalToggle from "./BillingIntervalToggle";

type PriceRow = { currency: BillingCurrency };

export default function BillingPlanForms({
  billingCurrency,
  proPrices,
  annualCurrencies,
  initialInterval,
  showPro,
  proConfigured,
}: {
  billingCurrency: BillingCurrency;
  proPrices: PriceRow[];
  annualCurrencies: BillingCurrency[];
  initialInterval: BillingInterval;
  showPro: boolean;
  proConfigured: boolean;
  /** @deprecated ignored - Cash is free forever */
  cashPrices?: PriceRow[];
  cardPrices?: PriceRow[];
  showCash?: boolean;
  showCard?: boolean;
  cashConfigured?: boolean;
  cardConfigured?: boolean;
}) {
  const codes = useMemo(
    () =>
      proPrices.length
        ? proPrices.map((p) => p.currency)
        : [...BILLING_CURRENCIES],
    [proPrices],
  );

  const [currency, setCurrency] = useState<BillingCurrency>(() =>
    codes.includes(billingCurrency) ? billingCurrency : codes[0] ?? "AUD",
  );
  const [interval, setBillingInterval] = useState<BillingInterval>(initialInterval);
  const annualAvailable = annualCurrencies.includes(currency);
  const yearly = annualAvailable && interval === "year";

  if (!showPro) return null;

  return (
    <div className="space-y-6">
      <form
        action={startProPlanCheckout}
        onSubmit={() =>
          trackProUpgrade("pro_upgrade_checkout_started", { interval: yearly ? "year" : "month", currency })
        }
        className="space-y-3 rounded-2xl border-2 border-[var(--leaf)] bg-[var(--panel)] p-4"
      >
        <p className="text-sm font-semibold text-[var(--leaf)]">Vendl Pro</p>
        <p className="font-receipt text-2xl font-semibold text-[var(--marigold)]">
          {formatMoney(yearly ? annualPlanCents(currency) : cardPlanCents(currency), currency)}
          <span className="text-sm font-normal text-[var(--muted)]"> {yearly ? "/yr" : "/mo"}</span>
        </p>
        <PlanFeatureBlock plan="pro" currency={currency} />
        {annualAvailable ? (
          <BillingIntervalToggle currency={currency} interval={interval} onChange={setBillingInterval} />
        ) : null}
        <AutoRenewalDisclosure
          amountLabel={formatMoney(
            yearly ? annualPlanCents(currency) : cardPlanCents(currency),
            currency,
          )}
          intervalLabel={yearly ? "year" : "month"}
          cancelHint="Cancel anytime in Billing; Pro continues until the end of the paid period. Provider processing fees still apply."
        />
        <div className="flex flex-wrap items-end gap-3 pt-1">
          <label className="flex flex-col gap-1 text-sm">
            <span className="font-medium text-[var(--ink)]">Currency</span>
            <select
              name="currency"
              value={currency}
              onChange={(event) => {
                const next = event.target.value;
                if (isBillingCurrency(next)) setCurrency(next);
              }}
              className="rounded-lg border border-[var(--line)] bg-white px-3 py-2"
            >
              {codes.map((code) => (
                <option key={code} value={code}>
                  {code} · {formatMoney(cardPlanCents(code), code)}/mo
                </option>
              ))}
            </select>
          </label>
          <button
            type="submit"
            disabled={!proConfigured}
            className="rounded-lg bg-[var(--leaf)] px-4 py-3 text-sm font-semibold text-white hover:bg-[var(--leaf-dark)] disabled:opacity-50"
          >
            Upgrade to Pro
          </button>
        </div>
        {!proConfigured ? (
          <p className="text-sm text-red-700">
            Pro Price IDs are not set (STRIPE_PRICE_ID_PRO_* or STRIPE_PRICE_ID_CARD_*).
          </p>
        ) : null}
      </form>
    </div>
  );
}
