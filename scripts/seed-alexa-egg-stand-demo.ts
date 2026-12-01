/**
 * Demo catalogue extras for Alexa’s Egg Stand (website stand) so dashboard
 * Pre-order / Subscriptions lists show published-website public URLs.
 *
 *   npx jiti scripts/seed-alexa-egg-stand-demo.ts
 *   npx jiti scripts/seed-alexa-egg-stand-demo.ts --email=owner@example.com --stand=alexa-s-egg-stand-2
 *
 * Production (materials / recipes / batches):
 *   npx jiti scripts/seed-alexa-production-demo.ts
 *
 * Collections + calendar (paid orders, pickup/delivery windows):
 *   npx jiti scripts/seed-alexa-collections-demo.ts
 *
 * Baked-goods Friday pre-order (pickup + delivery, recipe-linked make list):
 *   npx jiti scripts/seed-alexa-bake-preorder-demo.ts
 */
import "dotenv/config";
import { randomBytes } from "node:crypto";
import {
  HandoverMode,
  PaymentTiming,
  PrismaClient,
  ShopperSubInterval,
  SubscriptionOfferKind,
} from "../src/generated/prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
import { pickWebsiteStand } from "../src/lib/storefront/website-stand";

const DEFAULT_EMAIL = "jono@silicondales.com";
const STAND_NAME = "Alexa's Egg Stand";
const SKU_PREFIX = "MOCK-AE-";
const MARK = "[alexa-demo]";

function argValue(flag: string): string | null {
  const eq = process.argv.find((a) => a.startsWith(`${flag}=`));
  if (eq) return eq.slice(flag.length + 1).trim() || null;
  const idx = process.argv.indexOf(flag);
  if (idx < 0) return null;
  return process.argv[idx + 1]?.trim() || null;
}

const DAY = 24 * 60 * 60 * 1000;

function weekStart(weeksAgo: number, now = new Date()): Date {
  const d = new Date(now);
  d.setHours(0, 0, 0, 0);
  const sinceMonday = (d.getDay() + 6) % 7;
  return new Date(d.getTime() - (sinceMonday + weeksAgo * 7) * DAY);
}

function at(base: Date, days: number, hour: number, minute = 0): Date {
  const d = new Date(base.getTime() + days * DAY);
  d.setHours(hour, minute, 0, 0);
  return d;
}

function token() {
  return randomBytes(16).toString("hex");
}

type Db = PrismaClient;

async function ensureChannels(db: Db, productId: string, standId: string) {
  for (const channelType of ["STAND", "ONLINE"] as const) {
    await db.productChannel.upsert({
      where: { productId_channelType_standId: { productId, channelType, standId } },
      create: { productId, channelType, standId, isEnabled: true },
      update: { isEnabled: true },
    });
  }
}

async function upsertProduct(
  db: Db,
  input: {
    ownerId: string;
    standId: string;
    currency: string;
    name: string;
    slug: string;
    sku: string;
    description: string;
    priceCents: number;
    preOrderEligible: boolean;
    categoryId?: string | null;
    sortOrder?: number;
  },
) {
  const existing = await db.product.findFirst({
    where: { standId: input.standId, sku: input.sku },
    select: { id: true },
  });
  const data = {
    name: input.name,
    slug: input.slug,
    description: `${input.description}\n\n${MARK}`,
    priceCents: input.priceCents,
    currency: input.currency,
    sku: input.sku,
    preOrderEligible: input.preOrderEligible,
    isHidden: false,
    isActive: true,
    isArchived: false,
    stockQuantity: 48,
    lowStockThreshold: 6,
    primaryCategoryId: input.categoryId ?? null,
    sortOrder: input.sortOrder ?? 0,
  };
  const product = existing
    ? await db.product.update({ where: { id: existing.id }, data, select: { id: true, slug: true, name: true } })
    : await db.product.create({
        data: { ownerId: input.ownerId, standId: input.standId, ...data },
        select: { id: true, slug: true, name: true },
      });
  await ensureChannels(db, product.id, input.standId);
  if (input.categoryId) {
    await db.productCategory.upsert({
      where: { productId_categoryId: { productId: product.id, categoryId: input.categoryId } },
      create: { productId: product.id, categoryId: input.categoryId, sortOrder: input.sortOrder ?? 0 },
      update: { sortOrder: input.sortOrder ?? 0 },
    });
  }
  return product;
}

