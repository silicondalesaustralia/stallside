import Image from "next/image";
import { ArrowUpRight } from "lucide-react";
import CampaignHeader from "@/components/lp/home-producers/CampaignHeader";
import HeroExampleCard from "@/components/lp/home-producers/HeroExampleCard";
import {
  HOME_BUTTON_OUTLINE,
  HOME_EYEBROW,
  HOME_HEADING_FONT,
  HOME_WRAP,
} from "@/components/home/home-styles";
import LpScrollLink from "@/components/lp/LpScrollLink";
import LpStartFreeLink from "@/components/lp/LpStartFreeLink";
import {
  HOME_PRODUCERS_COPY,
  HOME_PRODUCERS_SIGNUP_HREF,
  HOME_PRODUCERS_TESTIMONIALS_ID,
  PRIMARY_CTA_CLASS,
} from "@/lib/home-producers-lp";

export default function HomeProducerHero() {
  return (
    <div>
      <CampaignHeader />
      <section
        className={`${HOME_WRAP} grid items-center gap-8 pb-12 pt-4 md:grid-cols-2 md:gap-12 md:pb-24 md:pt-8`}
      >
        <div>
          <p className={HOME_EYEBROW}>For home bakers, growers &amp; makers</p>
          <h1
            className={`${HOME_HEADING_FONT} mb-5 text-[2.25rem] leading-[1.05] text-[var(--field)] sm:text-[clamp(40px,4.4vw,60px)]`}
          >
            Make <span className="text-[var(--leaf)]">more money</span> from what you bake,
            grow or make
          </h1>
          <p className="max-w-[480px] text-[17px] leading-relaxed text-[var(--muted)] sm:text-lg">
            Take pre-orders, offer extras and turn regular customers into regular orders.
            Your shop, payments and orders in one place.
          </p>
          <div id="lp-hero-cta" className="mt-8 flex flex-col items-start gap-3">
            <div className="flex flex-wrap items-center gap-3 sm:gap-4">
              <LpStartFreeLink
                placement="hero"
                label={HOME_PRODUCERS_COPY.ctaLabel}
                href={HOME_PRODUCERS_SIGNUP_HREF}
                className={PRIMARY_CTA_CLASS}
              />
              <LpScrollLink
                targetId={HOME_PRODUCERS_TESTIMONIALS_ID}
                className={HOME_BUTTON_OUTLINE}
              >
                {HOME_PRODUCERS_COPY.testimonialsLabel}{" "}
                <ArrowUpRight aria-hidden className="size-4 shrink-0" />
              </LpScrollLink>
            </div>
            <p className="text-sm text-[var(--muted)]">{HOME_PRODUCERS_COPY.reassurance}</p>
          </div>
        </div>
        <div className="relative ml-4 mt-2 pb-16 md:ml-0 md:pb-16 md:pl-8 md:pt-4">
          <Image
            src="/lp/home-producers/hero-produce.jpg"
            alt="Freshly harvested vegetables and herbs in a timber crate with homemade jam jars, spice mixes, eggs and a sourdough loaf on a farm-stand table"
            width={1200}
            height={900}
            preload
            sizes="(max-width: 768px) 100vw, 600px"
            className="h-[340px] w-full rounded-[72px_8px_8px_8px] object-cover object-[70%_center] sm:h-[410px] md:h-[440px] md:rounded-[96px_8px_8px_8px] lg:h-[500px]"
          />
          <div className="absolute bottom-2 right-0 hidden sm:block md:bottom-4">
            <HeroExampleCard />
          </div>
        </div>
      </section>
    </div>
  );
}
