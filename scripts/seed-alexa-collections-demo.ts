/**
 * Paid pre-order + subscription orders for Alexa’s Egg Stand so Pick Ups & Delivery
 * and the calendar have real collection days. Also seeds pickup/delivery windows.
 *
 *   npx jiti scripts/seed-alexa-collections-demo.ts
 *
 * Run after seed-alexa-egg-stand-demo.ts (needs Saturday pages + Weekly Eggs / Egg Club).
 */
import "dotenv/config";
import { randomBytes } from "node:crypto";
import {
  DeliveryZoneRuleKind,
  HandoverMode,
  PrismaClient,
} from "../src/generated/prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";

const DEFAULT_EMAIL = "jono@silicondales.com";
const STAND_NAME = "Alexa's Egg Stand";
const MARK = "[alexa-demo]";
/** Egg/Saturday mock orders only — do not share a prefix with FS-MOCK-AE-BAKE-. */
const ORDER_PREFIX = "FS-MOCK-AE-EGG-";
const EMAIL_SUFFIX = ".alexa-demo@mock@example.com";
const CUSTOMER_SOURCE = "alexa-demo";
const PICKUP_NAME = "Alexa’s Egg Stand door";
const ZONE_NAME = "Macclesfield Saturday delivery";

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
type CustomerRef = { id: string; name: string; email: string; phone: string };
type ProductRef = { id: string; name: string; priceCents: number };

const NAMES = [
  "Amelia Croft",
  "Ben Walsh",
  "Clara Ng",
  "Dylan Frost",
  "Eva Moretti",
  "Finn Hartley",
  "Gina Patel",
  "Hugo Lang",
];

