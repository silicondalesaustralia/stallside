/**
 * Baked-goods pre-order for Alexa’s Egg Stand: Friday bake page with recipe-linked
 * focaccia / cookies / lemon curd, pickup + delivery fulfilment, and paid orders
 * so Pick Ups & Delivery make-list shows Recipe / Materials links and delivery suburbs.
 *
 *   npx jiti scripts/seed-alexa-production-demo.ts   # recipes + materials first
 *   npx jiti scripts/seed-alexa-bake-preorder-demo.ts
 */
import "dotenv/config";
import { randomBytes } from "node:crypto";
import {
  DeliveryZoneRuleKind,
  FulfilmentOptionKind,
  HandoverMode,
  PaymentTiming,
  PrismaClient,
} from "../src/generated/prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";

const DEFAULT_EMAIL = "jono@silicondales.com";
const STAND_NAME = "Alexa's Egg Stand";
const MARK = "[alexa-demo]";
const ORDER_PREFIX = "FS-MOCK-AE-BAKE-";
const EMAIL_SUFFIX = ".bake.alexa-demo@mock@example.com";
const PAGE_SLUG = "friday-bake";
const NEXT_PAGE_SLUG = "next-friday-bake";
const PICKUP_NAME = "Alexa’s bakery hatch";
const ZONE_NAME = "Hills Friday bake delivery";

const DAY = 24 * 60 * 60 * 1000;

function argValue(flag: string): string | null {
  const eq = process.argv.find((a) => a.startsWith(`${flag}=`));
  if (eq) return eq.slice(flag.length + 1).trim() || null;
  const idx = process.argv.indexOf(flag);
  if (idx < 0) return null;
  return process.argv[idx + 1]?.trim() || null;
}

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
  return randomBytes(12).toString("hex");
}

type Db = PrismaClient;
type ProductRef = { id: string; name: string; priceCents: number; slug: string };
type CustomerRef = { id: string; name: string; email: string; phone: string };

const NAMES = [
  "Ivy Baker",
  "Jonas Crumb",
  "Kate Oven",
  "Luis Dough",
  "Nora Slice",
  "Owen Crust",
  "Pia Loaf",
  "Quinn Batch",
];

async function requireBakeProduct(db: Db, standId: string, where: { sku?: string; slug?: string }): Promise<ProductRef> {
  const product = await db.product.findFirst({
    where: {
      standId,
      isArchived: false,
      ...(where.sku ? { sku: where.sku } : {}),
      ...(where.slug ? { slug: where.slug } : {}),
    },
    select: {
      id: true,
      name: true,
      priceCents: true,
      slug: true,
      productRecipe: { select: { recipeId: true, recipe: { select: { name: true, isActive: true } } } },
    },
  });
  if (!product) {
    throw new Error(
      `Missing bake product (${where.sku ?? where.slug}). Run: npx jiti scripts/seed-alexa-production-demo.ts`,
    );
  }
  if (!product.productRecipe?.recipeId || !product.productRecipe.recipe.isActive) {
    throw new Error(
      `${product.name} has no active recipe link. Run: npx jiti scripts/seed-alexa-production-demo.ts`,
    );
  }
  await db.product.update({
    where: { id: product.id },
    data: { preOrderEligible: true, isActive: true, isHidden: false },
  });
  return {
    id: product.id,
    name: product.name,
    priceCents: product.priceCents,
    slug: product.slug,
  };
}

