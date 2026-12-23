import { getGuide } from "@/lib/blog/guides";
import { guidePath } from "@/lib/blog/paths";
import { getMarket } from "./markets";
import { GUIDE_TO_SELL_SLUG, SELL_TO_GUIDE_SLUGS } from "./sell-guide-map";

export type SellRelatedGuide = {
  href: string;
  title: string;
};

export type GuideSellLink = {
  href: string;
  label: string;
};

export async function liveGuidesForSellSlug(slug: string): Promise<SellRelatedGuide[]> {
  const mapped = SELL_TO_GUIDE_SLUGS[slug] ?? [];
  const guides = await Promise.all(mapped.map((guideSlug) => getGuide(guideSlug)));
  return guides.flatMap((guide) =>
    guide ? [{ href: guidePath(guide.slug), title: guide.title }] : [],
  );
}

export function sellLinkForGuide(guideSlug: string): GuideSellLink | null {
  if (!(guideSlug in GUIDE_TO_SELL_SLUG)) return null;
  const sellSlug = GUIDE_TO_SELL_SLUG[guideSlug];
  if (!sellSlug) {
    return { href: "/sell", label: "What you can sell" };
  }
  const market = getMarket(sellSlug);
  if (!market || market.status !== "published") return null;
  return {
    href: `/sell/${market.slug}`,
    label: `Start selling ${market.label.toLowerCase()} with Vendl`,
  };
}
