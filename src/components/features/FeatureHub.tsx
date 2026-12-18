import Link from "next/link";
import { ArrowRight, ArrowUpRight } from "lucide-react";
import LandingFooter from "@/components/LandingFooter";
import HomeHeader from "@/components/home/HomeHeader";
import {
  HOME_BUTTON,
  HOME_EYEBROW,
  HOME_H2,
  HOME_H3,
  HOME_PLAN_TAG,
  HOME_TEXT_LINK,
  HOME_WRAP,
} from "@/components/home/home-styles";
import { featureIcon } from "@/lib/features/icons";
import { featuresGroupedForHub } from "@/lib/features";

export default function FeatureHub() {
  const groups = featuresGroupedForHub();

  return (
    <div className="relative flex min-h-full flex-1 flex-col bg-[#faf9f5] text-[var(--field)]">
      <HomeHeader />
      <main>
        <section className={`${HOME_WRAP} py-16 md:py-20`}>
          <p className={HOME_EYEBROW}>Product features</p>
          <h1 className={HOME_H2}>Everything in Vendl, by job.</h1>
          <p className="mt-5 max-w-[520px] text-[var(--muted)]">
            Sell, get paid, run the books, grow customers, run production and build your site — each with a look inside the dashboard.
          </p>
          <Link href="/signup" className={`${HOME_BUTTON} mt-8`}>
            Start free <ArrowUpRight aria-hidden className="size-4 shrink-0" />
          </Link>
        </section>

        {groups.map((group) => (
          <section
            key={group.heading}
            className={`${HOME_WRAP} border-t border-[var(--line)] py-12 md:py-16`}
          >
            <h2 className={`${HOME_H3} text-2xl md:text-3xl`}>{group.heading}</h2>
            <div className="mt-6 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {group.features.map((feature) => {
                const Icon = featureIcon(feature.slug);
                return (
                  <Link
                    key={feature.slug}
                    href={`/features/${feature.slug}`}
                    className="rounded-lg border border-[var(--line)] bg-white p-6 transition-colors hover:border-[var(--leaf)]"
                  >
                    <span className="flex size-10 items-center justify-center rounded-md bg-[#f1efe8] text-[var(--leaf)]">
                      <Icon aria-hidden className="size-5" strokeWidth={1.75} />
                    </span>
                    <span className={`${HOME_PLAN_TAG} mt-4`}>{feature.plan}</span>
                    <h3 className={`${HOME_H3} mt-3 text-xl`}>{feature.title}</h3>
                    <p className="mt-2 text-sm text-[var(--muted)]">{feature.menuBlurb}</p>
                    <span className={`${HOME_TEXT_LINK} mt-4`}>
                      Open <ArrowRight aria-hidden className="size-3.5 shrink-0" />
                    </span>
                  </Link>
                );
              })}
            </div>
          </section>
        ))}

        <section className="bg-[#f1efe8] px-6 pb-16 pt-12 text-center md:pb-20 md:pt-16">
          <p className={HOME_EYEBROW}>Compare plans</p>
          <h2 className={`${HOME_H2} mb-8`}>See what is on Free and Pro.</h2>
          <Link href="/#pricing" className={HOME_BUTTON}>
            View pricing <ArrowUpRight aria-hidden className="size-4 shrink-0" />
          </Link>
        </section>
      </main>
      <LandingFooter />
    </div>
  );
}
