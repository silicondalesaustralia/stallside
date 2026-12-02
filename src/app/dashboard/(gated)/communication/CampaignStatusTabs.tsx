import Link from "next/link";

export type MessageFilter = "all" | "drafts" | "sending" | "sent" | "failed";

const TABS: { id: MessageFilter; label: string }[] = [
  { id: "all", label: "All" },
  { id: "drafts", label: "Drafts" },
  { id: "sending", label: "Sending" },
  { id: "sent", label: "Sent" },
  { id: "failed", label: "Failed" },
];

export function messageFilterFrom(raw: string | undefined): MessageFilter {
  if (raw === "drafts" || raw === "sending" || raw === "sent" || raw === "failed") return raw;
  return "all";
}

export default function CampaignStatusTabs({
  active,
  tab,
}: {
  active: MessageFilter;
  tab: string;
}) {
  return (
    <div className="flex flex-wrap gap-2 text-sm">
      {TABS.map((t) => {
        const href =
          t.id === "all"
            ? `/dashboard/communication?tab=${tab}`
            : `/dashboard/communication?tab=${tab}&messages=${t.id}`;
        const on = active === t.id;
        return (
          <Link
            key={t.id}
            href={href}
            className={
              on
                ? "rounded-full bg-[var(--ink)] px-3 py-1.5 font-medium text-white"
                : "rounded-full border border-[var(--line)] px-3 py-1.5 text-[var(--muted)] hover:bg-[var(--wash)]"
            }
          >
            {t.label}
          </Link>
        );
      })}
    </div>
  );
}
