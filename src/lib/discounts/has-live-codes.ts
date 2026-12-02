import { prisma } from "@/lib/prisma";
import { ownerIdHasProAccess } from "@/lib/owner-pro-access";
import type { DiscountChannel } from "./resolve-code";

async function livePromoExists(
  ownerId: string,
  standId: string,
  channel: DiscountChannel,
  applyMode: "CODE" | "AUTOMATIC" | "any",
): Promise<boolean> {
  if (!(await ownerIdHasProAccess(ownerId))) return false;
  const now = new Date();
  const found = await prisma.promotion.findFirst({
    where: {
      ownerId,
      isActive: true,
      ...(applyMode === "any" ? {} : { applyMode }),
      OR: [{ standId: null }, { standId }],
      ...(channel === "website" ? { showOnWebsite: true } : { showAtStall: true }),
      AND: [
        { OR: [{ startsAt: null }, { startsAt: { lte: now } }] },
        { OR: [{ endsAt: null }, { endsAt: { gte: now } }] },
      ],
    },
    select: { id: true },
  });
  return Boolean(found);
}

/** True when the shopper should see a discount code box at this business. */
export async function hasLiveDiscountCodes(
  ownerId: string,
  standId: string,
  channel: DiscountChannel,
): Promise<boolean> {
  return livePromoExists(ownerId, standId, channel, "CODE");
}

/** True when an automatic (minimum-spend) discount may apply at checkout. */
export async function hasLiveAutomaticDiscounts(
  ownerId: string,
  standId: string,
  channel: DiscountChannel,
): Promise<boolean> {
  return livePromoExists(ownerId, standId, channel, "AUTOMATIC");
}

/** Codes or automatic offers — show discount UI on the cart. */
export async function hasLiveDiscounts(
  ownerId: string,
  standId: string,
  channel: DiscountChannel,
): Promise<boolean> {
  return livePromoExists(ownerId, standId, channel, "any");
}
