import { prisma } from "@/lib/prisma";

export async function requireOpenOwner(ownerId: string) {
  const owner = await prisma.owner.findUnique({
    where: { id: ownerId },
    select: {
      id: true,
      deletedAt: true,
      businessName: true,
      subscriptionPlan: true,
      subscriptionStatus: true,
      lifetimeAccess: true,
      contactEmail: true,
      contactPhone: true,
      stripeChargesEnabled: true,
      paypalMerchantId: true,
      onlinePaymentProvider: true,
    },
  });
  if (!owner) throw new Error("Owner not found");
  if (owner.deletedAt) throw new Error("Closed accounts cannot be inspected");
  return owner;
}

export async function resolveOwnerStand(ownerId: string, standId?: string) {
  await requireOpenOwner(ownerId);
  const stand = standId
    ? await prisma.stand.findFirst({
        where: { id: standId, ownerId },
        select: { id: true, name: true, slug: true, timezone: true, currency: true },
      })
    : await prisma.stand.findFirst({
        where: { ownerId },
        orderBy: { createdAt: "asc" },
        select: { id: true, name: true, slug: true, timezone: true, currency: true },
      });
  if (!stand) throw new Error("Stand not found for this owner");
  return stand;
}
