import Image from "next/image";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { SELL_CATEGORIES, getMarketsByCategory } from "@/lib/sell";
import { CATEGORY_IMAGES } from "@/lib/sell/category-assets";

const PREVIEW_COUNT = 5;

export default function SellCategoryCards() {
  return (
    <div className="categories">
      {SELL_CATEGORIES.map((category) => {
        const markets = getMarketsByCategory(category.id);
        const preview = markets.slice(0, PREVIEW_COUNT);
        const rest = markets.slice(PREVIEW_COUNT);
        return (
          <article key={category.id} className="category" id={`cat-${category.id}`}>
            <Image
              src={CATEGORY_IMAGES[category.id] ?? "/sell/assets/bread.jpg"}
              alt={`${category.label} — illustrative photography`}
              width={480}
              height={280}
              sizes="(max-width: 650px) 100vw, (max-width: 950px) 50vw, 25vw"
            />
            <div className="category-body">
              <h3>{category.label}</h3>
              <ul>
                {preview.map((market) => (
                  <li key={market.slug}>
                    <Link href={`/sell/${market.slug}`}>
                      {market.label}{" "}
                      <ArrowRight aria-hidden className="size-3.5 shrink-0" />
                    </Link>
                  </li>
                ))}
              </ul>
              {rest.length > 0 ? (
                <details className="category-more">
                  <summary>Show all {markets.length}</summary>
                  <ul>
                    {markets.map((market) => (
                      <li key={market.slug}>
                        <Link href={`/sell/${market.slug}`}>
                          {market.label}{" "}
                          <ArrowRight aria-hidden className="size-3.5 shrink-0" />
                        </Link>
                      </li>
                    ))}
                  </ul>
                </details>
              ) : null}
              <Link className="all" href={`#all-${category.id}`}>
                View all {markets.length}{" "}
                <ArrowRight aria-hidden className="inline size-3.5 align-[-2px]" />
              </Link>
            </div>
          </article>
        );
      })}
    </div>
  );
}
