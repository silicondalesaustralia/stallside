import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { HOME_BUTTON, HOME_EYEBROW, HOME_HEADING_FONT } from "@/components/home/home-styles";

export default function HomeFinalCta() {
  return (
    <section className="bg-[#f1efe8] px-6 pb-16 pt-12 text-center md:pb-20 md:pt-16">
      <p className={HOME_EYEBROW}>Your next chapter starts here</p>
      <h2 className={`${HOME_HEADING_FONT} mb-8 text-[40px] leading-[1.08] text-[var(--field)] md:text-[56px]`}>
        Made by you.
        <br />
        Backed by Vendl.
      </h2>
      <Link href="/signup" className={HOME_BUTTON}>
        Start free <ArrowUpRight aria-hidden className="size-4 shrink-0" />
      </Link>
    </section>
  );
}
