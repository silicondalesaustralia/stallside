import Link from "next/link";
import { ArrowRight } from "lucide-react";
import type { GuideSellLink } from "@/lib/sell/related-guides";

export default function GuideSellCallout({ link }: { link: GuideSellLink }) {
  return (
    <aside className="mx-auto mt-10 w-full max-w-6xl px-6">
      <div className="rounded-[var(--radius-md)] bg-[var(--panel)] p-6 ring-1 ring-[var(--line)]">
        <p className="text-xs font-medium text-[var(--muted)]">Related category</p>
        <Link
          href={link.href}
          className="mt-2 inline-flex items-center gap-2 text-lg font-semibold text-[var(--field)] hover:text-[var(--leaf)]"
        >
          {link.label} <ArrowRight aria-hidden className="size-4 shrink-0" />
        </Link>
      </div>
    </aside>
  );
}
