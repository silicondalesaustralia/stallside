import { Check } from "lucide-react";
import { HOME_H2, HOME_H3, HOME_PLAN_TAG, HOME_WRAP } from "@/components/home/home-styles";

const FEATURES = [
  {
    title: "Subscriptions",
    body: "Weekly, fortnightly or monthly boxes that customers manage themselves.",
  },
  {
    title: "Memberships",
    body: "Offer member places for regular shares or limited spots.",
  },
  {
    title: "Bundle pricing",
    body: "Volume and bundle deals, like 2 jars for $9.",
  },
  {
    title: "Add-ons & discounts",
    body: "Cart upsells, pre-order add-ons and first-order discounts.",
  },
  {
    title: "Flexible payments",
    body: "Connect Stripe or Square for card payments. Cash and PayID are also available for eligible local purchases.",
  },
  {
    title: "Inventory control",
    body: "Real stock counts, quantity caps and automatic sold-out.",
  },
  {
    title: "Customer notifications",
    body: "Ready-for-collection messages, restock alerts, and 25 free campaign emails a month.",
  },
  {
    title: "Sale & stock alerts",
    body: "Instant sale and low-stock alerts by email and push.",
  },
  {
    title: "QR stall & gate checkout",
    body: "Put one QR code on your honesty box, farm gate or market table. Customers scan and pay on their phone - stock updates automatically.",
  },
  {
    title: "Free Skool maker community",
    body: "Join Vendl's Skool community of local producers for store setup guides, pricing tips, templates and peer support.",
  },
] as const;

export default function FeaturesIncluded() {
  return (
    <section className={`${HOME_WRAP} py-14 md:py-20`}>
      <div className="mx-auto max-w-2xl text-center">
        <span className={HOME_PLAN_TAG}>Free</span>
        <h2 className={`${HOME_H2} mt-4`}>Everything included on the Free plan.</h2>
        <p className="mt-4 text-base text-[var(--muted)] sm:text-lg">
          Start with pre-orders, then add the tools you need as you grow.
        </p>
      </div>

      <ul className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
        {FEATURES.map((f) => (
          <li key={f.title} className="border border-[var(--line)] bg-white p-5">
            <h3 className={`${HOME_H3} flex items-center gap-2 text-lg`}>
              <Check aria-hidden className="size-4 shrink-0 text-[var(--leaf)]" strokeWidth={2.25} />
              {f.title}
            </h3>
            <p className="mt-1.5 text-sm leading-relaxed text-[var(--muted)]">{f.body}</p>
          </li>
        ))}
      </ul>
      <p className="mt-6 text-center text-xs text-[var(--muted)]">
        Payment methods vary by region and checkout type.
      </p>
    </section>
  );
}
