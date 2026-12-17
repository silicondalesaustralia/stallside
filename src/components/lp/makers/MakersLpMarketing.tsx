import { ArrowUpRight } from "lucide-react";
import MakersLpSignupLink from "@/components/lp/makers/MakersLpSignupLink";
import MakersLpEmailShot from "@/components/lp/makers/MakersLpEmailShot";
import MakersLpMarketingTools from "@/components/lp/makers/MakersLpMarketingTools";
import MakersLpSocialCreateShot from "@/components/lp/makers/MakersLpSocialCreateShot";
import MakersLpSocialPostShot from "@/components/lp/makers/MakersLpSocialPostShot";
import { HOME_BUTTON, HOME_EYEBROW, HOME_H2, HOME_PLAN_TAG, HOME_WRAP } from "@/components/lp/makers/makers-lp-styles";
import { homeMarketingPoints } from "@/lib/makers-lp-marketing-copy";

export default function MakersLpMarketing({ showSocial }: { showSocial: boolean }) {
  return (
    <section id="marketing" className="scroll-mt-6 border-y border-[#b0bc9f] bg-[#edf0e6] py-16 md:py-[100px]">
      <div className={`${HOME_WRAP} grid items-center gap-14 md:grid-cols-2 md:gap-20`}>
        <div>
          <p className={HOME_EYEBROW}>Marketing &amp; social</p>
          <span className={HOME_PLAN_TAG}>Free &amp; Pro</span>
          <h2 className={`${HOME_H2} mb-6 mt-4`}>
            {showSocial ? "One product." : "Bring them back."}
            <br />
            {showSocial ? "A post, a clip and an email." : "Email that sells."}
          </h2>
          <p className="mb-6 text-base text-[var(--muted)]">
            {showSocial
              ? "Pick a product and Vendl helps you turn it into a social post, a short video or a customer email, without leaving your dashboard."
              : "Email your customers from the same place you run your business, using what they’ve actually bought."}
          </p>
          <ul className="mb-6 space-y-3.5 text-sm text-[var(--field)]">
            {homeMarketingPoints(showSocial).map(({ icon: Icon, text }) => (
              <li key={text} className="flex items-start gap-3">
                <Icon aria-hidden className="mt-0.5 size-[18px] shrink-0 text-[var(--leaf)]" />
                <span>{text}</span>
              </li>
            ))}
          </ul>
          <p className="mb-8 text-sm text-[var(--muted)]">
            Free includes 25 campaign emails a month; Pro includes 1,000. Buy extra packs anytime.
            {showSocial ? " Social uses credits: pay-as-you-go on Free; Pro includes 5 designs and 5 video clips a month." : null}
          </p>
          <MakersLpSignupLink placement="marketing" className={HOME_BUTTON}>
            Start free <ArrowUpRight aria-hidden className="size-4 shrink-0" />
          </MakersLpSignupLink>
        </div>
        <div className="relative min-w-0 sm:pb-10">
          {showSocial ? <MakersLpSocialCreateShot /> : <MakersLpEmailShot />}
          {showSocial ? <MakersLpSocialPostShot /> : null}
        </div>
      </div>
      {showSocial ? (
        <div className={HOME_WRAP}>
          <MakersLpMarketingTools />
        </div>
      ) : null}
    </section>
  );
}
