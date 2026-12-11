import Image from "next/image";
import { ArrowUpRight } from "lucide-react";
import MakersLpSignupLink from "@/components/lp/makers/MakersLpSignupLink";
import { HOME_BUTTON, HOME_EYEBROW, HOME_H2, HOME_HEADING_FONT, HOME_WRAP } from "@/components/lp/makers/makers-lp-styles";
import { HOME_IMPORT_SOURCES } from "@/lib/makers-lp-page-copy";

export default function MakersLpSwitch() {
  return (
    <section id="switch" className={`${HOME_WRAP} border-t border-[var(--line)] py-14 text-center md:pb-[85px] md:pt-[75px]`}>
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
        className={`${HOME_HEADING_FONT} my-9 flex flex-wrap justify-center gap-x-6 gap-y-3.5 text-xl font-bold text-[var(--field)] md:gap-9 md:text-[22px]`}
      >
        {HOME_IMPORT_SOURCES.map(({ name, icon }) => (
          <li key={name} className="flex items-center gap-2.5">
            <Image src={icon} alt="" aria-hidden width={26} height={26} className="size-6 md:size-[26px]" />
            {name}
          </li>
        ))}
      </ul>
      <MakersLpSignupLink placement="switch" className={HOME_BUTTON}>
        Start free <ArrowUpRight aria-hidden className="size-4 shrink-0" />
      </MakersLpSignupLink>
      <p className="mx-auto mt-4 max-w-[520px] text-sm text-[var(--muted)]">
        Imports bring across your data, not your website design. Check each import before you go live.
      </p>
    </section>
  );
}
