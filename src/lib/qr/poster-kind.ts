import { parsePriceTiers } from "@/lib/price-tiers";
import { formatMoney } from "@/lib/public-product";
import {
  DEFAULT_CTA,
  type PosterStandDefaults,
  type QrPoster,
  posterFromStand,
  qrPosterSchema,
} from "./poster";
import type { QrTargetKind } from "./target-types";

export type PosterKindDefaults = {
  defaultCta: string;
  defaultSignMessage: string;
  canShowBundles: boolean;
  canShowFreshness: boolean;
};

const HOME_MESSAGE = "Scan to browse and pay at this stand.";

/** CTA and empty-message copy for each destination kind. */
export function defaultsForKind(kind: QrTargetKind): PosterKindDefaults {
  switch (kind) {
    case "home":
    case "shop":
      return {
        defaultCta: DEFAULT_CTA,
        defaultSignMessage: HOME_MESSAGE,
        canShowBundles: true,
        canShowFreshness: true,
      };
    case "product":
      return {
        defaultCta: "SCAN TO BUY",
        defaultSignMessage: "Scan to buy this item.",
        canShowBundles: true,
        canShowFreshness: true,
      };
    case "category":
      return {
        defaultCta: "SCAN TO BROWSE",
        defaultSignMessage: "Scan to browse this collection.",
        canShowBundles: false,
        canShowFreshness: false,
      };
    default:
      return {
        defaultCta: "SCAN TO OPEN",
        defaultSignMessage: "Scan to open this page.",
        canShowBundles: false,
        canShowFreshness: false,
      };
  }
}

export function productBundleLines(name: string, priceTiers: unknown, currency: string): string[] {
  const tiers = parsePriceTiers(priceTiers);
  if (!tiers.length) return [];
  const parts = tiers.map((t) => `${t.qty}× ${formatMoney(t.totalCents, currency)}`);
  return [`${name}: ${parts.join(" · ")}`];
}

/** Kind CTA when this QR has never set its own headline; otherwise keep the saved value. */
export function resolvePosterForTarget(
  raw: unknown,
  stand: PosterStandDefaults,
  defaultCta: string,
): QrPoster {
  const base = posterFromStand(stand);
  const parsed = qrPosterSchema.partial().safeParse(raw ?? {});
  if (!parsed.success) return { ...base, ctaText: defaultCta };
  const merged = { ...base, ...parsed.data };
  return typeof parsed.data.ctaText === "string" ? merged : { ...merged, ctaText: defaultCta };
}
