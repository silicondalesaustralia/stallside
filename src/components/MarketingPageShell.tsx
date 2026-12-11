import type { ReactNode } from "react";
import Link from "next/link";
import BrandLockup from "@/components/BrandLockup";
import LandingFooter from "@/components/LandingFooter";
import MarketingNavLinks from "@/components/MarketingNavLinks";
import OwnerAuthLink from "@/components/OwnerAuthLink";
import StartFreeNavLink from "@/components/StartFreeNavLink";

export default function MarketingPageShell({
  children,
}: {
  children: ReactNode;
}) {
  return (
    <div className="relative flex min-h-full flex-1 flex-col bg-[var(--wash)]">
      <header className="border-b border-[var(--line)] bg-[var(--panel)]">
        <div className="mx-auto flex w-full max-w-6xl items-center justify-between gap-2 px-4 py-3 sm:gap-3 sm:px-6 sm:py-4">
          <div className="flex min-w-0 flex-1 items-center gap-6">
            <BrandLockup size="sm" />
            <MarketingNavLinks />
          </div>
          <div className="flex shrink-0 items-center gap-2 sm:gap-3">
            <Link
              href="/demo"
              className="hidden px-2 py-1.5 text-xs font-medium whitespace-nowrap text-[var(--muted)] transition-colors duration-150 hover:text-[var(--field)] sm:inline-flex sm:text-sm"
            >
              Try demo
            </Link>
            <OwnerAuthLink variant="marketing" />
            <StartFreeNavLink variant="marketing" />
          </div>
        </div>
      </header>
      <div className="flex-1">{children}</div>
      <LandingFooter />
    </div>
  );
}
