/**
 * Production demo for Alexa’s Egg Stand: materials, purchases, recipes, packaging,
 * product links and a few weeks of batches (cookies, lemon curd, focaccia).
 *
 * Materials/recipes are marked [alexa-demo] / MOCK-AE-* so they stay separate from
 * the Green Valley [mock-seed] rows on the same owner.
 *
 *   npx jiti scripts/seed-alexa-production-demo.ts
 */
import "dotenv/config";
import {
  type MeasureUnit,
  PrismaClient,
} from "../src/generated/prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
import { costRecipe, ingredientCostPerBase, type CostContext } from "../src/lib/production/batch-costing";
import { packagingUses } from "../src/lib/production/packaging";
import { convertQuantity } from "../src/lib/production/unit-convert";
import { pickWebsiteStand } from "../src/lib/storefront/website-stand";

const DEFAULT_EMAIL = "jono@silicondales.com";
const STAND_NAME = "Alexa's Egg Stand";
const MARK = "[alexa-demo]";
const SKU_PREFIX = "MOCK-AE-";
const BATCH_PREFIX = "MOCK-AE-";
const WEEKS = 3;
const DAY = 24 * 60 * 60 * 1000;

type Db = PrismaClient;
type MatKey =
  | "breadFlour"
  | "oliveOil"
  | "salt"
  | "yeast"
  | "rosemary"
  | "saltFlakes"
  | "breadBags"
  | "plainFlour"
  | "butter"
  | "brownSugar"
  | "casterSugar"
  | "eggs"
  | "chocChips"
  | "vanilla"
  | "bicarb"
  | "cookieBags"
  | "lemons"
  | "jars"
  | "eggCartons";

type MatDef = {
  name: string;
  sku: string;
  baseUnit: MeasureUnit;
  packQty: number;
  packUnit: MeasureUnit;
  packCents: number;
  supplier: string;
  packaging?: true;
  buys: number[];
};

