import type { ReactNode } from "react";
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
    <div className="relative flex min-h-full flex-1 flex-col bg-[#faf9f5] text-[var(--field)]">
      <header className="border-b border-[var(--line)] bg-[#faf9f5]">
        <div className="mx-auto flex w-full max-w-6xl items-center justify-between gap-4 px-6 py-4">
          <div className="flex min-w-0 flex-1 items-center gap-6">
            <BrandLockup size="sm" />
            <MarketingNavLinks />
          </div>
          <div className="flex shrink-0 items-center gap-3">
            <StartFreeNavLink variant="marketing" />
            <OwnerAuthLink variant="marketing" />
          </div>
        </div>
      </header>
      <div className="flex-1">{children}</div>
      <LandingFooter />
    </div>
  );
}
