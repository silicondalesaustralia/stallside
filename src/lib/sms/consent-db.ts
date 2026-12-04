import { prisma } from "@/lib/prisma";
import type { ConsentCustomer } from "./consent";
import { normalizeToE164 } from "./phone";
import { isPeerPlatformSuppressed } from "./suppression";
import type { SmsAudienceCustomer, SmsAudienceFilter } from "./audience";
import { smsAudienceEligibility } from "./audience";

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

const customerSelect = {
  id: true,
  name: true,
  email: true,
  phone: true,
  smsMarketingOptIn: true,
  smsOptedOut: true,
} as const;

async function enrichWithSuppression(
  rows: Array<{
    id: string;
    name: string | null;
    email: string | null;
    phone: string | null;
    smsMarketingOptIn: boolean;
    smsOptedOut: boolean;
  }>,
): Promise<SmsAudienceCustomer[]> {
  const e164ById = new Map<string, string>();
  for (const r of rows) {
    const e164 = normalizeToE164(r.phone);
    if (e164) e164ById.set(r.id, e164);
  }
  const unique = [...new Set(e164ById.values())];
  const suppressed = new Set<string>();
  await Promise.all(
    unique.map(async (peer) => {
      if (await isPeerPlatformSuppressed(peer)) suppressed.add(peer);
    }),
  );
  return rows.map((r) => {
    const e164 = e164ById.get(r.id) ?? null;
    return {
      ...r,
      e164,
      platformSuppressed: e164 ? suppressed.has(e164) : false,
    };
  });
}

function matchesFilter(c: SmsAudienceCustomer, filter: SmsAudienceFilter): boolean {
  const e = smsAudienceEligibility(c);
  switch (filter) {
    case "eligible_marketing":
      return e.eligibleMarketing;
    case "missing_phone":
      return !e.hasPhone;
    case "opted_out":
      return e.optedOut;
    case "no_consent":
      return e.hasPhone && !e.optedOut && !e.platformSuppressed && !e.marketingOptIn;
    case "suppressed":
      return e.platformSuppressed;
    case "all":
    default:
      return true;
  }
}

/** Owner-scoped customer list for SMS compose initial page. */
export async function listOwnerSmsCustomers(ownerId: string, take = 100) {
  const rows = await prisma.customer.findMany({
    where: { ownerId },
    orderBy: [{ name: "asc" }, { id: "asc" }],
    take: Math.min(Math.max(take, 1), 200),
    select: customerSelect,
  });
  return enrichWithSuppression(rows);
}

export type SearchOwnerSmsCustomersOpts = {
  q?: string;
  filter?: SmsAudienceFilter;
  /** 1-based page */
  page?: number;
  pageSize?: number;
};

/**
 * Owner-scoped server search + pagination.
 * Applies E.164 + platform suppression after load (owner-scoped scan window).
 */
export async function searchOwnerSmsCustomers(
  ownerId: string,
  opts: SearchOwnerSmsCustomersOpts = {},
): Promise<{
  customers: SmsAudienceCustomer[];
  total: number;
  page: number;
  pageSize: number;
  pageCount: number;
}> {
  const pageSize = Math.min(Math.max(opts.pageSize ?? 25, 1), 100);
  const page = Math.max(opts.page ?? 1, 1);
  const q = opts.q?.trim() ?? "";
  const filter = opts.filter ?? "all";
  const SCAN = 5000;

  const rows = await prisma.customer.findMany({
    where: {
      ownerId,
      ...(q
        ? {
            OR: [
              { name: { contains: q, mode: "insensitive" as const } },
              { email: { contains: q, mode: "insensitive" as const } },
              { phone: { contains: q } },
            ],
          }
        : {}),
    },
    orderBy: [{ name: "asc" }, { id: "asc" }],
    take: SCAN,
    select: customerSelect,
  });

  const enriched = await enrichWithSuppression(rows);
  const matched = enriched.filter((c) => matchesFilter(c, filter));
  const total = matched.length;
  const pageCount = Math.max(1, Math.ceil(total / pageSize) || 1);
  const safePage = Math.min(page, pageCount);
  const start = (safePage - 1) * pageSize;

  return {
    customers: matched.slice(start, start + pageSize),
    total,
    page: safePage,
    pageSize,
    pageCount,
  };
}

/** Count eligible marketing customers for overview. */
export async function countOwnerEligibleMarketingSms(ownerId: string): Promise<number> {
  const result = await searchOwnerSmsCustomers(ownerId, {
    filter: "eligible_marketing",
    page: 1,
    pageSize: 1,
  });
  return result.total;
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
