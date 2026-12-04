"use client";

import {
  displayCustomerName,
  smsAudienceEligibility,
  type SmsAudienceCustomer,
} from "@/lib/sms/audience";

export type SmsCustomerSearchProps = {
  customers: SmsAudienceCustomer[];
  query: string;
  onQueryChange: (q: string) => void;
  selectedId: string;
  onSelect: (id: string) => void;
  /** When marketing, ineligible rows are not selectable. */
  purpose: "MARKETING" | "TRANSACTIONAL";
  id?: string;
};

export default function SmsCustomerSearch({
  customers,
  query,
  onQueryChange,
  selectedId,
  onSelect,
  purpose,
  id = "sms-customer-search",
}: SmsCustomerSearchProps) {
  const q = query.trim().toLowerCase();
  const filtered = !q
    ? customers
    : customers.filter((c) => {
        const hay = [c.name, c.email, c.phone].filter(Boolean).join(" ").toLowerCase();
        return hay.includes(q);
      });

  return (
    <div className="flex flex-col gap-2">
      <label htmlFor={id} className="text-sm font-medium">
        Customer
      </label>
      <input
        id={id}
        type="search"
        value={query}
        onChange={(e) => onQueryChange(e.target.value)}
        placeholder="Search by name, email, or phone"
        className="rounded-md border border-[var(--line)] bg-white px-3 py-2 text-sm"
      />
      <div
        role="listbox"
        aria-label="Customers"
        className="max-h-56 overflow-y-auto rounded-md border border-[var(--line)] bg-white"
      >
        {filtered.length === 0 ? (
          <p className="px-3 py-4 text-sm text-[var(--muted)]">No customers match.</p>
        ) : (
          filtered.map((c) => {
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
                onClick={() => onSelect(c.id)}
                className={`flex w-full flex-col gap-0.5 border-b border-[var(--line)] px-3 py-2.5 text-left text-sm last:border-b-0 disabled:cursor-not-allowed disabled:opacity-50 ${
                  selected ? "bg-[var(--wash)]" : "hover:bg-[var(--wash)]"
                }`}
              >
                <span className="font-medium">{displayCustomerName(c)}</span>
                <span className="text-xs text-[var(--muted)]">
                  {[c.phone || "No phone", c.email].filter(Boolean).join(" · ")}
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