const MATERIALS: Record<MatKey, MatDef> = {
  breadFlour: { name: "Bread flour (Alexa)", sku: `${SKU_PREFIX}BREAD-FLOUR`, baseUnit: "G", packQty: 12.5, packUnit: "KG", packCents: 2200, supplier: "Hills Wholesale", buys: [0, 1, 2] },
  oliveOil: { name: "Olive oil (Alexa)", sku: `${SKU_PREFIX}OLIVE-OIL`, baseUnit: "ML", packQty: 2, packUnit: "L", packCents: 1800, supplier: "Hills Wholesale", buys: [0, 2] },
  salt: { name: "Fine salt (Alexa)", sku: `${SKU_PREFIX}SALT`, baseUnit: "G", packQty: 1, packUnit: "KG", packCents: 200, supplier: "Hills Wholesale", buys: [0] },
  yeast: { name: "Instant yeast (Alexa)", sku: `${SKU_PREFIX}YEAST`, baseUnit: "G", packQty: 500, packUnit: "G", packCents: 900, supplier: "Hills Wholesale", buys: [0, 2] },
  rosemary: { name: "Fresh rosemary (Alexa)", sku: `${SKU_PREFIX}ROSEMARY`, baseUnit: "G", packQty: 200, packUnit: "G", packCents: 700, supplier: "Garden", buys: [0, 1, 2] },
  saltFlakes: { name: "Sea salt flakes (Alexa)", sku: `${SKU_PREFIX}SALT-FLAKES`, baseUnit: "G", packQty: 250, packUnit: "G", packCents: 600, supplier: "Hills Wholesale", buys: [0, 1] },
  breadBags: { name: "Bread bags (Alexa)", sku: `${SKU_PREFIX}BREAD-BAGS`, baseUnit: "EACH", packQty: 100, packUnit: "EACH", packCents: 1500, supplier: "PackRight", packaging: true, buys: [0, 2] },
  plainFlour: { name: "Plain flour (Alexa)", sku: `${SKU_PREFIX}PLAIN-FLOUR`, baseUnit: "G", packQty: 5, packUnit: "KG", packCents: 800, supplier: "Hills Wholesale", buys: [0, 1] },
  butter: { name: "Butter (Alexa)", sku: `${SKU_PREFIX}BUTTER`, baseUnit: "G", packQty: 2, packUnit: "KG", packCents: 2600, supplier: "Hills Wholesale", buys: [0, 1, 2] },
  brownSugar: { name: "Brown sugar (Alexa)", sku: `${SKU_PREFIX}BROWN-SUGAR`, baseUnit: "G", packQty: 2, packUnit: "KG", packCents: 700, supplier: "Hills Wholesale", buys: [0, 2] },
  casterSugar: { name: "Caster sugar (Alexa)", sku: `${SKU_PREFIX}CASTER-SUGAR`, baseUnit: "G", packQty: 2, packUnit: "KG", packCents: 400, supplier: "Hills Wholesale", buys: [0] },
  eggs: { name: "Recipe eggs (Alexa)", sku: `${SKU_PREFIX}RECIPE-EGGS`, baseUnit: "EACH", packQty: 30, packUnit: "EACH", packCents: 1200, supplier: "Own hens", buys: [0, 1, 2] },
  chocChips: { name: "Chocolate chips (Alexa)", sku: `${SKU_PREFIX}CHOC-CHIPS`, baseUnit: "G", packQty: 2, packUnit: "KG", packCents: 2800, supplier: "Hills Wholesale", buys: [0, 1] },
  vanilla: { name: "Vanilla extract (Alexa)", sku: `${SKU_PREFIX}VANILLA`, baseUnit: "ML", packQty: 100, packUnit: "ML", packCents: 900, supplier: "Hills Wholesale", buys: [0] },
  bicarb: { name: "Bicarb soda (Alexa)", sku: `${SKU_PREFIX}BICARB`, baseUnit: "G", packQty: 500, packUnit: "G", packCents: 300, supplier: "Hills Wholesale", buys: [0] },
  cookieBags: { name: "Cookie bags (Alexa)", sku: `${SKU_PREFIX}COOKIE-BAGS`, baseUnit: "EACH", packQty: 100, packUnit: "EACH", packCents: 1200, supplier: "PackRight", packaging: true, buys: [0, 1] },
  lemons: { name: "Lemons (Alexa)", sku: `${SKU_PREFIX}LEMONS`, baseUnit: "EACH", packQty: 20, packUnit: "EACH", packCents: 1000, supplier: "Garden", buys: [0, 1, 2] },
  jars: { name: "200g jars (Alexa)", sku: `${SKU_PREFIX}JARS`, baseUnit: "EACH", packQty: 24, packUnit: "EACH", packCents: 1800, supplier: "PackRight", packaging: true, buys: [0, 2] },
  eggCartons: { name: "Egg cartons (Alexa)", sku: `${SKU_PREFIX}CARTONS`, baseUnit: "EACH", packQty: 50, packUnit: "EACH", packCents: 900, supplier: "PackRight", packaging: true, buys: [0, 1, 2] },
};

type MatRef = { id: string; name: string; baseUnit: MeasureUnit; supplier: string | null };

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

async function upsertMaterial(db: Db, ownerId: string, key: MatKey): Promise<MatRef> {
  const m = MATERIALS[key];
  const existing = await db.ingredient.findFirst({
    where: { ownerId, sku: m.sku },
    select: { id: true },
  });
  const data = {
    name: m.name,
    sku: m.sku,
    baseUnit: m.baseUnit,
    purchaseQuantity: m.packQty,
    purchaseUnit: m.packUnit,
    purchasePriceCents: m.packCents,
    supplier: m.supplier,
    kind: m.packaging ? ("PACKAGING" as const) : ("INGREDIENT" as const),
    notes: MARK,
    isActive: true,
    onHandQuantity: 0,
    reorderLevel: m.packaging ? 20 : 100,
  };
  const row = existing
    ? await db.ingredient.update({
        where: { id: existing.id },
        data,
        select: { id: true, name: true, baseUnit: true, supplier: true },
      })
    : await db.ingredient.create({
        data: { ownerId, ...data },
        select: { id: true, name: true, baseUnit: true, supplier: true },
      });
  return row;
}

