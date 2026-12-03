import Link from "next/link";

export type EmailKind = "broadcast" | "abandoned-cart" | "flow";

export function emailKindFrom(kind: string | undefined): EmailKind {
  if (kind === "abandoned-cart") return "abandoned-cart";
  if (kind === "flow") return "flow";
  return "broadcast";
}

const TABS: { id: EmailKind; label: string; soon?: boolean }[] = [
  { id: "broadcast", label: "Broadcast" },
  { id: "abandoned-cart", label: "Abandoned cart" },
  { id: "flow", label: "Flow", soon: true },
];

function hrefFor(kind: EmailKind): string {
  if (kind === "broadcast") return "/dashboard/communication";
  return `/dashboard/communication?kind=${kind}`;
}

export default function EmailKindTabs({ active }: { active: EmailKind }) {
  return (
    <nav className="flex flex-wrap gap-2" aria-label="Email types">
      {TABS.map((tab) => (
        <Link
          key={tab.id}
          href={hrefFor(tab.id)}
          aria-current={tab.id === active ? "page" : undefined}
          className={`rounded-full px-3.5 py-1.5 text-sm font-semibold ${
            tab.id === active
              ? "bg-[var(--field)] text-[var(--ink-on-dark)]"
              : "bg-white text-[var(--ink)] outline outline-[var(--line)] hover:bg-[var(--wash)]"
          }`}
        >
          {tab.label}
          {tab.soon ? <span className="ml-1.5 text-xs font-normal opacity-70">Coming soon</span> : null}
        </Link>
      ))}
    </nav>
  );
}