async function upsertCategory(db: Db, ownerId: string, title: string, slug: string, sortOrder: number) {
  const existing = await db.category.findFirst({ where: { ownerId, slug }, select: { id: true } });
  if (existing) return existing;
  return db.category.create({
    data: { ownerId, title, slug, description: `${MARK} category`, sortOrder },
    select: { id: true },
  });
}

async function upsertPreOrderPage(
  db: Db,
  input: {
    ownerId: string;
    standId: string;
    title: string;
    slug: string;
    description: string;
    orderByAt: Date;
    collectionAt: Date;
    productIds: string[];
    isActive?: boolean;
  },
) {
  const existing = await db.preOrderPage.findFirst({
    where: { standId: input.standId, slug: input.slug },
    select: { id: true },
  });
  const data = {
    title: input.title,
    description: `${input.description}\n\n${MARK}`,
    isActive: input.isActive ?? true,
    hideOnBusinessPage: false,
    orderByAt: input.orderByAt,
    collectionAt: input.collectionAt,
    collectionNote: "Collect from Alexa’s Egg Stand, Macclesfield — Saturday morning.",
    paymentTiming: PaymentTiming.PAY_UPFRONT,
    handoverMode: HandoverMode.COLLECT,
  };
  const page = existing
    ? await db.preOrderPage.update({ where: { id: existing.id }, data, select: { id: true, slug: true, title: true } })
    : await db.preOrderPage.create({
        data: { ownerId: input.ownerId, standId: input.standId, slug: input.slug, ...data },
        select: { id: true, slug: true, title: true },
      });
  await db.preOrderPageProduct.deleteMany({ where: { preOrderPageId: page.id } });
  await db.preOrderPageProduct.createMany({
    data: input.productIds.map((productId, sortOrder) => ({
      preOrderPageId: page.id,
      productId,
      sortOrder,
    })),
  });
  return page;
}

async function upsertBoxOffer(
  db: Db,
  input: {
    ownerId: string;
    standId: string;
    currency: string;
    title: string;
    slug: string;
    description: string;
    priceCents: number;
    productId: string;
  },
) {
  const existing = await db.subscriptionOffer.findFirst({
    where: { standId: input.standId, slug: input.slug },
    select: { id: true },
  });
  const data = {
    kind: SubscriptionOfferKind.BOX,
    title: input.title,
    description: `${input.description}\n\n${MARK}`,
    isActive: true,
    interval: ShopperSubInterval.WEEKLY,
    handoverMode: HandoverMode.COLLECT,
    collectionWeekday: 6,
    collectionNote: "Saturday morning at the stand.",
    priceCents: input.priceCents,
    currency: input.currency,
  };
  const offer = existing
    ? await db.subscriptionOffer.update({ where: { id: existing.id }, data, select: { id: true, slug: true, title: true } })
    : await db.subscriptionOffer.create({
        data: { ownerId: input.ownerId, standId: input.standId, slug: input.slug, ...data },
        select: { id: true, slug: true, title: true },
      });
  await db.subscriptionOfferProduct.deleteMany({ where: { subscriptionOfferId: offer.id } });
  await db.subscriptionOfferProduct.create({
    data: { subscriptionOfferId: offer.id, productId: input.productId, quantity: 1, sortOrder: 0 },
  });
  return offer;
}

async function upsertMembership(
  db: Db,
  input: {
    ownerId: string;
    standId: string;
    currency: string;
    title: string;
    slug: string;
    description: string;
    weeklyCents: number;
    monthlyCents: number;
    upfrontCents: number;
    fulfillmentProductId: string;
  },
) {
  const existing = await db.subscriptionOffer.findFirst({
    where: { standId: input.standId, slug: input.slug },
    select: { id: true },
  });
  const data = {
    kind: SubscriptionOfferKind.MEMBERSHIP,
    title: input.title,
    description: `${input.description}\n\n${MARK}`,
    isActive: true,
    interval: ShopperSubInterval.WEEKLY,
    handoverMode: HandoverMode.COLLECT,
    collectionWeekday: 6,
    collectionNote: "Saturday morning at the stand.",
    priceCents: input.weeklyCents,
    currency: input.currency,
    termWeeks: 12,
    weeklyPriceCents: input.weeklyCents,
    monthlyPriceCents: input.monthlyCents,
    upfrontPriceCents: input.upfrontCents,
    upfrontBenefitsText: "Pay 12 weeks upfront and save — plus first pick when supply is tight.",
    termsText: "12 Saturday collections. Missed collections can’t be carried over without 48h notice.",
    maxMembers: 25,
    fulfillmentProductId: input.fulfillmentProductId,
  };
  return existing
    ? db.subscriptionOffer.update({ where: { id: existing.id }, data, select: { id: true, slug: true, title: true } })
    : db.subscriptionOffer.create({
        data: { ownerId: input.ownerId, standId: input.standId, slug: input.slug, ...data },
        select: { id: true, slug: true, title: true },
      });
}

