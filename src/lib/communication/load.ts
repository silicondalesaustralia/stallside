import { prisma } from "@/lib/prisma";
import { ensureStandingLists } from "@/lib/crm/standing-lists";
import { countSegmentAudience, parseSegmentRules } from "@/lib/crm/segments";
import { STANDING_LIST_PRESET_KEYS } from "@/lib/crm/segment-rules";
import { listEmailableCustomers } from "@/lib/crm/list-emailable-customers";
import { shopFullUrl } from "@/lib/storefront/paths";
import { loadEmailBrandFromSite } from "@/lib/communication/email-brand-from-site";
import { listOwnerEmailTemplates } from "@/lib/communication/email-templates";

/** Latest 50 messages (hidden rows stay in DB but leave the UI). */
export function listOwnerCampaigns(ownerId: string) {
  return prisma.campaign.findMany({
    where: { ownerId, hiddenAt: null },
    orderBy: { createdAt: "desc" },
    take: 50,
  });
}

/** Auto-updating lists (creating any that are missing) with how many contacts each has now. */
export async function listOwnerStandingLists(ownerId: string) {
  await ensureStandingLists(ownerId);
  const lists = await prisma.customerSegment.findMany({
    where: { ownerId, isActive: true, presetKey: { in: [...STANDING_LIST_PRESET_KEYS] } },
    orderBy: { name: "asc" },
  });
  return Promise.all(
    lists.map(async (list) => ({
      id: list.id,
      name: list.name,
      description: list.description,
      count: await countSegmentAudience(ownerId, parseSegmentRules(list.rules)),
    })),
  );
}

/** One message with its first 100 recipients. */
export function getOwnerCampaign(ownerId: string, campaignId: string) {
  return prisma.campaign.findFirst({
    where: { id: campaignId, ownerId },
    include: {
      recipients: {
        orderBy: { createdAt: "asc" },
        take: 100,
        select: { email: true, status: true, errorMessage: true },
      },
    },
  });
}

/** Everything the composer can pick from. */
export async function loadComposeOptions(ownerId: string) {
  await ensureStandingLists(ownerId);
  const [customers, products, lists, preOrderPages, promotions, categories, stand, owner] =
    await Promise.all([
      listEmailableCustomers(ownerId),
      prisma.product.findMany({
        where: { ownerId, isArchived: false, isHidden: false },
        orderBy: { name: "asc" },
        take: 300,
        select: {
          id: true,
          name: true,
          imageUrl: true,
          priceCents: true,
          compareAtPriceCents: true,
          slug: true,
          stand: { select: { slug: true, currency: true } },
        },
      }),
      prisma.customerSegment.findMany({
        where: { ownerId, isActive: true },
        orderBy: { name: "asc" },
        select: { id: true, name: true },
      }),
      prisma.preOrderPage.findMany({
        where: { ownerId },
        orderBy: [{ isActive: "desc" }, { collectionAt: "desc" }],
        take: 100,
        select: { id: true, title: true },
      }),
      prisma.promotion.findMany({
        where: { ownerId, isActive: true },
        orderBy: { updatedAt: "desc" },
        take: 50,
        select: { id: true, name: true, code: true },
      }),
      prisma.category.findMany({
        where: { ownerId, isActive: true },
        orderBy: { sortOrder: "asc" },
        take: 100,
        select: { id: true, title: true, imageUrl: true, slug: true },
      }),
      prisma.stand.findFirst({
        where: { ownerId, isActive: true },
        orderBy: { createdAt: "asc" },
        select: { slug: true, logoUrl: true },
      }),
      prisma.owner.findUnique({
        where: { id: ownerId },
        select: { brandLogoUrl: true },
      }),
    ]);

  const shopUrl = stand ? shopFullUrl(stand.slug) : "";
  const logoUrl = owner?.brandLogoUrl?.trim() || stand?.logoUrl?.trim() || "";
  const productOpts = products.map((p) => ({
    id: p.id,
    name: p.name,
    imageUrl: p.imageUrl,
    priceCents: p.priceCents,
    compareAtPriceCents: p.compareAtPriceCents,
    currency: p.stand.currency,
    href: shopFullUrl(p.stand.slug, `/product/${encodeURIComponent(p.slug)}`),
  }));

  const categoryOpts = categories.map((c) => ({
    id: c.id,
    title: c.title,
    imageUrl: c.imageUrl,
    href: stand ? shopFullUrl(stand.slug, `/shop/${encodeURIComponent(c.slug)}`) : undefined,
  }));

  const [siteBrand, savedTemplates] = await Promise.all([
    loadEmailBrandFromSite(ownerId),
    listOwnerEmailTemplates(ownerId),
  ]);

  return {
    customers,
    products: productOpts,
    lists,
    preOrderPages,
    promotions,
    categories: categoryOpts,
    shopUrl,
    logoUrl,
    siteBrand,
    savedTemplates,
  };
}
