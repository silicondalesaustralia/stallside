"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import {
  countSmsAudience,
  displayCustomerName,
  filterSmsAudience,
  searchSmsAudience,
  smsAudienceEligibility,
  type SmsAudienceCustomer,
  type SmsAudienceFilter,
} from "@/lib/sms/audience";

const FILTERS: { id: SmsAudienceFilter; label: string; countKey: keyof ReturnType<typeof countSmsAudience> }[] = [
  { id: "all", label: "All", countKey: "all" },
  { id: "eligible_marketing", label: "Ready for marketing", countKey: "eligibleMarketing" },
  { id: "no_consent", label: "Needs opt-in", countKey: "noConsent" },
  { id: "missing_phone", label: "Missing phone", countKey: "missingPhone" },
  { id: "opted_out", label: "Opted out", countKey: "optedOut" },
];

export default function SmsAudiencePanel({
  customers,
}: {
  customers: SmsAudienceCustomer[];
}) {
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<SmsAudienceFilter>("all");
  const counts = useMemo(() => countSmsAudience(customers), [customers]);
  const rows = useMemo(() => {
    const searched = searchSmsAudience(customers, query);
    return filterSmsAudience(searched, filter);
  }, [customers, query, filter]);

  return (
    <div className="flex flex-col gap-6">
      <section className="dash-card flex flex-col gap-4 px-5 py-6">
        <div>
          <h2 className="text-lg font-semibold">Audience</h2>
          <p className="mt-1 text-sm text-[var(--muted)]">
            Who you can text. Marketing needs a phone number and an opt-in. Customers who replied
            STOP stay blocked.
          </p>
        </div>

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          {FILTERS.map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setFilter(f.id)}
              className={`rounded-lg border px-3 py-3 text-left ${
                filter === f.id
                  ? "border-[var(--field)] bg-[var(--wash)]"
                  : "border-[var(--line)] bg-white hover:bg-[var(--wash)]"
              }`}
            >
              <p className="text-xs text-[var(--muted)]">{f.label}</p>
              <p className="mt-1 text-xl font-semibold">{counts[f.countKey]}</p>
            </button>
          ))}
        </div>

        <label className="flex flex-col gap-1 text-sm">
          <span className="font-medium">Search</span>
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Name, email, or phone"
            className="rounded-md border border-[var(--line)] bg-white px-3 py-2"
          />
        </label>
      </section>

      <section className="dash-card overflow-hidden">
        {rows.length === 0 ? (
          <div className="px-5 py-10 text-center text-sm text-[var(--muted)]">
            {customers.length === 0 ? (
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
          <div className="overflow-x-auto">
            <table className="min-w-full text-left text-sm">
              <thead className="border-b border-[var(--line)] bg-[var(--wash)] text-xs uppercase tracking-wide text-[var(--muted)]">
                <tr>
                  <th className="px-4 py-3 font-semibold">Customer</th>
                  <th className="px-4 py-3 font-semibold">Phone</th>
                  <th className="px-4 py-3 font-semibold">Marketing SMS</th>
                  <th className="px-4 py-3 font-semibold" />
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--line)]">
                {rows.map((c) => (
                  <AudienceRow key={c.id} customer={c} />
                ))}
              </tbody>
            </table>
          </div>
        )}
        <p className="border-t border-[var(--line)] px-4 py-3 text-xs text-[var(--muted)]">
          Showing {rows.length} of {customers.length} customer
          {customers.length === 1 ? "" : "s"} for this business.
        </p>
      </section>
    </div>
  );
}

function AudienceRow({ customer }: { customer: SmsAudienceCustomer }) {
  const e = smsAudienceEligibility(customer);
  return (
    <tr>
      <td className="px-4 py-3 align-top">
        <p className="font-medium">{displayCustomerName(customer)}</p>
        {customer.email ? (
          <p className="text-xs text-[var(--muted)]">{customer.email}</p>
        ) : null}
      </td>
      <td className="px-4 py-3 align-top text-[var(--muted)]">
        {customer.phone || "—"}
      </td>
      <td className="px-4 py-3 align-top">
        {e.eligibleMarketing ? (
          <span className="text-emerald-800">Ready</span>
        ) : (
          <span className="text-amber-900">{e.marketingBlockReason}</span>
        )}
      </td>
      <td className="px-4 py-3 align-top text-right">
        {e.eligibleMarketing || e.eligibleTransactional ? (
          <Link
            href={`/dashboard/communication?tab=sms&sms=compose`}
            className="text-sm font-medium underline-offset-2 hover:underline"
          >
            Create SMS
          </Link>
        ) : null}
      </td>
    </tr>
  );
}