async function purchase(db: Db, ref: MatRef, key: MatKey, when: Date, invoice: string) {
  const m = MATERIALS[key];
  const inBase = convertQuantity(m.packQty, m.packUnit, m.baseUnit) ?? 0;
  await db.$transaction([
    db.ingredientPurchase.create({
      data: {
        ingredientId: ref.id,
        quantity: m.packQty,
        unit: m.packUnit,
        totalCents: m.packCents,
        supplier: m.supplier,
        invoiceNumber: invoice,
        receivedAt: when,
        createdAt: when,
      },
    }),
    db.ingredient.update({
      where: { id: ref.id },
      data: {
        onHandQuantity: { increment: inBase },
        purchaseQuantity: m.packQty,
        purchaseUnit: m.packUnit,
        purchasePriceCents: m.packCents,
      },
    }),
    db.ingredientCostHistory.create({
      data: {
        ingredientId: ref.id,
        purchaseQuantity: m.packQty,
        purchaseUnit: m.packUnit,
        purchasePriceCents: m.packCents,
        note: `Purchase ${MARK}`,
        recordedAt: when,
      },
    }),
  ]);
}

type Line = [MatKey, number, MeasureUnit];

async function upsertRecipe(
  db: Db,
  ownerId: string,
  input: {
    name: string;
    description: string;
    yieldQuantity: number;
    yieldLabel: string;
    instructions: string;
    lines: Line[];
    materials: Record<MatKey, MatRef>;
    labourMinutes: number;
    overheadCents: number;
  },
) {
  const existing = await db.recipe.findFirst({
    where: { ownerId, name: input.name, prepNotes: MARK },
    select: { id: true },
  });
  if (existing) {
    await db.recipeIngredient.deleteMany({ where: { recipeId: existing.id } });
    await db.recipe.update({
      where: { id: existing.id },
      data: {
        description: input.description,
        yieldQuantity: input.yieldQuantity,
        yieldLabel: input.yieldLabel,
        instructions: input.instructions,
        wastePercent: 4,
        labourMinutes: input.labourMinutes,
        labourRateCents: 3000,
        overheadCents: input.overheadCents,
        prepNotes: MARK,
      },
    });
    await db.recipeIngredient.createMany({
      data: input.lines.map(([key, quantity, unit], sortOrder) => ({
        recipeId: existing.id,
        ingredientId: input.materials[key].id,
        quantity,
        unit,
        sortOrder,
      })),
    });
    return existing.id;
  }
  const created = await db.recipe.create({
    data: {
      ownerId,
      name: input.name,
      description: input.description,
      yieldQuantity: input.yieldQuantity,
      yieldLabel: input.yieldLabel,
      instructions: input.instructions,
      prepNotes: MARK,
      wastePercent: 4,
      labourMinutes: input.labourMinutes,
      labourRateCents: 3000,
      overheadCents: input.overheadCents,
      lines: {
        create: input.lines.map(([key, quantity, unit], sortOrder) => ({
          ingredientId: input.materials[key].id,
          quantity,
          unit,
          sortOrder,
        })),
      },
    },
    select: { id: true },
  });
  return created.id;
}

async function loadContext(db: Db, ownerId: string): Promise<CostContext> {
  const [ingredients, recipes] = await Promise.all([
    db.ingredient.findMany({ where: { ownerId, notes: MARK } }),
    db.recipe.findMany({ where: { ownerId, prepNotes: MARK }, include: { lines: true } }),
  ]);
  return {
    ingredients: new Map(
      ingredients.map((i) => [
        i.id,
        {
          id: i.id,
          name: i.name,
          baseUnit: i.baseUnit,
          purchaseQuantity: Number(i.purchaseQuantity),
          purchaseUnit: i.purchaseUnit,
          purchasePriceCents: i.purchasePriceCents,
        },
      ]),
    ),
    recipes: new Map(
      recipes.map((r) => [
        r.id,
        {
          id: r.id,
          name: r.name,
          yieldQuantity: Number(r.yieldQuantity),
          wastePercent: Number(r.wastePercent),
          labourMinutes: r.labourMinutes,
          labourRateCents: r.labourRateCents,
          overheadCents: r.overheadCents,
          lines: r.lines.map((l) => ({
            id: l.id,
            ingredientId: l.ingredientId,
            componentRecipeId: l.componentRecipeId,
            quantity: Number(l.quantity),
            unit: l.unit,
          })),
        },
      ]),
    ),
  };
}

