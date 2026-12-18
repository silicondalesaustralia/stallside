import { freeCardRailsLabel, proCardRailsLabel } from "@/lib/billing-rails-copy";
import type { BillingCurrency } from "@/lib/saas-pricing";

export default function BillingPricingNotes({
  currency,
}: {
  currency: BillingCurrency;
}) {
  const freeRails = freeCardRailsLabel(currency);
  const proRails = proCardRailsLabel(currency);
  return (
    <p className="mt-2 text-[var(--muted)]">
      Free is $0/mo with everything you need to sell. Card, Tap &amp; Go and
      pay-later via {freeRails} carry a 2.5% Vendl fee (plus standard processing
      fees). Pro removes the Vendl fee, adds {proRails}, your own website,
      production costing, the Vendl app and more. This is what you pay Vendl -
      not stand customer payments.
    </p>
  );
}
