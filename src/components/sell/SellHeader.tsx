import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import BrandLockup from "@/components/BrandLockup";
import MarketingNav from "@/components/features/MarketingNav";
import OwnerAuthLink from "@/components/OwnerAuthLink";
import { HOME_BUTTON_SMALL } from "@/components/home/home-styles";

/** Sell chrome — same lockup, nav, and CTAs as the social-kit home header. */
export default function SellHeader() {
  return (
    <header className="sell-site-header mx-auto flex h-20 w-full max-w-[1440px] items-center justify-between gap-6 px-6 sm:px-8 lg:h-24 lg:px-12">
      <BrandLockup size="md" />
      <MarketingNav variant="sell" />
      <div className="flex items-center gap-3 sm:gap-5">
        <span className="hidden md:inline-flex">
          <OwnerAuthLink variant="marketing" />
        </span>
        <Link href="/signup" className={`${HOME_BUTTON_SMALL} !text-white`}>
          Start free <ArrowUpRight aria-hidden className="size-4 shrink-0" />
        </Link>
      </div>
    </header>
  );
}
