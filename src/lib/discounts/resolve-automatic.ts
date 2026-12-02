import { prisma } from "@/lib/prisma";
import { PaymentStatus } from "@/generated/prisma/client";
import { ownerIdHasProAccess } from "@/lib/owner-pro-access";
import { formatMoney } from "@/lib/money";
import { computeCodeDiscount, type DiscountLine } from "./compute";
import type { DiscountChannel, ResolvedCode } from "./resolve-code";

type ResolveInput = {
  ownerId: string;
  standId: string;
  currency: string;
  email: string;
  lines: DiscountLine[];
  channel?: DiscountChannel;
  hasPriorOrder: () => Promise<boolean>;
  emailOptional?: boolean;
};

const PAID = [PaymentStatus.CUSTOMER_CONFIRMED, PaymentStatus.PAID];

/**
 * Best live automatic discount for this cart (minimum spend already met), or null.
 * Prefer the largest money-off; free shipping wins when money-off is tied at zero.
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

  let best: ResolvedCode | null = null;
  for (const promo of promos) {
    if (promo.usageLimit != null) {
      const used = await prisma.order.count({
        where: { promotionId: promo.id, paymentStatus: { in: PAID } },
      });
      if (used >= promo.usageLimit) continue;
    }
    if (promo.firstOrderOnly || promo.perCustomerLimit > 0) {
      if (promo.firstOrderOnly && !input.email && !input.emailOptional) continue;
      if (promo.firstOrderOnly && input.email && (await input.hasPriorOrder())) continue;
      if (input.email && promo.perCustomerLimit > 0) {
        const mine = await prisma.order.count({
          where: {
            promotionId: promo.id,
            paymentStatus: { in: PAID },
            receiptEmail: { equals: input.email, mode: "insensitive" },
          },
        });
        if (mine >= promo.perCustomerLimit) continue;
      }
    }

    const scopeProductIds = await expandScope(promo.productIds, promo.categoryIds);
    const result = computeCodeDiscount(
      {
        type: promo.type,
        percentOff: promo.percentOff,
        amountOffCents: promo.amountOffCents,
        minOrderCents: promo.minOrderCents,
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
