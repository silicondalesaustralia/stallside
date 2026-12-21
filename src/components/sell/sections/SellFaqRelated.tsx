import Link from "next/link";
import { ArrowRight } from "lucide-react";
import type { SellMarket } from "@/lib/sell";
import { guidesForNiche } from "@/lib/sell/niche-links";

export default function SellFaqRelated({
  market,
  related,
}: {
  market: SellMarket;
  related: SellMarket[];
}) {
  return (
    <section className="section">
      <div className="wrap">
        <h2>Frequently asked questions.</h2>
        <div className="space-top">
          {market.faqs.map((faq) => (
            <details key={faq.question}>
              <summary>{faq.question}</summary>
              <p>{faq.answer}</p>
            </details>
          ))}
        </div>
        {guidesForNiche(market.slug).length > 0 ? (
          <div className="space-top">
            <h3>Guides for this product.</h3>
            <div className="related">
              {guidesForNiche(market.slug).map((guide) => (
                <Link key={guide.href} href={guide.href} className="inline-flex items-center gap-1.5">
                  {guide.label} <ArrowRight aria-hidden className="size-3.5 shrink-0" />
                </Link>
              ))}
            </div>
          </div>
        ) : null}
        <h3 className="space-top">Explore more of what you make.</h3>
        <div className="related">
          {related.map((item) => (
            <Link key={item.slug} href={`/sell/${item.slug}`} className="inline-flex items-center gap-1.5">
              {item.label} <ArrowRight aria-hidden className="size-3.5 shrink-0" />
            </Link>
          ))}
          <Link href="/sell" className="inline-flex items-center gap-1.5">
            All maker businesses <ArrowRight aria-hidden className="size-3.5 shrink-0" />
          </Link>
        </div>
      </div>
    </section>
  );
}
