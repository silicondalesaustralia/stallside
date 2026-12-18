import Link from "next/link";
import { ArrowRight } from "lucide-react";

export default function ProductFork() {
  return (
    <section className="mx-auto w-full max-w-6xl px-5 py-12 sm:px-6">
      <div className="grid gap-6 md:grid-cols-3">
        <Link
          href="/stall"
          className="flex flex-col gap-3 rounded-[var(--radius)] border border-[var(--line)] bg-[var(--panel)] p-6 transition-colors hover:border-[var(--leaf)]"
        >
          <h2 className="font-[family-name:var(--font-display)] text-2xl font-semibold tracking-tight">
            Unattended stall
          </h2>
          <p className="text-[var(--muted)]">
            Leave your goods out. People scan, pay, take — catalogue or Customer
            Choice amounts.
          </p>
          <p className="text-sm text-[var(--muted)]">
            Cash, card, and local payment methods. Instant sale alerts.
          </p>
          <span className="mt-auto inline-flex items-center gap-1.5 text-sm font-semibold text-[var(--leaf-dark)]">
            See how stalls work <ArrowRight aria-hidden className="size-4" />
          </span>
        </Link>
        <Link
          href="/pre-orders"
          className="flex flex-col gap-3 rounded-[var(--radius)] border border-[var(--line)] bg-[var(--panel)] p-6 transition-colors hover:border-[var(--leaf)]"
        >
          <h2 className="font-[family-name:var(--font-display)] text-2xl font-semibold tracking-tight">
            Pre-orders
          </h2>
          <p className="text-[var(--muted)]">
            Take orders ahead of a bake day, collection day or delivery.
          </p>
          <p className="text-sm text-[var(--muted)]">
            Deposits, order windows, one make list.
          </p>
          <span className="mt-auto inline-flex items-center gap-1.5 text-sm font-semibold text-[var(--leaf-dark)]">
            See how pre-orders work <ArrowRight aria-hidden className="size-4" />
          </span>
        </Link>
        <div className="flex flex-col gap-3 rounded-[var(--radius)] border border-[var(--line)] bg-[var(--panel)] p-6">
          <h2 className="font-[family-name:var(--font-display)] text-2xl font-semibold tracking-tight">
            Subscriptions
          </h2>
          <p className="text-[var(--muted)]">
            Recurring boxes on a weekly, fortnightly, or monthly cadence.
          </p>
          <p className="text-sm text-[var(--muted)]">
            Predictable revenue. Shoppers manage their own subscription.
          </p>
          <Link
            href="/#pricing"
            className="mt-auto inline-flex items-center gap-1.5 text-sm font-semibold text-[var(--leaf-dark)]"
          >
            Included on Free and Pro <ArrowRight aria-hidden className="size-4" />
          </Link>
        </div>
      </div>
    </section>
  );
}
