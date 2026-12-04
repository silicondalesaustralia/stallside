import Link from "next/link";
import type { SmsCampaignListItem } from "@/lib/sms/campaigns";
import type { SmsCampaignStatus } from "@/generated/prisma/client";

function statusLabel(status: SmsCampaignStatus): string {
  switch (status) {
    case "DRAFT":
      return "Draft";
    case "SCHEDULED":
      return "Scheduled";
    case "PREPARING":
      return "Preparing";
    case "PROCESSING":
      return "Processing";
    case "COMPLETED":
      return "Completed";
    case "CANCELLED":
      return "Cancelled";
    default:
      return status;
  }
}

function statusClass(status: SmsCampaignStatus): string {
  switch (status) {
    case "DRAFT":
      return "bg-[var(--wash)] text-[var(--muted)]";
    case "SCHEDULED":
      return "bg-sky-50 text-sky-900";
    case "PREPARING":
    case "PROCESSING":
      return "bg-amber-50 text-amber-900";
    case "COMPLETED":
      return "bg-emerald-50 text-emerald-900";
    case "CANCELLED":
      return "bg-rose-50 text-rose-900";
    default:
      return "bg-[var(--wash)] text-[var(--muted)]";
  }
}

export default function SmsCampaignsPanel({
  campaigns,
  filter,
}: {
  campaigns: SmsCampaignListItem[];
  filter: SmsCampaignStatus | "all";
}) {
  const filters: { id: SmsCampaignStatus | "all"; label: string }[] = [
    { id: "all", label: "All" },
    { id: "DRAFT", label: "Drafts" },
    { id: "SCHEDULED", label: "Scheduled" },
    { id: "PROCESSING", label: "Processing" },
    { id: "COMPLETED", label: "Completed" },
    { id: "CANCELLED", label: "Cancelled" },
  ];

  return (
    <div className="flex flex-col gap-5">
      <section className="dash-card flex flex-col gap-4 px-5 py-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold">SMS campaigns</h2>
            <p className="mt-1 text-sm text-[var(--muted)]">
              Practice marketing campaigns only — no live texts. Reuses your saved lists and
              product audiences.
            </p>
          </div>
          <Link
            href="/dashboard/communication?tab=sms&sms=campaigns&compose=1"
            className="inline-flex items-center justify-center rounded-lg bg-[var(--ink)] px-3 py-2 text-sm font-medium text-white"
          >
            Create campaign
          </Link>
        </div>

        <nav className="flex flex-wrap gap-2" aria-label="Campaign status">
          {filters.map((f) => {
            const href =
              f.id === "all"
                ? "/dashboard/communication?tab=sms&sms=campaigns"
                : `/dashboard/communication?tab=sms&sms=campaigns&cstatus=${f.id}`;
            return (
              <Link
                key={f.id}
                href={href}
                aria-current={filter === f.id ? "page" : undefined}
                className={`rounded-lg px-3 py-1.5 text-sm font-medium ${
                  filter === f.id
                    ? "bg-[var(--wash)] text-[var(--ink)] outline outline-[var(--line)]"
                    : "text-[var(--muted)] hover:bg-[var(--wash)]"
                }`}
              >
                {f.label}
              </Link>
            );
          })}
        </nav>

        {campaigns.length === 0 ? (
          <p className="text-sm text-[var(--muted)]">
            No campaigns yet. Create a practice campaign to reach eligible marketing customers.
          </p>
        ) : (
          <ul className="divide-y divide-[var(--line)]">
            {campaigns.map((c) => (
              <li key={c.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                <div className="min-w-0">
                  <Link
                    href={`/dashboard/communication/sms-campaigns/${c.id}`}
                    className="font-medium text-[var(--ink)] hover:underline"
                  >
                    {c.name}
                  </Link>
                  <p className="mt-0.5 text-xs text-[var(--muted)]">
                    {c.recipientCount} recipients · {c.estimatedCredits} est. practice credits
                    {c.practiceMode ? " · Practice" : ""}
                    {c.scheduledAt
                      ? ` · Scheduled ${c.scheduledAt.toLocaleString("en-AU", {
                          timeZone: "Australia/Adelaide",
                        })}`
                      : ""}
                  </p>
                </div>
                <span
                  className={`rounded-md px-2 py-0.5 text-xs font-semibold ${statusClass(c.status)}`}
                >
                  {statusLabel(c.status)}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
