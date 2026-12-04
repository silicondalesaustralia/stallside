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
      smsMarketingOptIn: true,
      smsOptedOut: true,
    },
  });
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
