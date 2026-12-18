import PaymentIconRow from "@/components/PaymentIconRow";
import type { BillingCurrency } from "@/lib/saas-pricing";
import {
  CARD_PLAN_BILLING_BLURB,
  CARD_PLAN_BLURB,
  CARD_PLAN_HARDWARE_BLURB,
  cardPaymentBrands,
  cashPlanExtraBlurb,
  freePlanFeeBlurb,
  starterPlanFeatures,
} from "@/lib/plan-copy";
import { proPlanPerks } from "@/lib/pro-plan-perks";

export default function PlanFeatureBlock({
  plan,
  currency,
}: {
  plan: "free" | "starter" | "pro" | "cash" | "card";
  currency: BillingCurrency;
}) {
  const isFree = plan === "free" || plan === "starter" || plan === "cash";

  if (isFree) {
    const extra = cashPlanExtraBlurb(currency);
    const features = starterPlanFeatures(currency);
    return (
      <div className="space-y-2">
        <PaymentIconRow brands={cardPaymentBrands(currency)} />
        <p className="text-sm text-[var(--muted)]">
          Everything you need to sell, with no monthly fee.
        </p>
        <p className="text-sm font-semibold text-[var(--marigold)]">
          {freePlanFeeBlurb(currency)}
        </p>
        {extra ? (
          <p className="text-sm text-[var(--muted)]">{extra}</p>
        ) : null}
        <ul className="list-disc space-y-1.5 pl-4 text-sm text-[var(--muted)]">
          {features.map((feature) => (
            <li key={feature}>{feature}</li>
          ))}
        </ul>
      </div>
    );
  }

  const perks = proPlanPerks(currency);
  return (
    <div className="space-y-2">
      <PaymentIconRow brands={cardPaymentBrands(currency)} />
      <p className="text-sm text-[var(--muted)]">{CARD_PLAN_BLURB}</p>
      <p className="text-sm font-semibold text-[var(--marigold)]">
        No Vendl fee on card, Tap &amp; Go or pay-later payments. Standard
        processing fees still apply.
      </p>
      <p className="text-sm font-semibold text-[var(--marigold)]">
        {CARD_PLAN_HARDWARE_BLURB}
      </p>
      <p className="text-sm text-[var(--muted)]">{CARD_PLAN_BILLING_BLURB}</p>
      <ul className="list-disc space-y-1.5 pl-4 text-sm text-[var(--muted)]">
        {perks.map((perk) => (
          <li key={perk}>{perk}</li>
        ))}
      </ul>
    </div>
  );
}
