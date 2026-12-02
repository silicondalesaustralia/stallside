import { randomBytes } from "node:crypto";
import { revalidatePath } from "next/cache";
import { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import { normalizeDiscountCode } from "@/lib/discounts/compute";
import { localDateTimeToUtc } from "@/lib/utils/australiaSydneyTime";
import { discountSchema, parseCount, parseMoneyCents, type DiscountInput } from "@/lib/discounts/input";

export type DiscountSaveResult = { error: string } | { ok: true; id: string };

function autoCode(): string {
  return `AUTO${randomBytes(4).toString("hex").toUpperCase()}`;
}

/**
 * Creates (id null) or updates a discount. New discounts belong to `newStandId`
 * (the business the owner has selected); updates keep their business.
 */
export async function saveOwnerDiscount(
  ownerId: string,
  id: string | null,
  input: DiscountInput,
  newStandId: string | null | undefined,
): Promise<DiscountSaveResult> {
  const parsed = discountSchema.safeParse(input);
  if (!parsed.success) {
    const msg = parsed.error.issues[0]?.message;
    return { error: msg && msg !== "Invalid input" ? msg : "Check the discount details and try again." };
  }
  const d = parsed.data;
  const automatic = d.applyMode === "AUTOMATIC";
  const trigger = automatic ? d.trigger : "MIN_SPEND";

  let code = normalizeDiscountCode(d.code);
  if (!automatic) {
    if (!/^[A-Z0-9_-]{2,30}$/.test(code)) return { error: "Codes can use letters, numbers, - and _ only." };
  }

  const needsScope = trigger === "CART_CONTAINS" || trigger === "BUNDLE" || (!d.wholeOrder && automatic);
  if (trigger === "CART_CONTAINS" || trigger === "BUNDLE") {
    if (d.categoryIds.length === 0 && d.productIds.length === 0) {
      return { error: "Pick the products or categories this automatic offer needs in the cart." };
    }
  } else if (!d.wholeOrder && d.categoryIds.length === 0 && d.productIds.length === 0) {
    return { error: "Pick at least one category or product, or apply it to the whole order." };
  }
  if (!d.showOnWebsite && !d.showAtStall) return { error: "Turn on the online store, the stall checkout or both." };

  const percent = d.type === "PERCENT_OFF" ? Number(d.value) : null;
  if (percent != null && !(Number.isInteger(percent) && percent >= 1 && percent <= 100)) {
    return { error: "Enter a percentage from 1 to 100." };
  }
  const amount = d.type === "FIXED_OFF" ? parseMoneyCents(d.value) : null;
  if (d.type === "FIXED_OFF" && (amount === null || amount === "invalid" || amount <= 0)) {
    return { error: "Enter the amount off, like 5.00." };
  }
  const minOrder = parseMoneyCents(d.minOrder);
  const minQuantity = parseCount(d.minQuantity);
  const usageLimit = parseCount(d.usageLimit);
  const perCustomer = parseCount(d.perCustomerLimit);
  if (
    minOrder === "invalid" ||
    minQuantity === "invalid" ||
    usageLimit === "invalid" ||
    perCustomer === "invalid"
  ) {
    return { error: "Check the minimum spend, quantity and limits are whole numbers." };
  }
  if (automatic && trigger === "MIN_SPEND" && (minOrder == null || minOrder <= 0)) {
    return { error: "Spend triggers need a minimum spend, like 50.00." };
  }
  if (automatic && trigger === "MIN_QUANTITY" && (minQuantity == null || minQuantity <= 0)) {
    return { error: "Quantity triggers need a minimum quantity, like 3." };
  }
  if (automatic && trigger === "WEEKDAY" && d.weekdays.length === 0) {
    return { error: "Pick at least one weekday for this offer." };
  }
  if (automatic && trigger === "FULFILMENT" && d.fulfilment === "ANY") {
    return { error: "Pick pickup or delivery for a fulfilment trigger." };
  }
  if (d.startsOn && d.endsOn && d.endsOn < d.startsOn) return { error: "The end date is before the start date." };

  const existing = id
    ? await prisma.promotion.findFirst({ where: { id, ownerId }, select: { standId: true, code: true } })
    : null;
  if (id && !existing) return { error: "Discount not found." };
  const standId = existing ? existing.standId : newStandId;
  if (standId === undefined) return { error: "Create a business first." };
  const stand = standId
    ? await prisma.stand.findFirst({ where: { id: standId, ownerId }, select: { timezone: true } })
    : null;
  if (standId && !stand) return { error: "Business not found." };
  const tz = stand?.timezone || "Australia/Sydney";

  if (automatic) code = existing?.code || autoCode();

  const wholeOrder = needsScope ? false : d.wholeOrder;
  const [categories, products] = wholeOrder
    ? [[], []]
    : await Promise.all([
        prisma.category.findMany({ where: { id: { in: d.categoryIds }, ownerId }, select: { id: true } }),
        prisma.product.findMany({ where: { id: { in: d.productIds }, ownerId }, select: { id: true } }),
      ]);

  const displayName = d.name.trim() || (automatic ? "Special offer" : code);
  const data = {
    code,
    name: displayName,
    applyMode: d.applyMode,
    trigger,
    type: d.type,
    percentOff: percent,
    amountOffCents: typeof amount === "number" ? amount : null,
    minOrderCents: minOrder ?? 0,
    minQuantity: minQuantity ?? 0,
    weekdays: trigger === "WEEKDAY" ? [...new Set(d.weekdays)].sort() : [],
    fulfilment: trigger === "FULFILMENT" ? d.fulfilment : "ANY",
    startsAt: d.startsOn ? localDateTimeToUtc(d.startsOn, "00:00", tz) : null,
    endsAt: d.endsOn ? new Date(localDateTimeToUtc(d.endsOn, "23:59", tz).getTime() + 59_999) : null,
    usageLimit,
    perCustomerLimit: perCustomer ?? 0,
    categoryIds: categories.map((c) => c.id),
    productIds: products.map((p) => p.id),
    firstOrderOnly: d.firstOrderOnly,
    isActive: d.isActive,
    showOnWebsite: d.showOnWebsite,
    showAtStall: d.showAtStall,
    ctaTease: d.ctaTease.trim() || null,
    ctaProgress: d.ctaProgress.trim() || null,
    ctaApplied: d.ctaApplied.trim() || null,
    ctaShowHeader: d.ctaShowHeader,
    ctaShowCart: d.ctaShowCart,
    ctaShowShop: d.ctaShowShop,
    ctaShowProduct: d.ctaShowProduct,
  };
  try {
    const saved = id
      ? await prisma.promotion.update({ where: { id }, data, select: { id: true } })
      : await prisma.promotion.create({ data: { ...data, ownerId, standId }, select: { id: true } });
    revalidatePath("/dashboard/discounts");
    return { ok: true, id: saved.id };
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") {
      return {
        error: automatic
          ? "Could not create that automatic discount. Try again."
          : `You already have a code called ${code}.`,
      };
    }
    console.error("[discounts] save failed", err instanceof Error ? err.message : err);
    return { error: "Could not save the discount. Please try again." };
  }
}
