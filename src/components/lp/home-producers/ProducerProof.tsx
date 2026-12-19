import { ArrowDown } from "lucide-react";
import { HOME_EYEBROW, HOME_HEADING_FONT, HOME_TEXT_LINK, HOME_WRAP } from "@/components/home/home-styles";
import LpScrollLink from "@/components/lp/LpScrollLink";
import { HOME_PRODUCERS_TESTIMONIALS_ID } from "@/lib/home-producers-lp";
import { fletchersShortExcerpt as fletchers } from "@/lib/home-producers-stories";

export default function ProducerProof() {
  if (!fletchers) return null;

  return (
    <section className="border-y border-[var(--line)] bg-[#f1efe8] py-14 md:py-16">
      <div className={`${HOME_WRAP} max-w-3xl`}>
        <figure>
          <p className={HOME_EYEBROW}>Made for real home producers</p>
          <blockquote>
            <p className={`${HOME_HEADING_FONT} text-[1.75rem] leading-snug text-[var(--field)] sm:text-[2rem]`}>
              &ldquo;{fletchers.quote[0]}&rdquo;
            </p>
          </blockquote>
          <figcaption className="mt-5 text-sm text-[var(--muted)]">
            <span className="block font-semibold text-[var(--field)]">{fletchers.name}</span>
            <span className="block">{fletchers.location}</span>
            <span className="mt-2 block">
              Farm and home producer selling goat&apos;s milk soaps and farm products through
              Vendl.
            </span>
          </figcaption>
          <LpScrollLink
            targetId={HOME_PRODUCERS_TESTIMONIALS_ID}
            className={`${HOME_TEXT_LINK} mt-5`}
          >
            Read their story
            <ArrowDown aria-hidden className="size-4" />
          </LpScrollLink>
        </figure>
      </div>
    </section>
  );
}
