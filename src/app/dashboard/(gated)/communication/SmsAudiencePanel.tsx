"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import {
  displayCustomerName,
  smsAudienceEligibility,
  type SmsAudienceCustomer,
  type SmsAudienceFilter,
} from "@/lib/sms/audience";

const FILTERS: { id: SmsAudienceFilter; label: string }[] = [
  { id: "all", label: "All" },
  { id: "eligible_marketing", label: "Ready for marketing" },
  { id: "no_consent", label: "Needs opt-in" },
  { id: "missing_phone", label: "Missing / invalid phone" },
  { id: "opted_out", label: "Opted out" },
  { id: "suppressed", label: "Platform blocked" },
];

function hrefFor(filter: SmsAudienceFilter, q: string, page: number) {
  const params = new URLSearchParams();
  params.set("tab", "sms");
  params.set("sms", "audience");
  if (filter !== "all") params.set("afilter", filter);
  if (q.trim()) params.set("aq", q.trim());
  if (page > 1) params.set("apage", String(page));
  return `/dashboard/communication?${params.toString()}`;
}

export default function SmsAudiencePanel({
  customers,
  total,
  page,
  pageCount,
  filter,
  query,
  counts,
}: {
  customers: SmsAudienceCustomer[];
  total: number;
  page: number;
  pageCount: number;
  filter: SmsAudienceFilter;
  query: string;
  counts: {
    all: number;
    eligibleMarketing: number;
    missingPhone: number;
    optedOut: number;
    noConsent: number;
    suppressed: number;
  };
}) {
  const router = useRouter();
  const [draft, setDraft] = useState(query);
  const [pending, startTransition] = useTransition();

  const countFor = (id: SmsAudienceFilter) => {
    switch (id) {
      case "eligible_marketing":
        return counts.eligibleMarketing;
      case "missing_phone":
        return counts.missingPhone;
      case "opted_out":
        return counts.optedOut;
      case "no_consent":
        return counts.noConsent;
      case "suppressed":
        return counts.suppressed;
      default:
        return counts.all;
    }
  };

  return (
    <div className="flex flex-col gap-6">
      <section className="dash-card flex flex-col gap-4 px-5 py-6">
        <div>
          <h2 className="text-lg font-semibold">Audience</h2>
          <p className="mt-1 text-sm text-[var(--muted)]">
            Who you can text. Marketing needs a valid phone and an opt-in. STOP and platform
            blocks stay blocked.
          </p>
        </div>

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
          {FILTERS.map((f) => (
            <Link
              key={f.id}
              href={hrefFor(f.id, query, 1)}
              className={`rounded-lg border px-3 py-3 text-left ${
                filter === f.id
                  ? "border-[var(--field)] bg-[var(--wash)]"
                  : "border-[var(--line)] bg-white hover:bg-[var(--wash)]"
              }`}
            >
              <p className="text-xs text-[var(--muted)]">{f.label}</p>
              <p className="mt-1 text-xl font-semibold">{countFor(f.id)}</p>
            </Link>
          ))}
        </div>

        <form
          className="flex flex-col gap-2 sm:flex-row sm:items-end"
          onSubmit={(e) => {
            e.preventDefault();
            startTransition(() => {
              router.push(hrefFor(filter, draft, 1));
            });
          }}
        >
          <label className="flex min-w-0 flex-1 flex-col gap-1 text-sm">
            <span className="font-medium">Search</span>
            <input
              type="search"
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              placeholder="Name, email, or phone"
              className="rounded-md border border-[var(--line)] bg-white px-3 py-2"
            />
          </label>
          <button
            type="submit"
            disabled={pending}
            className="rounded-md border border-[var(--line)] bg-white px-4 py-2 text-sm font-medium hover:bg-[var(--wash)] disabled:opacity-50"
          >
            {pending ? "Searching…" : "Search"}
          </button>
        </form>
      </section>

      <section className="dash-card overflow-hidden">
        {customers.length === 0 ? (
          <div className="px-5 py-10 text-center text-sm text-[var(--muted)]">
            {total === 0 && !query && filter === "all" ? (
              <>
                No customers yet.{" "}
                <Link href="/dashboard/customers" className="underline">
                  Add a customer
                </Link>{" "}
                with a phone number to get started.
              </>
            ) : (
              "No customers match this search or filter."
            )}
          </div>
        ) : (
          <ul className="divide-y divide-[var(--line)]">
            {customers.map((c) => (
              <AudienceCard key={c.id} customer={c} />
            ))}
          </ul>
        )}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--line)] px-4 py-3 text-sm">
          <p className="text-xs text-[var(--muted)]">
            Showing {customers.length} of {total} for this business
            {pending ? " · updating…" : ""}
          </p>
          <div className="flex items-center gap-2">
            <Link
              href={hrefFor(filter, query, Math.max(1, page - 1))}
              aria-disabled={page <= 1}
              className={`rounded-md border border-[var(--line)] px-3 py-1.5 ${
                page <= 1 ? "pointer-events-none opacity-40" : "hover:bg-[var(--wash)]"
              }`}
            >
              Previous
            </Link>
            <span className="text-xs text-[var(--muted)]">
              Page {page} / {pageCount}
            </span>
            <Link
              href={hrefFor(filter, query, Math.min(pageCount, page + 1))}
              aria-disabled={page >= pageCount}
              className={`rounded-md border border-[var(--line)] px-3 py-1.5 ${
                page >= pageCount
                  ? "pointer-events-none opacity-40"
                  : "hover:bg-[var(--wash)]"
              }`}
            >
              Next
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}

function AudienceCard({ customer }: { customer: SmsAudienceCustomer }) {
  const e = smsAudienceEligibility(customer);
  return (
    <li className="flex flex-col gap-2 px-4 py-4 sm:flex-row sm:items-start sm:justify-between sm:gap-4">
      <div className="min-w-0 flex-1">
        <p className="font-medium">{displayCustomerName(customer)}</p>
        {customer.email ? (
          <p className="text-sm text-[var(--muted)]">{customer.email}</p>
        ) : null}
        <p className="mt-1 text-sm text-[var(--muted)]">
          {e.e164 || customer.phone || "No phone"}
        </p>
        <p className="mt-2 text-sm">
          {e.eligibleMarketing ? (
            <span className="text-emerald-800">Ready for marketing texts</span>
          ) : (
            <span className="text-amber-900">{e.marketingBlockReason}</span>
          )}
        </p>
      </div>
      {e.eligibleMarketing || e.eligibleTransactional ? (
        <Link
          href="/dashboard/communication?tab=sms&sms=compose"
          className="self-start text-sm font-medium underline-offset-2 hover:underline"
        >
          Create SMS
        </Link>
      ) : null}
    </li>
  );
}
