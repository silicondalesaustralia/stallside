import Link from "next/link";
import { isSmsFeatureVisible } from "@/lib/sms/flags";

export type CommunicationTab = "email" | "sms";

export function communicationTabFrom(tab: string | undefined): CommunicationTab {
  // SMS tab only selectable when feature visibility is on; otherwise force email.
  if (tab === "sms" && isSmsFeatureVisible()) return "sms";
  return "email";
}

export default function CommunicationTabs({ active }: { active: CommunicationTab }) {
  const smsVisible = isSmsFeatureVisible();
  const tabs: { id: CommunicationTab; label: string; badge?: string }[] = [
    { id: "email", label: "Email" },
  ];
  if (smsVisible) {
    tabs.push({ id: "sms", label: "SMS", badge: "Dry-run" });
  }

  return (
    <nav className="flex flex-wrap gap-2" aria-label="Message channels">
      {tabs.map((tab) => (
        <Link
          key={tab.id}
          href={tab.id === "email" ? "/dashboard/communication" : `/dashboard/communication?tab=${tab.id}`}
          aria-current={tab.id === active ? "page" : undefined}
          className={`rounded-full px-3.5 py-1.5 text-sm font-semibold ${
            tab.id === active
              ? "bg-[var(--field)] text-[var(--ink-on-dark)]"
              : "bg-white text-[var(--ink)] outline outline-[var(--line)] hover:bg-[var(--wash)]"
          }`}
        >
          {tab.label}
          {tab.badge ? <span className="ml-1.5 text-xs font-normal opacity-70">{tab.badge}</span> : null}
        </Link>
      ))}
    </nav>
  );
}
