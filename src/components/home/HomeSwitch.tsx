import Image from "next/image";
import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { HOME_BUTTON, HOME_EYEBROW, HOME_H2, HOME_HEADING_FONT, HOME_WRAP } from "@/components/home/home-styles";
import { HOME_IMPORT_SOURCES } from "@/lib/home-page-copy";

export default function HomeSwitch() {
  return (
    <section id="switch" className={`${HOME_WRAP} border-t border-[var(--line)] py-16 text-center md:py-20`}>
      <p className={HOME_EYEBROW}>Already selling somewhere else?</p>
      <h2 className={HOME_H2}>
        Bring your products.
        <br />
        Build your next chapter.
      </h2>
      <p className="mx-auto my-6 text-sm text-[var(--muted)] md:text-base">
        Import products and customers from your existing platform with Vendl Pro.
        <br className="hidden sm:inline" /> Map your columns and review your catalogue as you move over.
      </p>
      <ul
        aria-label="Supported import sources"
        className={`${HOME_HEADING_FONT} my-8 flex flex-wrap justify-center gap-x-6 gap-y-4 text-xl font-semibold text-[var(--field)] md:gap-8 md:text-[22px]`}
      >
        {HOME_IMPORT_SOURCES.map(({ name, icon }) => (
          <li key={name} className="flex items-center gap-2.5">
            <Image src={icon} alt="" aria-hidden width={24} height={24} className="size-6" />
            {name}
          </li>
        ))}
      </ul>
      <Link href="/signup" className={HOME_BUTTON}>
        Start free <ArrowUpRight aria-hidden className="size-4 shrink-0" />
      </Link>
      <p className="mx-auto mt-4 max-w-[470px] text-xs text-[var(--muted)]">
        Imports bring across your data, not your website design. Check each import before you go live.
      </p>
    </section>
  );
}
