import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { HOME_BUTTON, HOME_EYEBROW, HOME_HEADING_FONT } from "@/components/home/home-styles";
import { DEFAULT_HOME_COPY, headingLines, type HomeCopy } from "@/lib/marketing-cms/copy";

export default function HomeFinalCta({ copy = DEFAULT_HOME_COPY }: { copy?: HomeCopy }) {
  const titleLines = headingLines(copy.finalTitle);
  return (
    <section className="bg-[#f1efe8] px-6 pb-16 pt-12 text-center md:pb-20 md:pt-16">
      <p className={HOME_EYEBROW}>{copy.finalEyebrow}</p>
      <h2 className={`${HOME_HEADING_FONT} mb-8 text-[40px] leading-[1.08] text-[var(--field)] md:text-[56px]`}>
        {titleLines.map((line, index) => (
          <span key={`${line}-${index}`}>
            {index > 0 ? <br /> : null}
            {line}
          </span>
        ))}
      </h2>
      <Link href="/signup" className={HOME_BUTTON}>
        {copy.finalCta} <ArrowUpRight aria-hidden className="size-4 shrink-0" />
      </Link>
    </section>
  );
}
