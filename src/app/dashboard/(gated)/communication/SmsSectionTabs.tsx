import Link from "next/link";

export type SmsSection =
  | "overview"
  | "compose"
  | "conversations"
  | "campaigns"
  | "automations"
  | "audience"
  | "history"
  | "credits";

export function smsSectionFrom(raw: string | undefined): SmsSection {
  if (
    raw === "compose" ||
    raw === "conversations" ||
    raw === "campaigns" ||
    raw === "automations" ||
    raw === "audience" ||
    raw === "history" ||
    raw === "credits"
  ) {
    return raw;
  }
  return "overview";
}

const SECTIONS: { id: SmsSection; label: string }[] = [
  { id: "overview", label: "Overview" },
  { id: "compose", label: "Create SMS" },
  { id: "conversations", label: "Conversations" },
  { id: "campaigns", label: "Campaigns" },
  { id: "automations", label: "Automations" },
  { id: "audience", label: "Audience" },
  { id: "history", label: "History" },
  { id: "credits", label: "Credits" },
];

export default function SmsSectionTabs({ active }: { active: SmsSection }) {
  return (
    <nav className="flex flex-wrap gap-2" aria-label="SMS sections">
      {SECTIONS.map((s) => {
        const href =
          s.id === "overview"
            ? "/dashboard/communication?tab=sms"
            : `/dashboard/communication?tab=sms&sms=${s.id}`;
        return (
          <Link
            key={s.id}
            href={href}
            aria-current={s.id === active ? "page" : undefined}
            className={`rounded-lg px-3 py-1.5 text-sm font-medium ${
              s.id === active
                ? "bg-[var(--wash)] text-[var(--ink)] outline outline-[var(--line)]"
                : "text-[var(--muted)] hover:bg-[var(--wash)] hover:text-[var(--ink)]"
            }`}
          >
            {s.label}
          </Link>
        );
      })}
    </nav>
  );
}