async function recordBatch(
  db: Db,
  input: {
    ownerId: string;
    standId: string;
    recipeId: string;
    productId: string;
    units: number;
    when: Date;
    code: string;
  },
) {
  const ctx = await loadContext(db, input.ownerId);
  const recipe = ctx.recipes.get(input.recipeId);
  if (!recipe) throw new Error(`recipe missing ${input.recipeId}`);
  const cost = costRecipe(input.recipeId, ctx, 1);
  const product = await db.product.findUniqueOrThrow({
    where: { id: input.productId },
    include: { packagingLines: true },
  });
  const packaging = packagingUses(
    product.packagingLines.map((p) => ({ ...p, quantity: Number(p.quantity) })),
    ctx.ingredients,
    input.units,
  );
  const packagingCents = Math.round(packaging.reduce((sum, p) => sum + p.costCents, 0));
  const total = Math.round(cost.totalCents) + packagingCents;
  const lines = [
    ...[...cost.requirements].map(([ingredientId, quantity]) => {
      const ing = ctx.ingredients.get(ingredientId);
      const perBase = ing ? ingredientCostPerBase(ing) : null;
      return {
        ingredientId,
        ingredientName: ing?.name ?? "Unknown",
        quantity,
        unit: ing?.baseUnit ?? ("EACH" as MeasureUnit),
        costCents: Math.round(quantity * (perBase ?? 0)),
        isPackaging: false,
      };
    }),
    ...packaging.map((p) => ({
      ingredientId: p.ingredientId,
      ingredientName: p.name,
      quantity: p.quantity,
      unit: p.unit,
      costCents: Math.round(p.costCents),
      isPackaging: true,
    })),
  ];
  const unitCost = Math.round(total / input.units);
  await db.$transaction(async (tx) => {
    await tx.productionBatch.create({
      data: {
        ownerId: input.ownerId,
        standId: input.standId,
        recipeId: input.recipeId,
        recipeName: recipe.name,
        productId: input.productId,
        batchCode: input.code,
        batchCount: 1,
        unitsMade: input.units,
        madeAt: input.when,
        createdAt: input.when,
        bestBefore: new Date(input.when.getTime() + 5 * DAY),
        materialCostCents: Math.round(cost.materialCents),
        labourCostCents: Math.round(cost.labourCents),
        overheadCostCents: Math.round(cost.overheadCents),
        packagingCostCents: packagingCents,
        totalCostCents: total,
        unitCostCents: unitCost,
        lines: { create: lines },
      },
    });
    for (const l of lines) {
      await tx.ingredient.update({
        where: { id: l.ingredientId },
        data: { onHandQuantity: { decrement: l.quantity } },
      });
    }
    const p = await tx.product.findUniqueOrThrow({
      where: { id: input.productId },
      select: { stockQuantity: true },
    });
    await tx.product.update({
      where: { id: input.productId },
      data: {
        stockQuantity: p.stockQuantity + input.units,
        costCents: unitCost + (product.packagingCostCents ?? 0),
      },
    });
    await tx.inventoryAdjustment.create({
      data: {
        productId: input.productId,
        ownerId: input.ownerId,
        standId: input.standId,
        changeQuantity: input.units,
        previousQuantity: p.stockQuantity,
        newQuantity: p.stockQuantity + input.units,
        reason: `Production batch ${input.code} ${MARK}`,
        source: "PRODUCTION",
        createdAt: input.when,
      },
    });
  });
}

async function ensureChannels(db: Db, productId: string, standId: string) {
  for (const channelType of ["STAND", "ONLINE"] as const) {
    await db.productChannel.upsert({
      where: { productId_channelType_standId: { productId, channelType, standId } },
      create: { productId, channelType, standId, isEnabled: true },
      update: { isEnabled: true },
    });
  }
}

async function upsertBakeProduct(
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
    preOrderEligible: true,
    isHidden: false,
    isActive: true,
    isArchived: false,
    stockQuantity: 0,
    lowStockThreshold: 4,
  };
  const product = existing
    ? await db.product.update({ where: { id: existing.id }, data, select: { id: true, name: true, slug: true } })
    : await db.product.create({
        data: { ownerId: input.ownerId, standId: input.standId, ...data },
        select: { id: true, name: true, slug: true },
      });
  await ensureChannels(db, product.id, input.standId);
  return product;
}

