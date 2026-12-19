import FeaturedStandCard from "@/components/gallery/FeaturedStandCard";
import TestimonialTile from "@/components/gallery/TestimonialTile";
import { HOME_EYEBROW, HOME_H2, HOME_H3, HOME_WRAP } from "@/components/home/home-styles";
import LpStartFreeLink from "@/components/lp/LpStartFreeLink";
import {
  HOME_PRODUCERS_COPY,
  HOME_PRODUCERS_SIGNUP_HREF,
  HOME_PRODUCERS_TESTIMONIALS_ID,
  PRIMARY_CTA_CLASS,
} from "@/lib/home-producers-lp";
import { lpStands, lpTestimonials } from "@/lib/home-producers-stories";

export default function ProducerStories() {
  return (
    <section
      id={HOME_PRODUCERS_TESTIMONIALS_ID}
      aria-labelledby="lp-testimonials-heading"
      className="scroll-mt-4 border-y border-[var(--line)] bg-[#f1efe8] py-14 md:py-20"
    >
      <div className={HOME_WRAP}>
        <div className="max-w-2xl">
          <p className={HOME_EYEBROW}>Testimonials</p>
          <h2 id="lp-testimonials-heading" className={HOME_H2}>
            Real producers. Growing businesses.
          </h2>
          <p className="mt-4 text-base text-[var(--muted)] sm:text-lg">
            Meet the bakers, growers and makers using Vendl to sell what they produce.
          </p>
        </div>

        {lpStands.length > 0 ? (
          <div className="mt-10 space-y-8">
            {lpStands.map((stand, i) => (
              <FeaturedStandCard key={stand.id} stand={stand} reverse={i % 2 === 1} />
            ))}
          </div>
        ) : null}

        <div className="mt-8 grid items-start gap-6 md:grid-cols-2">
          {lpTestimonials.map((item, i) => (
            <TestimonialTile key={item.id} item={item} index={i} excerpt />
          ))}
        </div>

        <div className="mt-12 flex flex-col items-center gap-3 text-center">
          <p className={`${HOME_H3} text-xl sm:text-2xl`}>Ready to grow your home business?</p>
          <LpStartFreeLink
            placement="testimonials"
            label={HOME_PRODUCERS_COPY.ctaLabel}
            href={HOME_PRODUCERS_SIGNUP_HREF}
            className={PRIMARY_CTA_CLASS}
          />
          <p className="text-sm text-[var(--muted)]">{HOME_PRODUCERS_COPY.reassurance}</p>
        </div>
      </div>
    </section>
  );
}