async function upsertPage(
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
    handoverMode: "COLLECT" | "DELIVER";
  },
) {
  const existing = await db.preOrderPage.findFirst({
    where: { standId: input.standId, slug: input.slug },
    select: { id: true },
  });
  const data = {
    title: input.title,
    description: `${input.description}\n\n${MARK}`,
    isActive: true,
    hideOnBusinessPage: false,
    orderByAt: input.orderByAt,
    collectionAt: input.collectionAt,
    collectionNote:
      input.handoverMode === "DELIVER"
        ? "Hills delivery Friday 1–4pm"
        : "Collect from the bakery hatch, Friday 9am–12pm. Local delivery also available on the delivery page.",
    paymentTiming: PaymentTiming.PAY_UPFRONT,
    handoverMode: input.handoverMode === "DELIVER" ? HandoverMode.DELIVER : HandoverMode.COLLECT,
  };
  const page = existing
    ? await db.preOrderPage.update({
        where: { id: existing.id },
        data,
        select: { id: true, slug: true, title: true, collectionAt: true },
      })
    : await db.preOrderPage.create({
        data: {
          ownerId: input.ownerId,
          standId: input.standId,
          slug: input.slug,
          ...data,
        },
        select: { id: true, slug: true, title: true, collectionAt: true },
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
              select: { id: true, name: true, slug: true, currency: true, timezone: true },
            },
          },
        },
      },
    });
    if (!user?.owner) throw new Error(`No owner for ${email}`);
    const owner = user.owner;
    const stand = standSlugArg
      ? owner.stands.find((s) => s.slug === standSlugArg)
      : (owner.stands.find((s) => s.name.toLowerCase() === STAND_NAME.toLowerCase()) ??
        owner.stands.find((s) => s.name.toLowerCase().includes("alexa")) ??
        owner.stands[0]);
    if (!stand) throw new Error("Alexa’s Egg Stand not found");

    const focaccia = await requireBakeProduct(db, stand.id, { sku: "MOCK-AE-FOCACCIA" });
    const cookies = await requireBakeProduct(db, stand.id, { slug: "6-choc-chip-cookies" });
    const curd = await requireBakeProduct(db, stand.id, { sku: "MOCK-AE-LEMON-CURD" });
    const productIds = [focaccia.id, cookies.id, curd.id];

    const thisFriday = at(weekStart(0), 4, 9);
    const nextFriday = at(weekStart(-1), 4, 9);

    const pickupPage = await upsertPage(db, {
      ownerId: owner.id,
      standId: stand.id,
      title: "Friday Bake — Pickup",
      slug: PAGE_SLUG,
      description:
        "Rosemary focaccia, choc chip cookies and lemon curd. Order by Wednesday 6pm. Collect Friday morning.",
      orderByAt: at(weekStart(0), 2, 18),
      collectionAt: thisFriday,
      productIds,
      handoverMode: "COLLECT",
    });
    const deliveryPage = await upsertPage(db, {
      ownerId: owner.id,
      standId: stand.id,
      title: "Friday Bake — Delivery",
      slug: `${PAGE_SLUG}-delivery`,
      description:
        "Same Friday bake, delivered locally 1–4pm. Order by Wednesday 6pm.",
      orderByAt: at(weekStart(0), 2, 18),
      collectionAt: thisFriday,
      productIds,
      handoverMode: "DELIVER",
    });
    const nextPickupPage = await upsertPage(db, {
      ownerId: owner.id,
      standId: stand.id,
      title: "Next Friday Bake — Pickup",
      slug: NEXT_PAGE_SLUG,
      description: "The following Friday’s bake — pickup.",
      orderByAt: at(weekStart(-1), 2, 18),
      collectionAt: nextFriday,
      productIds,
      handoverMode: "COLLECT",
    });

    // Pickup location + Friday window
    let pickup = await db.pickupLocation.findFirst({
      where: { ownerId: owner.id, standId: stand.id, name: PICKUP_NAME },
      select: { id: true },
    });
    if (!pickup) {
      pickup = await db.pickupLocation.create({
        data: {
          ownerId: owner.id,
          standId: stand.id,
          type: "FARM_STAND",
          name: PICKUP_NAME,
          publicLabel: "Bakery hatch",
          addressLine1: "Macclesfield Rd",
          suburb: "Macclesfield",
          stateTerritory: "SA",
          publicInstructions: "Friday bakes are on the left shelf under your checkout name.",
          isActive: true,
        },
        select: { id: true },
      });
    }
    let pickupWindow = await db.pickupWindow.findFirst({
      where: { ownerId: owner.id, pickupLocationId: pickup.id, label: "Friday bake pickup" },
      select: { id: true },
    });
    if (!pickupWindow) {
      pickupWindow = await db.pickupWindow.create({
        data: {
          ownerId: owner.id,
          pickupLocationId: pickup.id,
          label: "Friday bake pickup",
          recurrence: "WEEKLY",
          weekday: 5,
          startTimeMin: 9 * 60,
          endTimeMin: 12 * 60,
          orderCloseWeekday: 3,
          orderCloseTimeMin: 18 * 60,
          maxOrders: 50,
          isActive: true,
          timezone: stand.timezone || "Australia/Adelaide",
        },
        select: { id: true },
      });
    }

    let zone = await db.deliveryZone.findFirst({
      where: { ownerId: owner.id, name: ZONE_NAME },
      select: { id: true },
    });
    if (!zone) {
      zone = await db.deliveryZone.create({
        data: {
          ownerId: owner.id,
          name: ZONE_NAME,
          deliveryFeeCents: 900,
          weekday: 5,
          startTimeMin: 13 * 60,
          endTimeMin: 16 * 60,
          isActive: true,
          timezone: stand.timezone || "Australia/Adelaide",
          rules: {
            create: [
              { kind: DeliveryZoneRuleKind.SUBURB, value: "Macclesfield" },
              { kind: DeliveryZoneRuleKind.SUBURB, value: "Hahndorf" },
              { kind: DeliveryZoneRuleKind.SUBURB, value: "Stirling" },
              { kind: DeliveryZoneRuleKind.POSTCODE, value: "5153" },
            ],
          },
        },
        select: { id: true },
      });
    }

    // One FulfilmentOption per page (schema: preOrderPageId unique)
    async function upsertPageFulfilment(input: {
      pageId: string;
      kind: "PICKUP" | "DELIVERY";
      label: string;
    }) {
      const existing = await db.fulfilmentOption.findFirst({
        where: { preOrderPageId: input.pageId },
        select: { id: true },
      });
      const data = {
        ownerId: owner.id,
        kind: input.kind === "DELIVERY" ? FulfilmentOptionKind.DELIVERY : FulfilmentOptionKind.PICKUP,
        label: input.label,
        standId: stand.id,
        pickupLocationId: input.kind === "PICKUP" ? pickup!.id : null,
        pickupWindowId: input.kind === "PICKUP" ? pickupWindow!.id : null,
        deliveryZoneId: input.kind === "DELIVERY" ? zone!.id : null,
        preOrderPageId: input.pageId,
        handoverMode: input.kind === "DELIVERY" ? HandoverMode.DELIVER : HandoverMode.COLLECT,
        paymentTiming: PaymentTiming.PAY_UPFRONT,
        feeCents: input.kind === "DELIVERY" ? 900 : 0,
        channels: ["ONLINE" as const],
        isActive: true,
        sortOrder: input.kind === "DELIVERY" ? 1 : 0,
      };
      return existing
        ? db.fulfilmentOption.update({ where: { id: existing.id }, data, select: { id: true } })
        : db.fulfilmentOption.create({ data, select: { id: true } });
    }

    const pickupOpt = await upsertPageFulfilment({
      pageId: pickupPage.id,
      kind: "PICKUP",
      label: "Friday bakery hatch pickup",
    });
    const deliveryOpt = await upsertPageFulfilment({
      pageId: deliveryPage.id,
      kind: "DELIVERY",
      label: "Friday Hills bake delivery",
    });
    await upsertPageFulfilment({
      pageId: nextPickupPage.id,
      kind: "PICKUP",
      label: "Next Friday bakery hatch pickup",
    });

    // Customers
    const customers: CustomerRef[] = [];
    for (const [i, name] of NAMES.entries()) {
      const custEmail = `${name.toLowerCase().replace(/[^a-z]+/g, ".")}${EMAIL_SUFFIX}`;
      const existing = await db.customer.findFirst({
        where: { ownerId: owner.id, email: custEmail },
        select: { id: true },
      });
      const phone = `+61 411 ${String(300 + i).padStart(3, "0")} ${String(200 + i).padStart(3, "0")}`;
      const row = existing
        ? await db.customer.update({
            where: { id: existing.id },
            data: { name, phone, source: "alexa-bake-demo", notes: MARK },
            select: { id: true },
          })
        : await db.customer.create({
            data: {
              ownerId: owner.id,
              email: custEmail,
              name,
              phone,
              source: "alexa-bake-demo",
              marketingConsent: true,
              marketingConsentAt: new Date(),
              notes: MARK,
            },
            select: { id: true },
          });
      customers.push({ id: row.id, name, email: custEmail, phone });
    }

    // Clear prior bake mock orders
    const leftovers = await db.order.findMany({
      where: { standId: stand.id, orderNumber: { startsWith: ORDER_PREFIX } },
      select: { id: true },
    });
    if (leftovers.length) {
      const ids = leftovers.map((o) => o.id);
      await db.inventoryAdjustment.deleteMany({ where: { orderId: { in: ids } } });
      await db.orderFulfilment.deleteMany({ where: { orderId: { in: ids } } });
      await db.orderItem.deleteMany({ where: { orderId: { in: ids } } });
      await db.order.deleteMany({ where: { id: { in: ids } } });
    }

    type Draft = {
      customer: CustomerRef;
      collectionAt: Date;
      createdAt: Date;
      lines: { product: ProductRef; quantity: number }[];
      status: "ORDERED" | "READY" | "COLLECTED";
      handover: "COLLECT" | "DELIVER";
      suburb?: string;
      fulfilmentOptionId: string;
    };

    const suburbs = ["Macclesfield", "Hahndorf", "Stirling", "Aldgate"];
    const drafts: Draft[] = [];

    // This Friday — pickup orders (match pickup page day + bake products)
    for (const [i, c] of customers.slice(0, 5).entries()) {
      const lines: Draft["lines"] = [{ product: focaccia, quantity: 1 + (i % 2) }];
      if (i !== 4) lines.push({ product: cookies, quantity: 1 });
      if (i < 2) lines.push({ product: curd, quantity: 1 });
      drafts.push({
        customer: c,
        collectionAt: thisFriday,
        createdAt: at(weekStart(0), Math.min(i, 2), 11, 10 + i),
        lines,
        status: i === 0 ? "READY" : "ORDERED",
        handover: "COLLECT",
        fulfilmentOptionId: pickupOpt.id,
      });
    }

    // This Friday — delivery orders (same day, delivery page products)
    for (const [i, c] of customers.slice(3, 7).entries()) {
      drafts.push({
        customer: c,
        collectionAt: thisFriday,
        createdAt: at(weekStart(0), Math.min(i, 2), 14, 20 + i),
        lines: [
          { product: focaccia, quantity: 1 },
          { product: cookies, quantity: i % 2 === 0 ? 2 : 1 },
          ...(i === 0 ? [{ product: curd, quantity: 1 }] : []),
        ],
        status: i === 0 ? "READY" : "ORDERED",
        handover: "DELIVER",
        suburb: suburbs[i % suburbs.length],
        fulfilmentOptionId: deliveryOpt.id,
      });
    }

    // Next Friday — a few pickup orders
    for (const [i, c] of customers.slice(5, 8).entries()) {
      drafts.push({
        customer: c,
        collectionAt: nextFriday,
        createdAt: at(weekStart(0), 1, 9, 30 + i),
        lines: [
          { product: focaccia, quantity: 1 },
          { product: cookies, quantity: 1 },
        ],
        status: "ORDERED",
        handover: "COLLECT",
        fulfilmentOptionId: pickupOpt.id,
      });
    }

    const runTag = Date.now().toString(36).toUpperCase().slice(-4);
    let created = 0;
    for (const [i, d] of drafts.entries()) {
      const items = d.lines.map((l) => ({
        productId: l.product.id,
        productNameSnapshot: l.product.name,
        quantity: l.quantity,
        unitPriceCents: l.product.priceCents,
        lineTotalCents: l.product.priceCents * l.quantity,
      }));
      const subtotal = items.reduce((s, it) => s + it.lineTotalCents, 0);
      const deliver = d.handover === "DELIVER";
      const fee = deliver ? 900 : 0;
      const total = subtotal + fee;
      const orderNumber = `${ORDER_PREFIX}${runTag}-${String(i + 1).padStart(3, "0")}`;
      await db.order.create({
        data: {
          standId: stand.id,
          ownerId: owner.id,
          orderNumber,
          currency: stand.currency,
          createdAt: d.createdAt,
          paymentMethod: "CARD",
          paymentStatus: "PAID",
          saleOrigin: "VENDL_WEB",
          subtotalCents: subtotal,
          discountCents: 0,
          shippingCents: fee,
          totalCents: total,
          processorFeeCents: Math.round(total * 0.029) + 30,
          processorFeeCurrency: stand.currency,
          processorFeesSyncedAt: d.createdAt,
          customerId: d.customer.id,
          customerName: d.customer.name,
          customerPhone: d.customer.phone,
          receiptEmail: d.customer.email,
          receiptChannel: "EMAIL",
          isPreOrder: true,
          collectionAt: d.collectionAt,
          collectionNote: deliver ? "Hills delivery Friday 1–4pm" : "Bakery hatch, Friday 9am–12pm",
          collectionStatus: d.status,
          paymentTiming: "PAY_UPFRONT",
          handoverMode: deliver ? HandoverMode.DELIVER : HandoverMode.COLLECT,
          deliverySuburb: deliver ? d.suburb ?? "Macclesfield" : null,
          deliveryAddressLine1: deliver ? `${20 + i} Bake Street` : null,
          deliveryPostcode: deliver ? "5153" : null,
          items: { create: items },
          fulfilment: {
            create: {
              fulfilmentOptionId: d.fulfilmentOptionId,
              kind: deliver ? "DELIVERY" : "PICKUP",
              optionLabel: deliver ? "Friday Hills bake delivery" : "Friday bakery hatch pickup",
              pickupPublicLabel: deliver ? null : "Bakery hatch",
              pickupLocationName: deliver ? null : PICKUP_NAME,
              windowLabel: deliver ? "1pm–4pm" : "9am–12pm",
              collectionStartsAt: d.collectionAt,
              collectionEndsAt: new Date(d.collectionAt.getTime() + 3 * 60 * 60 * 1000),
              deliveryZoneName: deliver ? ZONE_NAME : null,
              deliveryFeeCents: fee,
              handoverMode: deliver ? HandoverMode.DELIVER : HandoverMode.COLLECT,
              fulfilmentStatus: d.status === "READY" ? "READY" : d.status === "COLLECTED" ? "COLLECTED" : "NEW",
            },
          },
        },
      });
      created += 1;
    }

    const recipes = await db.productRecipe.findMany({
      where: { productId: { in: productIds } },
      select: { product: { select: { name: true } }, recipe: { select: { id: true, name: true } } },
    });

    console.log(
      JSON.stringify(
        {
          stand: stand.name,
          pages: [
            { title: pickupPage.title, slug: pickupPage.slug, urlPath: `/pre-orders/${pickupPage.slug}` },
            { title: deliveryPage.title, slug: deliveryPage.slug, urlPath: `/pre-orders/${deliveryPage.slug}` },
            { title: nextPickupPage.title, slug: nextPickupPage.slug },
          ],
          products: recipes.map((r) => ({
            product: r.product.name,
            recipe: r.recipe.name,
            recipeId: r.recipe.id,
          })),
          ordersCreated: created,
          collectionAt: thisFriday.toISOString(),
          windows: { pickup: PICKUP_NAME, delivery: ZONE_NAME },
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
