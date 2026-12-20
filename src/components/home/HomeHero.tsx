import Image from "next/image";
import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import HomeHeroCostNote from "@/components/home/HomeHeroCostNote";
import { HOME_BUTTON, HOME_EYEBROW, HOME_HEADING_FONT, HOME_WRAP } from "@/components/home/home-styles";
import { DEFAULT_HOME_COPY, headingLines, type HomeCopy } from "@/lib/marketing-cms/copy";

export default function HomeHero({ copy = DEFAULT_HOME_COPY }: { copy?: HomeCopy }) {
  const titleLines = headingLines(copy.heroTitle);
  return (
    <section className={`${HOME_WRAP} grid items-center gap-8 pb-12 pt-8 md:grid-cols-2 md:gap-12 md:pb-24 md:pt-12`}>
      <div>
        <p className={HOME_EYEBROW}>{copy.heroEyebrow}</p>
        <h1 className={`${HOME_HEADING_FONT} mb-6 text-[48px] leading-[1.02] text-[var(--field)] sm:text-[clamp(48px,5vw,72px)]`}>
          {titleLines.map((line, index) => (
            <span key={`${line}-${index}`}>
              {index > 0 ? <br /> : null}
              {line}
            </span>
          ))}
          <br />
          <span className="text-[var(--leaf)]">{copy.heroAccent}</span>
        </h1>
        <p className="max-w-[400px] text-[17px] leading-relaxed text-[var(--muted)] sm:text-lg">
          {copy.heroSupport}
        </p>
        <p className="mt-3 max-w-[440px] text-[15px] leading-relaxed text-[var(--muted)]">
          {copy.heroNote}
        </p>
        <div className="mb-4 mt-8 flex flex-wrap items-center gap-4 sm:gap-6">
          <Link href="/signup" className={HOME_BUTTON}>
            {copy.heroCta} <ArrowUpRight aria-hidden className="size-4 shrink-0" />
          </Link>
        </div>
        <p className="text-xs text-[var(--muted)]">{copy.heroFootnote}</p>
      </div>
      <div className="relative ml-4 mt-2 pb-16 md:ml-0 md:pb-16 md:pl-8 md:pt-4">
        <Image
          src="/gallery/fletchers-artisan-soaps.jpg"
          alt="Handmade goat’s milk soaps and farm shop display"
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
