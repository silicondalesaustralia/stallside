import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { HOME_EYEBROW, HOME_H2, HOME_H3, HOME_TEXT_LINK, HOME_WRAP } from "@/components/home/home-styles";
import { homeSellingItems } from "@/lib/home-page-copy";

export default function HomeSelling({ showSocial }: { showSocial: boolean }) {
  return (
    <section className={`${HOME_WRAP} grid gap-10 py-16 md:grid-cols-2 md:gap-24 md:py-24`}>
      <div>
        <p className={HOME_EYEBROW}>More ways to sell</p>
        <h2 className={HOME_H2}>
          Your next order.
          <br />
          And the one after.
        </h2>
        <p className="my-6 max-w-[450px] text-[var(--muted)]">
          Take pre-orders, offer subscriptions and keep customers close with email and restock alerts.
          {showSocial ? " Create and plan social content from the same place you run your business." : null}
        </p>
        {showSocial ? (
          <p className="mb-6 text-xs text-[var(--muted)]">
            Social uses credits. Pro includes a monthly allowance; extra packs are available.
          </p>
        ) : null}
        <Link href="/signup" className={HOME_TEXT_LINK}>
          Start building your customer base <ArrowRight aria-hidden className="size-4 shrink-0" />
        </Link>
      </div>
      <div>
        {homeSellingItems(showSocial).map((item, i) => (
          <article key={item.title} className="flex gap-6 border-b border-[var(--line)] py-6 first:pt-0">
            <span className="text-xs tabular-nums text-[var(--muted)]">{String(i + 1).padStart(2, "0")}</span>
            <div>
              <h3 className={`${HOME_H3} mb-2 text-2xl`}>{item.title}</h3>
              <p className="text-sm text-[var(--muted)]">{item.body}</p>
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}
