import BrandLockup from "@/components/BrandLockup";
import LpStartFreeLink from "@/components/lp/LpStartFreeLink";
import {
  HOME_PRODUCERS_COPY,
  HOME_PRODUCERS_SIGNUP_HREF,
  PRIMARY_CTA_COMPACT_CLASS,
} from "@/lib/home-producers-lp";

export default function CampaignHeader() {
  return (
    <header className="mx-auto flex h-16 w-full max-w-[1280px] items-center justify-between gap-3 px-6 sm:h-20 sm:px-8 lg:h-24 lg:px-12">
      <BrandLockup link={false} size="sm" />
      <LpStartFreeLink
        placement="header"
        label={HOME_PRODUCERS_COPY.headerCtaLabel}
        href={HOME_PRODUCERS_SIGNUP_HREF}
        className={PRIMARY_CTA_COMPACT_CLASS}
      />
    </header>
  );
}
