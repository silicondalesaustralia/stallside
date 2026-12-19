import { HOME_EYEBROW, HOME_H3, HOME_PLAN_TAG, HOME_WRAP } from "@/components/home/home-styles";

const PRO_CARDS = [
  {
    title: "Recipes, batch costing & margins",
    body: "Calculate ingredients, packaging, labour and overheads so every price is profitable.",
  },
  {
    title: "Website builder & custom domain",
    body: "Turn your shop link into a full branded website.",
  },
  {
    title: "Social posts, short video clips & 1,000 emails/mo",
    body: "Create posts and Reels from your products inside Vendl.",
  },
  {
    title: "0% Vendl fee + Pro Skool training",
    body: "No Vendl transaction fee, plus gated Pro training and live sessions in the Skool community.",
  },
] as const;

export default function ProUpgradeStrip() {
  return (
    <section className="border-y border-[var(--line)] bg-[#f1efe8] py-10 md:py-12">
      <div className={HOME_WRAP}>
        <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className={HOME_EYEBROW}>Ready to grow?</p>
            <h2 className={`${HOME_H3} text-[1.5rem] sm:text-[1.75rem]`}>
              What&apos;s new in Pro{" "}
              <span className="text-[var(--muted)]">(A$19.99/mo)</span>
            </h2>
          </div>
          <span className={HOME_PLAN_TAG}>Pro</span>
        </div>
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {PRO_CARDS.map((card) => (
            <li key={card.title} className="border border-[#b0bc9f] bg-[#edf0e6] p-4">
              <h3 className="text-[15px] font-semibold leading-snug text-[var(--field)]">
                {card.title}
              </h3>
              <p className="mt-1.5 text-sm leading-relaxed text-[var(--muted)]">{card.body}</p>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
