"use client";

import { useState } from "react";
import V2AnnouncementModal from "@/components/V2AnnouncementModal";

export default function V2AnnouncementBanner() {
  const [open, setOpen] = useState(false);

  return (
    <>
      <div className="relative z-40 w-full border-b border-black/10 bg-[var(--marigold)] text-[var(--field)] print:hidden">
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="mx-auto flex w-full max-w-6xl cursor-pointer items-center justify-center gap-2 px-4 py-2.5 text-center text-xs font-medium transition hover:bg-black/5 sm:gap-3 sm:text-sm"
        >
          <span className="shrink-0 rounded-full bg-[var(--field)] px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-[var(--marigold)] sm:text-[11px]">
            V2 Soon
          </span>
          <span>
            Vendl Version 2 is coming soon — website builder, social kit,
            production costing, Skool community &amp; more.
          </span>
          <span className="shrink-0 font-semibold text-[var(--field)] underline underline-offset-4">
            See what&apos;s coming →
          </span>
        </button>
      </div>
      <V2AnnouncementModal open={open} onClose={() => setOpen(false)} />
    </>
  );
}
