import Link from "next/link";
import { ArrowUpRight, Check, ListChecks } from "lucide-react";
import { HOME_BUTTON_GOLD, HOME_BUTTON_OUTLINE, HOME_EYEBROW, HOME_H3, HOME_HEADING_FONT } from "@/components/home/home-styles";

type HomePriceCardProps = {
  plan: string;
  title: string;
  price: string;
  summary: string;
  perks: readonly string[];
  fee: string;
  cta: string;
  /** Free → `/signup`; Pro → `/signup?plan=pro&currency=…` then Stripe after account. */
  href?: string;
  featured?: boolean;
  onSeeAll: () => void;
};

export default function HomePriceCard({
  plan,
  title,
  price,
  summary,
  perks,
  fee,
  cta,
  href = "/signup",
  featured = false,
  onSeeAll,
}: HomePriceCardProps) {
  return (
    <article
      className={`flex flex-col border p-6 md:p-10 ${
        featured ? "border-[#b0bc9f] bg-[#f1efe8]" : "border-[var(--line)]"
      }`}
    >
      <p className={HOME_EYEBROW}>{plan}</p>
      <h3 className={`${HOME_H3} text-[28px] md:text-[30px]`}>{title}</h3>
      <div className="mb-4 mt-6 flex items-baseline gap-2 text-[var(--field)]">
        <strong className={`${HOME_HEADING_FONT} text-[48px] leading-none tabular-nums`}>{price}</strong>
        <span className="text-sm text-[var(--muted)]">/ month</span>
      </div>
      <p className="text-sm text-[var(--muted)]">{summary}</p>
      <ul className="my-6 space-y-2 text-sm text-[var(--field)]">
        {perks.map((perk) => (
          <li key={perk} className="flex items-start gap-3 py-1">
            <Check aria-hidden className="mt-0.5 size-4 shrink-0 text-[var(--leaf)]" />
            <span>{perk}</span>
          </li>
        ))}
      </ul>
      <button
        type="button"
        onClick={onSeeAll}
        className="-mt-2 mb-6 inline-flex items-center gap-2 self-start text-sm font-medium text-[var(--field)] underline decoration-[var(--line)] underline-offset-4 transition-colors hover:decoration-[var(--field)]"
      >
        <ListChecks aria-hidden className="size-4 text-[var(--leaf)]" />
        See all features
      </button>
      <p className="max-w-[390px] text-xs text-[var(--muted)] md:min-h-[60px]">{fee}</p>
      <Link href={href} className={`${featured ? HOME_BUTTON_GOLD : HOME_BUTTON_OUTLINE} mt-auto`}>
        {cta} <ArrowUpRight aria-hidden className="size-4 shrink-0" />
      </Link>
    </article>
  );
}
