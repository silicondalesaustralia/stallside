import { prisma } from "@/lib/prisma";
import type { ConsentCustomer } from "./consent";

/** Owner-scoped load — never cross-tenant. */
export async function getOwnerCustomer(
  ownerId: string,
  customerId: string,
): Promise<ConsentCustomer | null> {
  return prisma.customer.findFirst({
    where: { id: customerId, ownerId },
    select: {
      id: true,
      ownerId: true,
      phone: true,
      name: true,
      smsMarketingOptIn: true,
      smsOptedOut: true,
    },
  });
}

/** Owner-scoped customer list for SMS audience / compose UI. */
export async function listOwnerSmsCustomers(ownerId: string, take = 500) {
  return prisma.customer.findMany({
    where: { ownerId },
    orderBy: { updatedAt: "desc" },
    take,
    select: {
      id: true,
      name: true,
      email: true,
      phone: true,
      smsMarketingOptIn: true,
      smsOptedOut: true,
    },
  });
}

/** Stand slugs for SMS feature allowlist matching. */
export async function listOwnerStandSlugs(ownerId: string, take = 100): Promise<string[]> {
  const rows = await prisma.stand.findMany({
    where: { ownerId },
    select: { slug: true },
    take,
  });
  return rows.map((s) => s.slug);
}

export async function setOwnerCustomerSmsOptOut(input: {
  ownerId: string;
  customerId: string;
  optedOut: boolean;
  source: string;
}): Promise<void> {
  await prisma.customer.updateMany({
    where: { id: input.customerId, ownerId: input.ownerId },
    data: {
      smsOptedOut: input.optedOut,
      smsOptedOutAt: input.optedOut ? new Date() : null,
      smsConsentSource: input.source,
      smsConsentUpdatedAt: new Date(),
    },
  });
}
