import Image from "next/image";
import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { HOME_EYEBROW, HOME_H2, HOME_HEADING_FONT, HOME_TEXT_LINK, HOME_WRAP } from "@/components/home/home-styles";

const STORIES = "/testimonials-and-gallery";

export default function HomeMakers() {
  return (
    <section id="makers" className={`${HOME_WRAP} scroll-mt-6 py-16 md:py-24`}>
      <div className="mb-8 items-end justify-between gap-8 md:mb-10 md:flex">
        <div>
          <p className={HOME_EYEBROW}>The people behind the products</p>
          <h2 className={HOME_H2}>
            Built for businesses
            <br />
            like yours.
          </h2>
        </div>
        <Link href={STORIES} className={`${HOME_TEXT_LINK} mt-5 md:mt-0`}>
          Meet our makers <ArrowUpRight aria-hidden className="size-4 shrink-0" />
        </Link>
      </div>
      <div className="grid gap-8 lg:grid-cols-[1.65fr_1fr] lg:gap-6">
        <article className="grid grid-cols-[0.8fr_1fr] bg-[var(--field)] text-[#faf9ef] md:grid-cols-[1fr_1.15fr]">
          <Image
            src="/gallery/fletchers-goats-milk-soap-bars.jpg"
            alt="Handmade soaps from Fletcherbrook Small Farm"
            width={819}
            height={1024}
            sizes="(max-width: 768px) 45vw, 400px"
            className="h-full min-h-[352px] w-full object-cover md:min-h-[384px]"
          />
          <div className="p-6 md:p-8">
            <p className="mb-4 text-xs font-medium text-[#b4c2ad]">Fletcherbrook Small Farm</p>
            <blockquote className={`${HOME_HEADING_FONT} mb-6 text-[22px] leading-[1.25] md:text-[26px]`}>
              “The team has made it feel like a real partnership. It feels like we’re on this journey together.”
            </blockquote>
            <p className="text-xs text-[#b4c2ad]">The Fletchers · Donnybrook, WA</p>
            <Link
              href={`${STORIES}#fletcherbrook`}
              className="mt-5 inline-flex items-center gap-1 text-xs font-medium text-[var(--marigold)] hover:underline"
            >
              Read their story <ArrowUpRight aria-hidden className="size-3.5 shrink-0" />
            </Link>
          </div>
        </article>
        <article>
          <Image
            src="/gallery/jacaranda-hill-farm-shop.jpg"
            alt="Jacaranda Hill Farm’s on-farm shop"
            width={1024}
            height={789}
            sizes="(max-width: 1024px) 100vw, 420px"
            className="h-[232px] w-full object-cover md:h-[256px] lg:h-[224px]"
          />
          <blockquote className="mb-3 mt-5 text-[19px] leading-[1.45] text-[var(--field)]">
            “Thank you for making a great platform we can use to make payments easier.”
          </blockquote>
          <p className="text-xs text-[var(--muted)]">Jacaranda Hill Farm · Fairbridge, WA</p>
        </article>
      </div>
    </section>
  );
}
