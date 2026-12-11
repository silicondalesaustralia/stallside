import { Check, ArrowUpRight } from "lucide-react";
import { HOME_HEADING_FONT } from "@/components/lp/makers/makers-lp-styles";

const CHECKS = ["Materials & packaging", "Your time & overheads", "Your target margin"] as const;

export default function MakersLpHeroCostNote() {
  return (
    <div className="absolute bottom-10 -left-5 w-[215px] -rotate-3 border border-[#d9d5c9] bg-[#fffdf7] p-5 shadow-[0_18px_45px_#17361f18] sm:bottom-[60px] sm:-left-9 sm:w-[255px] sm:p-6">
      <span className="text-xs text-[var(--field)]">The business behind the making</span>
      <strong className={`${HOME_HEADING_FONT} my-3 block text-[28px] leading-[1.08] text-[var(--field)] sm:text-[32px]`}>
        A price that adds up.
      </strong>
      {CHECKS.map((label) => (
        <div key={label} className="flex justify-between border-t border-[var(--line)] py-2 text-xs text-[var(--field)]">
          <span>{label}</span>
          <Check aria-hidden className="size-4 text-[var(--leaf)]" strokeWidth={2} />
        </div>
      ))}
      <a
        href="#production"
        className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--field)] transition-colors hover:text-[var(--leaf)]"
      >
        Meet your costing tools
        <ArrowUpRight aria-hidden className="size-3.5 shrink-0" />
      </a>
    </div>
  );
}
