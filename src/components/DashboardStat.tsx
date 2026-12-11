import ChangeBadge from "@/components/ChangeBadge";
import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import type { ReactNode } from "react";

export default function DashboardStat({
  label,
  value,
  href,
  current,
  previous,
  tip,
}: {
  label: string;
  value: ReactNode;
  href?: string;
  current?: number;
  previous?: number;
  /** Hover/focus caveat shown next to the label (e.g. COGS accuracy). */
  tip?: string;
}) {
  const inner = (
    <>
      {href ? (
        <span className="absolute right-4 top-4 text-sm text-[var(--muted)] transition group-hover:text-[var(--marigold)]">
          <ArrowUpRight aria-hidden className="size-4" />
        </span>
      ) : null}
      <p className="flex items-center justify-center gap-1 text-center text-xs font-semibold text-[var(--muted)]">
        <span>{label}</span>
        {tip ? (
          <span
            className="inline-flex h-4 w-4 cursor-help items-center justify-center rounded-full border border-[var(--line)] text-[11px] font-semibold text-[var(--muted)]"
            title={tip}
          >
            ?
          </span>
        ) : null}
      </p>
      <div className="mt-3 w-full min-w-0 overflow-hidden px-0.5 text-center font-receipt text-[clamp(0.95rem,2.6vw+0.4rem,1.65rem)] font-semibold leading-none tracking-tight tabular-nums">
        {value}
      </div>
      {typeof current === "number" && typeof previous === "number" ? (
        <div className="mt-1 flex justify-center">
          <ChangeBadge current={current} previous={previous} />
        </div>
      ) : null}
    </>
  );

  const className = `group relative flex min-w-0 flex-col items-center justify-center overflow-hidden dash-card px-3 py-5 sm:px-4 ${
    href ? "dash-card-click flex-1" : "w-full"
  }`;

  if (href) {
    return (
      <Link href={href} className={className}>
        {inner}
      </Link>
    );
  }

  return <div className={className}>{inner}</div>;
}
