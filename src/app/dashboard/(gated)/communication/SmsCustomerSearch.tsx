"use client";

import { useEffect, useState, useTransition } from "react";
import {
  displayCustomerName,
  smsAudienceEligibility,
  sortSmsAudienceForCompose,
  type SmsAudienceCustomer,
} from "@/lib/sms/audience";
import { searchSmsCustomersAction } from "./sms-actions";

export type SmsCustomerSearchProps = {
  /** Initial owner-scoped page (eligible sorted client-side for this page). */
  initialCustomers: SmsAudienceCustomer[];
  selectedId: string;
  onSelect: (id: string, customer: SmsAudienceCustomer | null) => void;
  purpose: "MARKETING" | "TRANSACTIONAL";
  id?: string;
};

export default function SmsCustomerSearch({
  initialCustomers,
  selectedId,
  onSelect,
  purpose,
  id = "sms-customer-search",
}: SmsCustomerSearchProps) {
  const [query, setQuery] = useState("");
  const [customers, setCustomers] = useState(() =>
    sortSmsAudienceForCompose(initialCustomers, purpose),
  );
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setCustomers(sortSmsAudienceForCompose(initialCustomers, purpose));
  }, [initialCustomers, purpose]);

  useEffect(() => {
    const handle = setTimeout(() => {
      startTransition(async () => {
        const result = await searchSmsCustomersAction({
          q: query,
          filter: "all",
          page: 1,
          pageSize: 40,
        });
        if (!result.ok) {
          setError(result.error);
          return;
        }
        setError(null);
        setCustomers(sortSmsAudienceForCompose(result.customers, purpose));
      });
    }, 250);
    return () => clearTimeout(handle);
  }, [query, purpose]);

  return (
    <div className="flex flex-col gap-2">
      <label htmlFor={id} className="text-sm font-medium">
        Customer
      </label>
      <input
        id={id}
        type="search"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder="Search by name, email, or phone"
        className="rounded-md border border-[var(--line)] bg-white px-3 py-2 text-sm"
      />
      {pending ? (
        <p className="text-xs text-[var(--muted)]">Searching…</p>
      ) : null}
      {error ? <p className="text-xs text-red-700">{error}</p> : null}
      <div
        role="listbox"
        aria-label="Customers"
        className="max-h-56 overflow-y-auto rounded-md border border-[var(--line)] bg-white"
      >
        {customers.length === 0 ? (
          <p className="px-3 py-4 text-sm text-[var(--muted)]">No customers match.</p>
        ) : (
          customers.map((c) => {
            const e = smsAudienceEligibility(c);
            const eligible =
              purpose === "MARKETING" ? e.eligibleMarketing : e.eligibleTransactional;
            const selected = selectedId === c.id;
            return (
              <button
                key={c.id}
                type="button"
                role="option"
                aria-selected={selected}
                disabled={!eligible}
                onClick={() => onSelect(c.id, c)}
                className={`flex w-full flex-col gap-0.5 border-b border-[var(--line)] px-3 py-2.5 text-left text-sm last:border-b-0 disabled:cursor-not-allowed disabled:opacity-50 ${
                  selected ? "bg-[var(--wash)]" : "hover:bg-[var(--wash)]"
                }`}
              >
                <span className="font-medium">{displayCustomerName(c)}</span>
                <span className="text-xs text-[var(--muted)]">
                  {[e.e164 || c.phone || "No phone", c.email].filter(Boolean).join(" · ")}
                </span>
                {!eligible && e.marketingBlockReason ? (
                  <span className="text-xs text-amber-800">{e.marketingBlockReason}</span>
                ) : null}
                {eligible && purpose === "MARKETING" ? (
                  <span className="text-xs text-emerald-800">Can receive marketing texts</span>
                ) : null}
              </button>
            );
          })
        )}
      </div>
    </div>
  );
}
