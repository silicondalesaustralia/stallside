import { ArrowUpRight, Check } from "lucide-react";
import { HOME_HEADING_FONT } from "@/components/home/home-styles";

const CHECKS = ["Materials & packaging", "Your time & overheads", "Your target margin"] as const;

export default function HomeHeroCostNote() {
  return (
    <div className="absolute bottom-10 -left-4 w-[224px] -rotate-2 border border-[#d9d5c9] bg-[#fffdf7] p-5 shadow-[0_18px_45px_#17361f18] sm:bottom-16 sm:-left-8 sm:w-[256px] sm:p-6">
      <span className="text-xs font-medium text-[var(--muted)]">The business behind the making</span>
      <strong className={`${HOME_HEADING_FONT} my-3 block text-[28px] leading-[1.08] text-[var(--field)] sm:text-[32px]`}>
        A price that adds up.
      </strong>
      {CHECKS.map((label) => (
        <div key={label} className="flex items-center justify-between border-t border-[var(--line)] py-2 text-xs text-[var(--field)]">
          <span>{label}</span>
          <Check aria-hidden className="size-3.5 shrink-0 text-[var(--leaf)]" />
        </div>
      ))}
      <a
        href="#production"
        className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-[var(--field)] transition-colors hover:text-[var(--leaf)]"
      >
        Meet your costing tools <ArrowUpRight aria-hidden className="size-3.5 shrink-0" />
      </a>
    </div>
  );
}
