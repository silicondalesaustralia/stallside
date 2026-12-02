import { prisma } from "@/lib/prisma";
import { ownerIdHasProAccess } from "@/lib/owner-pro-access";
import { formatMoney } from "@/lib/money";
import type { DiscountLine } from "./compute";
import { buildCtaMessage, ctaSurfaces, pickPrimaryCta, type DiscountCtaState } from "./cta";
import {
  evaluateTrigger,
  type TriggerCart,
} from "./triggers";
import type { DiscountChannel } from "./resolve-code";

export type DiscountCtaCartInput = {
  ownerId: string;
  standId: string;
  currency: string;
  channel: DiscountChannel;
  lines: DiscountLine[];
  quantities: { productId: string; quantity: number }[];
  weekday: number;
  fulfilment?: "COLLECT" | "DELIVER" | null;
  hasPriorOrder?: boolean | null;
};

/** Primary automatic-discount CTA for header / cart / shop (unmet or applied). */
export async function loadPrimaryDiscountCta(
  input: DiscountCtaCartInput,
): Promise<DiscountCtaState | null> {
  if (!(await ownerIdHasProAccess(input.ownerId))) return null;
  const now = new Date();
  const promos = await prisma.promotion.findMany({
    where: {
      ownerId: input.ownerId,
      applyMode: "AUTOMATIC",
      isActive: true,
      OR: [{ standId: null }, { standId: input.standId }],
      ...(input.channel === "website" ? { showOnWebsite: true } : { showAtStall: true }),
      AND: [
        { OR: [{ startsAt: null }, { startsAt: { lte: now } }] },
        { OR: [{ endsAt: null }, { endsAt: { gte: now } }] },
      ],
    },
  });
  if (promos.length === 0) return null;

  const cart: TriggerCart = {
    lines: input.lines,
    quantities: input.quantities,
    weekday: input.weekday,
    fulfilment: input.fulfilment ?? null,
    hasPriorOrder: input.hasPriorOrder ?? null,
  };

  const candidates: (DiscountCtaState & { offerCents: number })[] = [];
  for (const promo of promos) {
    const scopeProductIds = await expandScope(promo.productIds, promo.categoryIds);
    const progress = evaluateTrigger(
      {
        trigger: promo.trigger,
        minOrderCents: promo.minOrderCents,
        minQuantity: promo.minQuantity,
        weekdays: promo.weekdays,
        fulfilment: promo.fulfilment,
        scopeProductIds,
        firstOrderOnly: promo.firstOrderOnly,
      },
      cart,
    );
    const offerLabel =
      promo.name && promo.name !== promo.code
        ? promo.name
        : promo.type === "FREE_DELIVERY"
          ? "Free shipping"
          : promo.type === "PERCENT_OFF"
            ? `${promo.percentOff ?? 0}% off`
            : `${formatMoney(promo.amountOffCents ?? 0, input.currency)} off`;
    const copy = {
      tease: promo.ctaTease,
      progress: promo.ctaProgress,
      applied: promo.ctaApplied,
      showHeader: promo.ctaShowHeader,
      showCart: promo.ctaShowCart,
      showShop: promo.ctaShowShop,
      showProduct: promo.ctaShowProduct,
    };
    const surfaces = ctaSurfaces(copy);
    if (surfaces.length === 0) continue;
    const offerCents =
      promo.type === "FIXED_OFF"
        ? promo.amountOffCents ?? 0
        : promo.type === "PERCENT_OFF"
          ? (promo.percentOff ?? 0) * 100
          : 1;
    candidates.push({
      promotionId: promo.id,
      offerLabel,
      met: progress.met,
      ratio: progress.ratio,
      message: buildCtaMessage({ copy, offerLabel, progress, currency: input.currency }),
      surfaces,
      offerCents,
    });
  }
  const primary = pickPrimaryCta(candidates);
  if (!primary) return null;
  const { offerCents: _o, ...state } = primary;
  return state;
}

async function expandScope(productIds: string[], categoryIds: string[]): Promise<string[]> {
  if (categoryIds.length === 0) return productIds;
  const links = await prisma.productCategory.findMany({
    where: { categoryId: { in: categoryIds } },
    select: { productId: true },
  });
  return [...new Set([...productIds, ...links.map((l) => l.productId)])];
}
