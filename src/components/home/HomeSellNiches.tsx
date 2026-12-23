import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { getMarket, type SellMarket } from "@/lib/sell";
import { HOME_SELL_NICHES } from "@/lib/sell/sell-guide-map";
import { HOME_EYEBROW, HOME_H2, HOME_TEXT_LINK, HOME_WRAP } from "@/components/home/home-styles";

export default function HomeSellNiches() {
  const niches = HOME_SELL_NICHES.map((slug) => getMarket(slug)).filter(
    (market): market is SellMarket => Boolean(market),
  );

  return (
    <section className={`${HOME_WRAP} py-16 md:py-20`}>
      <div className="mb-8 items-end justify-between gap-8 md:flex">
        <div>
          <p className={HOME_EYEBROW}>Maker categories</p>
          <h2 className={HOME_H2}>What you can sell.</h2>
        </div>
        <Link href="/sell" className={`${HOME_TEXT_LINK} mt-5 md:mt-0`}>
          Browse all maker businesses <ArrowUpRight aria-hidden className="size-4 shrink-0" />
        </Link>
      </div>
      <ul className="flex flex-wrap gap-3">
        {niches.map((market) => (
          <li key={market.slug}>
            <Link
              href={`/sell/${market.slug}`}
              className="inline-flex rounded-md border border-[var(--line)] bg-white px-4 py-2 text-sm font-medium text-[var(--field)] transition-colors hover:border-[var(--leaf)] hover:text-[var(--leaf)]"
            >
              {market.label}
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