async function linkRecipe(db: Db, productId: string, recipeId: string, yieldUnitsPerProduct: number) {
  await db.productRecipe.deleteMany({ where: { productId } });
  await db.productRecipe.create({ data: { productId, recipeId, yieldUnitsPerProduct } });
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
              select: { id: true, name: true, slug: true, currency: true },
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
      select: { draftConfig: true, isPublished: true },
    });
    const websiteStand = pickWebsiteStand(stands, storefront?.draftConfig);
    if (websiteStand?.id !== stand.id) {
      console.warn(`Warning: website stand is ${websiteStand?.name ?? "none"}, seeding ${stand.name} anyway`);
    }

    // Reset prior Alexa production demo rows (stock reverse via zeroing materials).
    const oldBatches = await db.productionBatch.findMany({
      where: { standId: stand.id, batchCode: { startsWith: BATCH_PREFIX } },
      select: { id: true },
    });
    if (oldBatches.length) {
      await db.productionBatchLine.deleteMany({
        where: { batchId: { in: oldBatches.map((b) => b.id) } },
      });
      await db.productionBatch.deleteMany({ where: { id: { in: oldBatches.map((b) => b.id) } } });
    }
    await db.inventoryAdjustment.deleteMany({
      where: { standId: stand.id, reason: { contains: MARK } },
    });
    const alexaIngredients = await db.ingredient.findMany({
      where: { ownerId: owner.id, OR: [{ notes: MARK }, { sku: { startsWith: SKU_PREFIX } }] },
      select: { id: true },
    });
    if (alexaIngredients.length) {
      const ids = alexaIngredients.map((i) => i.id);
      await db.ingredientPurchase.deleteMany({ where: { ingredientId: { in: ids } } });
      await db.ingredientCostHistory.deleteMany({ where: { ingredientId: { in: ids } } });
      await db.productPackaging.deleteMany({ where: { ingredientId: { in: ids } } });
    }

    const materials = {} as Record<MatKey, MatRef>;
    for (const key of Object.keys(MATERIALS) as MatKey[]) {
      materials[key] = await upsertMaterial(db, owner.id, key);
    }

    const focacciaRecipeId = await upsertRecipe(db, owner.id, {
      name: "Macclesfield Focaccia",
      description: "Overnight focaccia with rosemary and flaky salt — Alexa demo bake.",
      yieldQuantity: 8,
      yieldLabel: "loaves",
      instructions:
        "Mix flour, water, yeast and salt. Cold-prove overnight. Pan with oil, dimple, top with rosemary and salt flakes. Bake 25 min at 230°C.",
      labourMinutes: 50,
      overheadCents: 350,
      materials,
      lines: [
        ["breadFlour", 2.5, "KG"],
        ["oliveOil", 250, "ML"],
        ["salt", 50, "G"],
        ["yeast", 25, "G"],
        ["rosemary", 40, "G"],
        ["saltFlakes", 30, "G"],
      ],
    });
    const cookieRecipeId = await upsertRecipe(db, owner.id, {
      name: "Macclesfield Choc Chip Cookies",
      description: "Brown-butter choc chip cookies, bagged in sixes.",
      yieldQuantity: 36,
      yieldLabel: "cookies",
      instructions:
        "Cream butter and sugars, beat in eggs and vanilla. Fold in flour, bicarb, salt and chips. Scoop 36, chill, bake 11 min at 180°C. Bag in sixes.",
      labourMinutes: 45,
      overheadCents: 300,
      materials,
      lines: [
        ["plainFlour", 750, "G"],
        ["butter", 500, "G"],
        ["brownSugar", 400, "G"],
        ["casterSugar", 200, "G"],
        ["eggs", 3, "EACH"],
        ["chocChips", 500, "G"],
        ["vanilla", 10, "ML"],
        ["bicarb", 10, "G"],
        ["salt", 5, "G"],
      ],
    });
    const curdRecipeId = await upsertRecipe(db, owner.id, {
      name: "Macclesfield Lemon Curd",
      description: "Sharp lemon curd made with Alexa’s eggs.",
      yieldQuantity: 12,
      yieldLabel: "jars",
      instructions:
        "Whisk eggs, sugar and lemon juice over a double boiler until thick. Whisk in butter. Jar while warm. Chill.",
      labourMinutes: 40,
      overheadCents: 250,
      materials,
      lines: [
        ["eggs", 8, "EACH"],
        ["casterSugar", 400, "G"],
        ["lemons", 6, "EACH"],
        ["butter", 200, "G"],
      ],
    });

    const focaccia = await upsertBakeProduct(db, {
      ownerId: owner.id,
      standId: stand.id,
      currency: stand.currency,
      name: "Rosemary Focaccia",
      slug: "rosemary-focaccia",
      sku: `${SKU_PREFIX}FOCACCIA`,
      description: "Tray-baked focaccia with rosemary and sea salt. Serves 4–6.",
      priceCents: 1050,
    });
    const cookies =
      (await db.product.findFirst({
        where: { standId: stand.id, slug: "6-choc-chip-cookies", isArchived: false },
        select: { id: true, name: true, slug: true },
      })) ??
      (await upsertBakeProduct(db, {
        ownerId: owner.id,
        standId: stand.id,
        currency: stand.currency,
        name: "6 Choc Chip Cookies",
        slug: "6-choc-chip-cookies",
        sku: `${SKU_PREFIX}COOKIES`,
        description: "Chewy dark chocolate chip cookies, bagged in sixes.",
        priceCents: 1200,
      }));
    const curd =
      (await db.product.findFirst({
        where: { standId: stand.id, sku: `${SKU_PREFIX}LEMON-CURD`, isArchived: false },
        select: { id: true, name: true, slug: true },
      })) ??
      (await upsertBakeProduct(db, {
        ownerId: owner.id,
        standId: stand.id,
        currency: stand.currency,
        name: "Jar of Lemon Curd",
        slug: "jar-of-lemon-curd",
        sku: `${SKU_PREFIX}LEMON-CURD`,
        description: "Bright lemon curd made with Alexa’s eggs. 200g jar.",
        priceCents: 900,
      }));
    const dozen = await db.product.findFirst({
      where: { standId: stand.id, slug: "1-x-dozen-eggs", isArchived: false },
      select: { id: true, name: true },
    });

    await linkRecipe(db, focaccia.id, focacciaRecipeId, 1);
    await linkRecipe(db, cookies.id, cookieRecipeId, 6);
    await linkRecipe(db, curd.id, curdRecipeId, 1);

    await db.productPackaging.deleteMany({
      where: { productId: { in: [focaccia.id, cookies.id, curd.id, ...(dozen ? [dozen.id] : [])] } },
    });
    await db.productPackaging.createMany({
      data: [
        { productId: focaccia.id, ingredientId: materials.breadBags.id, quantity: 1, unit: "EACH" },
        { productId: cookies.id, ingredientId: materials.cookieBags.id, quantity: 1, unit: "EACH" },
        { productId: curd.id, ingredientId: materials.jars.id, quantity: 1, unit: "EACH" },
        ...(dozen
          ? [{ productId: dozen.id, ingredientId: materials.eggCartons.id, quantity: 1, unit: "EACH" as MeasureUnit }]
          : []),
      ],
    });

    let batches = 0;
    for (let w = 0; w < WEEKS; w++) {
      const monday = weekStart(WEEKS - w);
      for (const [key, m] of Object.entries(MATERIALS) as [MatKey, MatDef][]) {
        if (!m.buys.includes(w)) continue;
        await purchase(db, materials[key], key, at(monday, 0, 8, 30), `AE-INV-${2000 + w}`);
      }
      await recordBatch(db, {
        ownerId: owner.id,
        standId: stand.id,
        recipeId: focacciaRecipeId,
        productId: focaccia.id,
        units: 8,
        when: at(monday, 4, 5, 30),
        code: `${BATCH_PREFIX}F${w + 1}`,
      });
      batches += 1;
      await recordBatch(db, {
        ownerId: owner.id,
        standId: stand.id,
        recipeId: cookieRecipeId,
        productId: cookies.id,
        units: 6,
        when: at(monday, 4, 7, 0),
        code: `${BATCH_PREFIX}C${w + 1}`,
      });
      batches += 1;
      await recordBatch(db, {
        ownerId: owner.id,
        standId: stand.id,
        recipeId: curdRecipeId,
        productId: curd.id,
        units: 12,
        when: at(monday, 3, 9, 0),
        code: `${BATCH_PREFIX}L${w + 1}`,
      });
      batches += 1;
    }

    console.log(
      JSON.stringify(
        {
          stand: stand.name,
          materials: Object.keys(MATERIALS).length,
          recipes: ["Macclesfield Focaccia", "Macclesfield Choc Chip Cookies", "Macclesfield Lemon Curd"],
          productsLinked: [focaccia.name, cookies.name, curd.name, dozen?.name].filter(Boolean),
          batches,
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
