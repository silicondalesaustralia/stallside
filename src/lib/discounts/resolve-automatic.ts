import { prisma } from "@/lib/prisma";
import { PaymentStatus } from "@/generated/prisma/client";
import { ownerIdHasProAccess } from "@/lib/owner-pro-access";
import { formatMoney } from "@/lib/money";
import { computeCodeDiscount, type DiscountLine } from "./compute";
import {
  evaluateTrigger,
  passesFirstOrderGate,
  passesMinSpendGate,
  type TriggerCart,
} from "./triggers";
import type { DiscountChannel, ResolvedCode } from "./resolve-code";

type ResolveInput = {
  ownerId: string;
  standId: string;
  currency: string;
  email: string;
  lines: DiscountLine[];
  quantities?: { productId: string; quantity: number }[];
  weekday?: number;
  fulfilment?: "COLLECT" | "DELIVER" | null;
  channel?: DiscountChannel;
  hasPriorOrder: () => Promise<boolean>;
  emailOptional?: boolean;
};

const PAID = [PaymentStatus.CUSTOMER_CONFIRMED, PaymentStatus.PAID];

/**
 * Best live automatic discount for this cart when its trigger is met.
 * Money hierarchy vs codes / first-order is pickBetterDiscount in checkout.
 */
export async function resolveAutomaticDiscount(
  input: ResolveInput,
): Promise<ResolvedCode | null> {
  if (!(await ownerIdHasProAccess(input.ownerId))) return null;
  const now = new Date();
  const promos = await prisma.promotion.findMany({
    where: {
      ownerId: input.ownerId,
      applyMode: "AUTOMATIC",
      isActive: true,
      OR: [{ standId: null }, { standId: input.standId }],
      ...(input.channel === "website" ? { showOnWebsite: true } : {}),
      ...(input.channel === "stall" ? { showAtStall: true } : {}),
      AND: [
        { OR: [{ startsAt: null }, { startsAt: { lte: now } }] },
        { OR: [{ endsAt: null }, { endsAt: { gte: now } }] },
      ],
    },
  });
  if (promos.length === 0) return null;

  let prior: boolean | null = null;
  if (input.email) prior = await input.hasPriorOrder();
  else if (!input.emailOptional) prior = null;

  const cart: TriggerCart = {
    lines: input.lines,
    quantities:
      input.quantities ??
      input.lines.map((l) => ({ productId: l.productId, quantity: 1 })),
    weekday: input.weekday ?? now.getDay(),
    fulfilment: input.fulfilment ?? null,
    hasPriorOrder: prior,
  };

  let best: ResolvedCode | null = null;
  for (const promo of promos) {
    if (promo.usageLimit != null) {
      const used = await prisma.order.count({
        where: { promotionId: promo.id, paymentStatus: { in: PAID } },
      });
      if (used >= promo.usageLimit) continue;
    }
    if (promo.perCustomerLimit > 0 && input.email) {
      const mine = await prisma.order.count({
        where: {
          promotionId: promo.id,
          paymentStatus: { in: PAID },
          receiptEmail: { equals: input.email, mode: "insensitive" },
        },
      });
      if (mine >= promo.perCustomerLimit) continue;
    }
    if (!passesFirstOrderGate(promo.firstOrderOnly, prior)) continue;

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
    if (!progress.met) continue;
    if (promo.trigger !== "MIN_SPEND" && !passesMinSpendGate(promo.minOrderCents, cart)) continue;

    const result = computeCodeDiscount(
      {
        type: promo.type,
        percentOff: promo.percentOff,
        amountOffCents: promo.amountOffCents,
        minOrderCents: 0,
        scopeProductIds,
      },
      input.lines,
    );
    if (!result.ok) continue;

    const label =
      promo.name && promo.name !== promo.code
        ? promo.name
        : promo.type === "FREE_DELIVERY"
          ? "Free shipping"
          : promo.type === "PERCENT_OFF"
            ? `${promo.percentOff ?? 0}% off`
            : `${formatMoney(promo.amountOffCents ?? 0, input.currency)} off`;
    const candidate: ResolvedCode = {
      promotionId: promo.id,
      code: label,
      label,
      discountCents: result.discountCents,
      freeShipping: result.freeShipping,
    };
    if (!best || score(candidate) > score(best)) best = candidate;
  }
  return best;
}

function score(r: ResolvedCode): number {
  return r.discountCents * 10 + (r.freeShipping ? 1 : 0);
}

async function expandScope(productIds: string[], categoryIds: string[]): Promise<string[]> {
  if (categoryIds.length === 0) return productIds;
  const links = await prisma.productCategory.findMany({
    where: { categoryId: { in: categoryIds } },
    select: { productId: true },
  });
  const ids = new Set([...productIds, ...links.map((l) => l.productId)]);
  return ids.size > 0 ? [...ids] : ["__none__"];
}