async function main() {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) throw new Error("DATABASE_URL missing");
  const db = new PrismaClient({ adapter: new PrismaPg({ connectionString }) });

  try {
    const email = (argValue("--email") ?? DEFAULT_EMAIL).toLowerCase();
    const standSlugArg = argValue("--stand");

    const user = await db.user.findUnique({
      where: { email },
      include: {
        owner: {
          include: {
            stands: {
              where: { isActive: true },
              orderBy: { createdAt: "asc" },
              select: { id: true, name: true, slug: true, currency: true, showSubscriptionsOnStand: true },
            },
          },
        },
      },
    });
    if (!user?.owner) throw new Error(`No owner for ${email}`);
    const owner = user.owner;
    const stands = owner.stands;
    const stand = standSlugArg
      ? stands.find((s) => s.slug === standSlugArg)
      : (stands.find((s) => s.name.toLowerCase() === STAND_NAME.toLowerCase()) ??
        stands.find((s) => s.name.toLowerCase().includes("alexa")) ??
        stands[0]);
    if (!stand) throw new Error("Alexa’s Egg Stand not found");

    const storefront = await db.storefront.findUnique({
      where: { ownerId: owner.id },
      select: { id: true, slug: true, isPublished: true, draftConfig: true },
    });
    const websiteStand = pickWebsiteStand(stands, storefront?.draftConfig);
    if (!storefront?.isPublished || websiteStand?.id !== stand.id) {
      throw new Error(
        `Expected ${stand.name} to be the published website stand (got ${websiteStand?.name ?? "none"}, published=${storefront?.isPublished})`,
      );
    }

    if (!stand.showSubscriptionsOnStand) {
      await db.stand.update({
        where: { id: stand.id },
        data: { showSubscriptionsOnStand: true },
      });
    }

    const eggsCat = await upsertCategory(db, owner.id, "Eggs", "eggs", 0);
    const pantryCat = await upsertCategory(db, owner.id, "Pantry", "pantry", 2);

    const dozen =
      (await db.product.findFirst({
        where: { standId: stand.id, slug: "1-x-dozen-eggs", isArchived: false },
        select: { id: true, slug: true, name: true, priceCents: true },
      })) ??
      (await db.product.findFirst({
        where: { standId: stand.id, name: { contains: "Dozen Eggs" }, isArchived: false, preOrderEligible: true },
        select: { id: true, slug: true, name: true, priceCents: true },
      }));
    if (!dozen) throw new Error("No dozen-eggs product on Alexa’s stand");

    await db.product.update({
      where: { id: dozen.id },
      data: { preOrderEligible: true, isActive: true, isHidden: false },
    });
    await ensureChannels(db, dozen.id, stand.id);

    const halfDozen = await upsertProduct(db, {
      ownerId: owner.id,
      standId: stand.id,
      currency: stand.currency,
      name: "Half Dozen Eggs",
      slug: "half-dozen-eggs",
      sku: `${SKU_PREFIX}HALF-DOZEN`,
      description: "Six fresh free-range eggs from the Macclesfield hens.",
      priceCents: 300,
      preOrderEligible: true,
      categoryId: eggsCat.id,
      sortOrder: 1,
    });
    const curd = await upsertProduct(db, {
      ownerId: owner.id,
      standId: stand.id,
      currency: stand.currency,
      name: "Jar of Lemon Curd",
      slug: "jar-of-lemon-curd",
      sku: `${SKU_PREFIX}LEMON-CURD`,
      description: "Bright lemon curd made with Alexa’s eggs. 200g jar.",
      priceCents: 900,
      preOrderEligible: true,
      categoryId: pantryCat.id,
      sortOrder: 0,
    });
    const salad = await upsertProduct(db, {
      ownerId: owner.id,
      standId: stand.id,
      currency: stand.currency,
      name: "Mixed Leaf Salad",
      slug: "mixed-leaf-salad",
      sku: `${SKU_PREFIX}SALAD`,
      description: "A bag of mixed leaves from the garden beds.",
      priceCents: 650,
      preOrderEligible: true,
      categoryId: pantryCat.id,
      sortOrder: 1,
    });

    const thisWeek = weekStart(0);
    const nextWeek = weekStart(-1);
    const saturdayPage = await upsertPreOrderPage(db, {
      ownerId: owner.id,
      standId: stand.id,
      title: "Saturday Egg Collection",
      slug: "saturday-egg-collection",
      description: "Dozen or half-dozen eggs, plus lemon curd if you’d like. Order by Friday 6pm.",
      orderByAt: at(thisWeek, 4, 18),
      collectionAt: at(thisWeek, 5, 9),
      productIds: [dozen.id, halfDozen.id, curd.id],
    });
    const nextSaturdayPage = await upsertPreOrderPage(db, {
      ownerId: owner.id,
      standId: stand.id,
      title: "Next Saturday Egg Collection",
      slug: "next-saturday-egg-collection",
      description: "The following Saturday’s egg collection — same lineup.",
      orderByAt: at(nextWeek, 4, 18),
      collectionAt: at(nextWeek, 5, 9),
      productIds: [dozen.id, halfDozen.id, salad.id],
    });

    const weeklyEggs = await upsertBoxOffer(db, {
      ownerId: owner.id,
      standId: stand.id,
      currency: stand.currency,
      title: "Weekly Eggs",
      slug: "weekly-eggs",
      description: "One dozen free-range eggs every Saturday from the stand.",
      priceCents: dozen.priceCents ?? 500,
      productId: dozen.id,
    });

    const clubFulfilment = await upsertProduct(db, {
      ownerId: owner.id,
      standId: stand.id,
      currency: stand.currency,
      name: "Egg Club Fulfilment",
      slug: "membership-egg-club",
      sku: `${SKU_PREFIX}EGG-CLUB-FULFIL`,
      description: "Hidden fulfilment line for the Egg Club membership.",
      priceCents: 500,
      preOrderEligible: false,
      categoryId: null,
    });
    await db.product.update({
      where: { id: clubFulfilment.id },
      data: { isHidden: true, stockQuantity: 99999, lowStockThreshold: 0 },
    });

    const eggClub = await upsertMembership(db, {
      ownerId: owner.id,
      standId: stand.id,
      currency: stand.currency,
      title: "Egg Club",
      slug: "egg-club",
      description: "12 weeks of Saturday dozen eggs. Pay weekly, monthly, or upfront.",
      weeklyCents: 500,
      monthlyCents: 2000,
      upfrontCents: 5400,
      fulfillmentProductId: clubFulfilment.id,
    });

    const demoEmail = `alexa.demo.member${SKU_PREFIX.toLowerCase()}mock@example.com`;
    const existingMember = await db.shopperSubscription.findFirst({
      where: { offerId: weeklyEggs.id, customerEmail: demoEmail },
      select: { id: true },
    });
    if (!existingMember) {
      await db.shopperSubscription.create({
        data: {
          offerId: weeklyEggs.id,
          standId: stand.id,
          ownerId: owner.id,
          status: "ACTIVE",
          customerName: "Demo Member",
          customerEmail: demoEmail,
          manageToken: token(),
          recurringPriceCents: dozen.priceCents ?? 500,
          nextCollectionAt: at(thisWeek, 5, 9),
          currentPeriodEndsAt: at(thisWeek, 5, 9),
        },
      });
    }

    const primaryDomain = await db.storefrontDomain.findFirst({
      where: { storefrontId: storefront.id, isPrimary: true, status: "ACTIVE" },
      select: { hostname: true },
    });
    const hostname = primaryDomain?.hostname ?? null;
    const publicUrl = (path: string) => {
      const suffix = path.startsWith("/") ? path : `/${path}`;
      if (hostname) return `https://${hostname}${suffix}`;
      return `https://vendl.app/shop/${encodeURIComponent(storefront.slug)}${suffix}`;
    };

    console.log(
      JSON.stringify(
        {
          stand: { id: stand.id, name: stand.name, slug: stand.slug },
          storefront: { slug: storefront.slug, published: true, hostname },
          products: [dozen.name, halfDozen.name, curd.name, salad.name],
          preOrderPages: [
            { title: saturdayPage.title, url: publicUrl(`/pre-orders/${saturdayPage.slug}`) },
            { title: nextSaturdayPage.title, url: publicUrl(`/pre-orders/${nextSaturdayPage.slug}`) },
          ],
          subscriptions: [
            { title: weeklyEggs.title, url: publicUrl(`/subscriptions/${weeklyEggs.slug}`) },
            { title: eggClub.title, url: publicUrl(`/subscriptions/${eggClub.slug}`) },
          ],
        },
        null,
        2,
      ),
    );
  } finally {
    await db.$disconnect();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