async function main() {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) throw new Error("DATABASE_URL missing");
  const db: Db = new PrismaClient({ adapter: new PrismaPg({ connectionString }) });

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

    const [saturdayPage, nextSaturdayPage, weeklyOffer, eggClub, dozen, halfDozen, curd, salad, focaccia, cookies] =
      await Promise.all([
        db.preOrderPage.findFirst({
          where: { standId: stand.id, slug: "saturday-egg-collection" },
          select: { id: true, title: true, collectionAt: true },
        }),
        db.preOrderPage.findFirst({
          where: { standId: stand.id, slug: "next-saturday-egg-collection" },
          select: { id: true, title: true, collectionAt: true },
        }),
        db.subscriptionOffer.findFirst({
          where: { standId: stand.id, slug: "weekly-eggs" },
          select: { id: true, title: true, priceCents: true },
        }),
        db.subscriptionOffer.findFirst({
          where: { standId: stand.id, slug: "egg-club" },
          select: { id: true, title: true, priceCents: true },
        }),
        db.product.findFirst({
          where: { standId: stand.id, slug: "1-x-dozen-eggs", isArchived: false },
          select: { id: true, name: true, priceCents: true },
        }),
        db.product.findFirst({
          where: { standId: stand.id, sku: "MOCK-AE-HALF-DOZEN", isArchived: false },
          select: { id: true, name: true, priceCents: true },
        }),
        db.product.findFirst({
          where: { standId: stand.id, sku: "MOCK-AE-LEMON-CURD", isArchived: false },
          select: { id: true, name: true, priceCents: true },
        }),
        db.product.findFirst({
          where: { standId: stand.id, sku: "MOCK-AE-SALAD", isArchived: false },
          select: { id: true, name: true, priceCents: true },
        }),
        db.product.findFirst({
          where: { standId: stand.id, sku: "MOCK-AE-FOCACCIA", isArchived: false },
          select: { id: true, name: true, priceCents: true },
        }),
        db.product.findFirst({
          where: { standId: stand.id, slug: "6-choc-chip-cookies", isArchived: false },
          select: { id: true, name: true, priceCents: true },
        }),
      ]);

    if (!saturdayPage || !nextSaturdayPage) {
      throw new Error("Run seed-alexa-egg-stand-demo.ts first (Saturday pre-order pages missing)");
    }
    if (!dozen || !halfDozen || !curd) {
      throw new Error("Alexa demo products missing — run seed-alexa-egg-stand-demo.ts first");
    }

    // Align page collection times to this/next Saturday 9am so matching stays stable.
    const thisSat = at(weekStart(0), 5, 9);
    const nextSat = at(weekStart(-1), 5, 9);
    await db.preOrderPage.update({
      where: { id: saturdayPage.id },
      data: {
        collectionAt: thisSat,
        orderByAt: at(weekStart(0), 4, 18),
        isActive: true,
      },
    });
    await db.preOrderPage.update({
      where: { id: nextSaturdayPage.id },
      data: {
        collectionAt: nextSat,
        orderByAt: at(weekStart(-1), 4, 18),
        isActive: true,
      },
    });

    // Customers
    const customers: CustomerRef[] = [];
    for (const [i, name] of NAMES.entries()) {
      const custEmail = `${name.toLowerCase().replace(/[^a-z]+/g, ".")}${EMAIL_SUFFIX}`;
      const existing = await db.customer.findFirst({
        where: { ownerId: owner.id, email: custEmail },
        select: { id: true },
      });
      const phone = `+61 400 ${String(200 + i).padStart(3, "0")} ${String(100 + i).padStart(3, "0")}`;
      const row = existing
        ? await db.customer.update({
            where: { id: existing.id },
            data: { name, phone, source: CUSTOMER_SOURCE },
            select: { id: true },
          })
        : await db.customer.create({
            data: {
              ownerId: owner.id,
              email: custEmail,
              name,
              phone,
              source: CUSTOMER_SOURCE,
              marketingConsent: true,
              marketingConsentAt: new Date(),
              notes: MARK,
            },
            select: { id: true },
          });
      customers.push({ id: row.id, name, email: custEmail, phone });
    }

    // Clear prior mock orders for this stand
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

    // Ensure shopper subscriptions exist for weekly eggs / egg club
    const weeklySubs: { id: string; customer: CustomerRef }[] = [];
    if (weeklyOffer) {
      for (const c of customers.slice(0, 4)) {
        let sub = await db.shopperSubscription.findFirst({
          where: { offerId: weeklyOffer.id, customerEmail: c.email },
          select: { id: true },
        });
        if (!sub) {
          sub = await db.shopperSubscription.create({
            data: {
              offerId: weeklyOffer.id,
              standId: stand.id,
              ownerId: owner.id,
              status: "ACTIVE",
              customerId: c.id,
              customerName: c.name,
              customerEmail: c.email,
              customerPhone: c.phone,
              manageToken: token(),
              recurringPriceCents: weeklyOffer.priceCents,
              nextCollectionAt: thisSat,
              currentPeriodEndsAt: thisSat,
            },
            select: { id: true },
          });
        }
        weeklySubs.push({ id: sub.id, customer: c });
      }
    }
    const clubSubs: { id: string; customer: CustomerRef }[] = [];
    if (eggClub) {
      for (const c of customers.slice(4, 6)) {
        let sub = await db.shopperSubscription.findFirst({
          where: { offerId: eggClub.id, customerEmail: c.email },
          select: { id: true },
        });
        if (!sub) {
          sub = await db.shopperSubscription.create({
            data: {
              offerId: eggClub.id,
              standId: stand.id,
              ownerId: owner.id,
              status: "ACTIVE",
              billingPlan: "WEEKLY",
              customerId: c.id,
              customerName: c.name,
              customerEmail: c.email,
              customerPhone: c.phone,
              manageToken: token(),
              recurringPriceCents: eggClub.priceCents,
              collectionsRemaining: 8,
              termEndsAt: at(weekStart(0), 84, 9),
              nextCollectionAt: thisSat,
            },
            select: { id: true },
          });
        }
        clubSubs.push({ id: sub.id, customer: c });
      }
    }

    type Draft = {
      customer: CustomerRef;
      collectionAt: Date;
      createdAt: Date;
      lines: { product: ProductRef; quantity: number }[];
      status: "ORDERED" | "READY" | "COLLECTED";
      handover: "COLLECT" | "DELIVER";
      suburb?: string;
      shopperSubscriptionId?: string;
      channel: "preorder" | "subscription" | "membership";
    };

    const drafts: Draft[] = [];
    const suburbs = ["Macclesfield", "Meadows", "Echunga", "Hahndorf"];

    // This Saturday pre-orders (match saturday page products + day)
    for (const [i, c] of customers.slice(0, 5).entries()) {
      const lines: Draft["lines"] = [{ product: dozen, quantity: 1 + (i % 2) }];
      if (i % 2 === 0) lines.push({ product: halfDozen, quantity: 1 });
      if (i < 3) lines.push({ product: curd, quantity: 1 });
      if (focaccia && i === 0) lines.push({ product: focaccia, quantity: 1 });
      drafts.push({
        customer: c,
        collectionAt: thisSat,
        createdAt: at(weekStart(0), Math.min(i, 3), 10, 15),
        lines,
        status: i === 0 ? "READY" : "ORDERED",
        handover: i === 1 || i === 3 ? "DELIVER" : "COLLECT",
        suburb: suburbs[i % suburbs.length],
        channel: "preorder",
      });
    }

    // Next Saturday pre-orders
    for (const [i, c] of customers.slice(3, 7).entries()) {
      const lines: Draft["lines"] = [{ product: dozen, quantity: 1 }];
      if (salad && i % 2 === 0) lines.push({ product: salad, quantity: 1 });
      if (cookies && i === 1) lines.push({ product: cookies, quantity: 1 });
      drafts.push({
        customer: c,
        collectionAt: nextSat,
        createdAt: at(weekStart(0), 1, 11, 20 + i),
        lines,
        status: "ORDERED",
        handover: i === 2 ? "DELIVER" : "COLLECT",
        suburb: suburbs[(i + 1) % suburbs.length],
        channel: "preorder",
      });
    }

    // Last Saturday (within 14 days) — mostly collected
    const lastSat = at(weekStart(1), 5, 9);
    for (const [i, c] of customers.slice(0, 3).entries()) {
      drafts.push({
        customer: c,
        collectionAt: lastSat,
        createdAt: at(weekStart(1), 2, 9, 30),
        lines: [
          { product: dozen, quantity: 1 },
          ...(i === 0 && curd ? [{ product: curd, quantity: 1 }] : []),
        ],
        status: i === 0 ? "READY" : "COLLECTED",
        handover: "COLLECT",
        channel: "preorder",
      });
    }

    // Weekly eggs subscription fulfilment this Saturday
    for (const [i, sub] of weeklySubs.entries()) {
      drafts.push({
        customer: sub.customer,
        collectionAt: thisSat,
        createdAt: at(weekStart(0), 0, 8, 5 + i),
        lines: [{ product: dozen, quantity: 1 }],
        status: i === 0 ? "READY" : "ORDERED",
        handover: "COLLECT",
        shopperSubscriptionId: sub.id,
        channel: "subscription",
      });
    }
    // Egg club this Saturday
    for (const [i, sub] of clubSubs.entries()) {
      drafts.push({
        customer: sub.customer,
        collectionAt: thisSat,
        createdAt: at(weekStart(0), 0, 8, 40 + i),
        lines: [{ product: dozen, quantity: 1 }],
        status: "ORDERED",
        handover: "COLLECT",
        shopperSubscriptionId: sub.id,
        channel: "membership",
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
      const total = items.reduce((s, it) => s + it.lineTotalCents, 0);
      const deliver = d.handover === "DELIVER";
      const orderNumber = `${ORDER_PREFIX}${runTag}-${String(i + 1).padStart(3, "0")}`;
      const order = await db.order.create({
        data: {
          standId: stand.id,
          ownerId: owner.id,
          orderNumber,
          currency: stand.currency,
          createdAt: d.createdAt,
          paymentMethod: "CARD",
          paymentStatus: "PAID",
          saleOrigin: "VENDL_WEB",
          subtotalCents: total,
          discountCents: 0,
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
          collectionNote: deliver
            ? "Local delivery 1–4pm"
            : "Collect from the stand, Saturday morning",
          collectionStatus: d.status,
          paymentTiming: "PAY_UPFRONT",
          handoverMode: deliver ? HandoverMode.DELIVER : HandoverMode.COLLECT,
          deliverySuburb: deliver ? d.suburb ?? "Macclesfield" : null,
          deliveryAddressLine1: deliver ? `${10 + i} Demo Lane` : null,
          deliveryPostcode: deliver ? "5153" : null,
          shopperSubscriptionId: d.shopperSubscriptionId ?? null,
          items: { create: items },
          fulfilment: {
            create: {
              kind: deliver ? "DELIVERY" : "PICKUP",
              optionLabel: deliver ? "Saturday local delivery" : "Saturday stand pickup",
              pickupPublicLabel: deliver ? null : "Alexa’s Egg Stand door",
              pickupLocationName: deliver ? null : PICKUP_NAME,
              windowLabel: deliver ? "1pm–4pm" : "9am–12pm",
              collectionStartsAt: d.collectionAt,
              collectionEndsAt: new Date(d.collectionAt.getTime() + (deliver ? 3 : 3) * 60 * 60 * 1000),
              deliveryZoneName: deliver ? ZONE_NAME : null,
              deliveryFeeCents: deliver ? 800 : 0,
              handoverMode: deliver ? HandoverMode.DELIVER : HandoverMode.COLLECT,
              fulfilmentStatus: d.status === "READY" ? "READY" : d.status === "COLLECTED" ? "COLLECTED" : "NEW",
            },
          },
        },
        select: { id: true },
      });
      void order;
      created += 1;
    }

    // Pickup location + Saturday window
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
          publicLabel: "Alexa’s Egg Stand door",
          addressLine1: "Macclesfield Rd",
          suburb: "Macclesfield",
          stateTerritory: "SA",
          publicInstructions: "Orders are packed under the name used at checkout. Ring the bell if the hatch is closed.",
          isActive: true,
        },
        select: { id: true },
      });
    }
    const existingWindow = await db.pickupWindow.findFirst({
      where: { ownerId: owner.id, pickupLocationId: pickup.id, label: "Saturday pick up" },
      select: { id: true },
    });
    if (!existingWindow) {
      await db.pickupWindow.create({
        data: {
          ownerId: owner.id,
          pickupLocationId: pickup.id,
          label: "Saturday pick up",
          recurrence: "WEEKLY",
          weekday: 6,
          startTimeMin: 9 * 60,
          endTimeMin: 12 * 60,
          orderCloseWeekday: 5,
          orderCloseTimeMin: 18 * 60,
          maxOrders: 40,
          isActive: true,
          timezone: stand.timezone || "Australia/Adelaide",
        },
      });
    }

    // Delivery zone (Saturday afternoon)
    let zone = await db.deliveryZone.findFirst({
      where: { ownerId: owner.id, name: ZONE_NAME },
      select: { id: true },
    });
    if (!zone) {
      zone = await db.deliveryZone.create({
        data: {
          ownerId: owner.id,
          name: ZONE_NAME,
          deliveryFeeCents: 800,
          weekday: 6,
          startTimeMin: 13 * 60,
          endTimeMin: 16 * 60,
          isActive: true,
          timezone: stand.timezone || "Australia/Adelaide",
          rules: {
            create: [
              { kind: DeliveryZoneRuleKind.SUBURB, value: "Macclesfield" },
              { kind: DeliveryZoneRuleKind.SUBURB, value: "Meadows" },
              { kind: DeliveryZoneRuleKind.SUBURB, value: "Echunga" },
              { kind: DeliveryZoneRuleKind.POSTCODE, value: "5153" },
            ],
          },
        },
        select: { id: true },
      });
    }
    // Link zone to this stand so the calendar can filter owner-wide zones by business.
    const zoneFo = await db.fulfilmentOption.findFirst({
      where: { standId: stand.id, deliveryZoneId: zone.id },
      select: { id: true },
    });
    if (!zoneFo) {
      await db.fulfilmentOption.create({
        data: {
          ownerId: owner.id,
          standId: stand.id,
          kind: "DELIVERY",
          label: ZONE_NAME,
          deliveryZoneId: zone.id,
          handoverMode: HandoverMode.DELIVER,
          paymentTiming: "PAY_UPFRONT",
          feeCents: 800,
          channels: ["ONLINE"],
          isActive: true,
          sortOrder: 2,
        },
      });
    }

    console.log(
      JSON.stringify(
        {
          stand: stand.name,
          ordersCreated: created,
          collectionDays: [lastSat.toISOString(), thisSat.toISOString(), nextSat.toISOString()],
          pages: [saturdayPage.title, nextSaturdayPage.title],
          subscriptions: {
            weeklyEggs: weeklySubs.length,
            eggClub: clubSubs.length,
          },
          windows: {
            pickup: PICKUP_NAME,
            delivery: ZONE_NAME,
          },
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
