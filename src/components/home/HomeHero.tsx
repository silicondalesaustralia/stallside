import Image from "next/image";
import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import HomeHeroCostNote from "@/components/home/HomeHeroCostNote";
import { HOME_BUTTON, HOME_EYEBROW, HOME_HEADING_FONT, HOME_WRAP } from "@/components/home/home-styles";

export default function HomeHero() {
  return (
    <section className={`${HOME_WRAP} grid items-center gap-8 pb-12 pt-8 md:grid-cols-2 md:gap-12 md:pb-24 md:pt-12`}>
      <div>
        <p className={HOME_EYEBROW}>For people who make things</p>
        <h1 className={`${HOME_HEADING_FONT} mb-6 text-[48px] leading-[1.02] text-[var(--field)] sm:text-[clamp(48px,5vw,72px)]`}>
          Make it.
          <br />
          Sell it.
          <br />
          <span className="text-[var(--leaf)]">Know what you earn.</span>
        </h1>
        <p className="max-w-[400px] text-[17px] leading-relaxed text-[var(--muted)] sm:text-lg">
          Your online shop, product costs, stock and orders in one place. Built for makers and home producers.
        </p>
        <p className="mt-3 max-w-[440px] text-[15px] leading-relaxed text-[var(--muted)]">
          Paying too much for Shopify, Wix or Square? Vendl gives makers more for less.
        </p>
        <div className="mb-4 mt-8 flex flex-wrap items-center gap-4 sm:gap-6">
          <Link href="/signup" className={HOME_BUTTON}>
            Start free <ArrowUpRight aria-hidden className="size-4 shrink-0" />
          </Link>
        </div>
        <p className="text-xs text-[var(--muted)]">Free selling tools. Website and production tools with Pro.</p>
      </div>
      <div className="relative ml-4 mt-2 pb-16 md:ml-0 md:pb-16 md:pl-8 md:pt-4">
        <p className="mb-3 text-xs text-[var(--muted)]">Made by The Fletchers · Western Australia</p>
        <Image
          src="/gallery/fletchers-artisan-soaps.jpg"
          alt="Fletcherbrook handmade goat’s milk soaps and farm shop display"
          width={819}
          height={1024}
          loading="eager"
          fetchPriority="high"
          sizes="(max-width: 768px) 100vw, 600px"
          className="h-[416px] w-full rounded-[72px_8px_8px_8px] object-cover md:h-[440px] md:rounded-[96px_8px_8px_8px] lg:h-[528px]"
        />
        <HomeHeroCostNote />
        <p className="absolute bottom-2 right-0 text-xs text-[var(--muted)] md:bottom-4">
          Small batches. Real businesses. Yours.
        </p>
      </div>
    </section>
  );
}
