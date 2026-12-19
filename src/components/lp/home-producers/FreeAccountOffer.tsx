import { HOME_EYEBROW, HOME_HEADING_FONT } from "@/components/home/home-styles";
import LpStartFreeLink from "@/components/lp/LpStartFreeLink";
import {
  HOME_PRODUCERS_COPY,
  HOME_PRODUCERS_SIGNUP_HREF,
  PRIMARY_CTA_CLASS,
} from "@/lib/home-producers-lp";

export default function FreeAccountOffer() {
  return (
    <section id="lp-final-cta" className="bg-[#f1efe8] px-6 pb-16 pt-12 text-center md:pb-20 md:pt-16">
      <p className={HOME_EYEBROW}>{HOME_PRODUCERS_COPY.freePriceLabel}</p>
      <h2
        className={`${HOME_HEADING_FONT} mb-4 text-[40px] leading-[1.08] text-[var(--field)] md:text-[56px]`}
      >
        Get your next collection ready to sell.
      </h2>
      <p className="mx-auto mb-8 max-w-xl text-base text-[var(--muted)]">
        Your shop, pre-orders, subscriptions and order tools. All included.
      </p>
      <LpStartFreeLink
        placement="final"
        label={HOME_PRODUCERS_COPY.ctaLabel}
        href={HOME_PRODUCERS_SIGNUP_HREF}
        className={PRIMARY_CTA_CLASS}
      />
    </section>
  );
}
