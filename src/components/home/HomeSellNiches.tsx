import Link from "next/link";
import { HOME_EYEBROW, HOME_H2, HOME_TEXT_LINK, HOME_WRAP } from "@/components/home/home-styles";
import { HOME_SELL_NICHES } from "@/lib/sell/niche-links";

export default function HomeSellNiches() {
  return (
    <section className={`${HOME_WRAP} py-12 md:py-16`}>
      <p className={HOME_EYEBROW}>What you make</p>
      <h2 className={`${HOME_H2} mt-3`}>Tools for the products you sell.</h2>
      <ul className="mt-6 flex flex-wrap gap-x-5 gap-y-3 text-sm">
        {HOME_SELL_NICHES.map((niche) => (
          <li key={niche.href}>
            <Link href={niche.href} className="font-medium text-[var(--leaf-dark)] underline-offset-2 hover:underline">
              {niche.label}
            </Link>
          </li>
        ))}
      </ul>
      <p className="mt-5">
        <Link href="/sell" className={HOME_TEXT_LINK}>
          See all 120
        </Link>
      </p>
    </section>
  );
}
