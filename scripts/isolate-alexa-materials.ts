/**
 * Hide Green Valley [mock-seed] materials/recipes on an owner so Alexa’s
 * tutorial Materials list only shows Alexa (+ any newly scanned) rows.
 *
 * Materials are owner-scoped (not per stand). This script deactivates — or with
 * --delete, removes — non-Alexa production seed without touching stands/products.
 *
 *   npx jiti scripts/isolate-alexa-materials.ts
 *   npx jiti scripts/isolate-alexa-materials.ts --yes
 *   npx jiti scripts/isolate-alexa-materials.ts --delete --yes
 *   npx jiti scripts/isolate-alexa-materials.ts --email=other@example.com --yes
 */
import "dotenv/config";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client";

const GV_MARK = "[mock-seed]";
const ALEXA_MARK = "[alexa-demo]";
const ALEXA_SKU = "MOCK-AE-";
const DEFAULT_EMAIL = "jono@silicondales.com";

function flag(name: string): boolean {
  return process.argv.includes(name);
}

function argValue(name: string): string | null {
  const eq = process.argv.find((a) => a.startsWith(`${name}=`));
  if (eq) return eq.slice(name.length + 1).trim() || null;
  const idx = process.argv.indexOf(name);
  if (idx < 0) return null;
  return process.argv[idx + 1]?.trim() || null;
}

function isAlexaIngredient(row: { notes: string | null; sku: string | null }): boolean {
  return row.notes === ALEXA_MARK || (row.sku ?? "").startsWith(ALEXA_SKU);
}

async function main() {
  const email = argValue("--email") ?? DEFAULT_EMAIL;
  const doDelete = flag("--delete");
  const yes = flag("--yes");

  const db = new PrismaClient({
    adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL! }),
  });

  try {
    const user = await db.user.findFirst({
      where: { email },
      include: { owner: { include: { stands: { select: { name: true, slug: true } } } } },
    });
    if (!user?.owner) throw new Error(`No owner for ${email}`);
    const ownerId = user.owner.id;
    console.log(`Owner ${email} · stands: ${user.owner.stands.map((s) => s.name).join(", ")}`);

    const ingredients = await db.ingredient.findMany({
      where: { ownerId },
      select: { id: true, name: true, sku: true, notes: true, isActive: true },
      orderBy: { name: "asc" },
    });
    const recipes = await db.recipe.findMany({
      where: { ownerId },
      select: { id: true, name: true, prepNotes: true, isActive: true },
      orderBy: { name: "asc" },
    });

    const alexaIngredients = ingredients.filter(isAlexaIngredient);
    /** Everything that is not Alexa demo — Green Valley [mock-seed] plus orphans that steal invoice matches. */
    const clearIngredients = ingredients.filter((i) => !isAlexaIngredient(i));
    const mockSeedIngredients = clearIngredients.filter((i) => i.notes === GV_MARK);
    const orphanIngredients = clearIngredients.filter((i) => i.notes !== GV_MARK);

    const alexaRecipes = recipes.filter((r) => r.prepNotes === ALEXA_MARK);
    const clearRecipes = recipes.filter((r) => r.prepNotes !== ALEXA_MARK);
    const mockSeedRecipes = clearRecipes.filter((r) => r.prepNotes === GV_MARK);
    const orphanRecipes = clearRecipes.filter((r) => r.prepNotes !== GV_MARK);

    console.log("\nBefore:");
    console.log(
      `  materials total=${ingredients.length}  alexa=${alexaIngredients.length}  clear=${clearIngredients.length} (mock-seed=${mockSeedIngredients.length}, orphan=${orphanIngredients.length})`,
    );
    console.log(
      `  recipes   total=${recipes.length}  alexa=${alexaRecipes.length}  clear=${clearRecipes.length} (mock-seed=${mockSeedRecipes.length}, orphan=${orphanRecipes.length})`,
    );
    if (clearIngredients.length) {
      console.log("\n  materials to clear:");
      for (const i of clearIngredients) {
        const tag = i.notes === GV_MARK ? "mock-seed" : `orphan notes=${i.notes ?? "—"} sku=${i.sku ?? "—"}`;
        console.log(`    - ${i.name} [${tag}]${i.isActive ? "" : " (archived)"}`);
      }
    }
    if (clearRecipes.length) {
      console.log("\n  recipes to clear:");
      for (const r of clearRecipes) {
        console.log(`    - ${r.name} [${r.prepNotes ?? "—"}]${r.isActive ? "" : " (archived)"}`);
      }
    }

    if (clearIngredients.length === 0 && clearRecipes.length === 0) {
      console.log("\nNothing to clear.");
      return;
    }

    if (!yes) {
      console.log(`\nDry run. Re-run with --yes${doDelete ? " --delete" : ""} to apply (${doDelete ? "delete" : "deactivate"}).`);
      return;
    }

    const clearIngredientIds = clearIngredients.map((i) => i.id);
    const clearRecipeIds = clearRecipes.map((r) => r.id);

    await db.$transaction(async (tx) => {
      if (clearRecipeIds.length) {
        await tx.productRecipe.deleteMany({ where: { recipeId: { in: clearRecipeIds } } });
        // Drop lines that use these recipes as components, then the recipes themselves.
        await tx.recipeIngredient.deleteMany({ where: { componentRecipeId: { in: clearRecipeIds } } });
        await tx.recipeIngredient.deleteMany({ where: { recipeId: { in: clearRecipeIds } } });
        if (doDelete) {
          await tx.recipe.deleteMany({ where: { id: { in: clearRecipeIds } } });
        } else {
          await tx.recipe.updateMany({ where: { id: { in: clearRecipeIds } }, data: { isActive: false } });
        }
      }

      if (clearIngredientIds.length) {
        await tx.productPackaging.deleteMany({ where: { ingredientId: { in: clearIngredientIds } } });
        await tx.recipeIngredient.deleteMany({ where: { ingredientId: { in: clearIngredientIds } } });
        if (doDelete) {
          await tx.ingredientPurchase.deleteMany({ where: { ingredientId: { in: clearIngredientIds } } });
          await tx.ingredientCostHistory.deleteMany({ where: { ingredientId: { in: clearIngredientIds } } });
          // Batch lines SetNull on ingredient delete; clear pointer first for clarity.
          await tx.productionBatchLine.updateMany({
            where: { ingredientId: { in: clearIngredientIds } },
            data: { ingredientId: null },
          });
          await tx.ingredient.deleteMany({ where: { id: { in: clearIngredientIds } } });
        } else {
          await tx.ingredient.updateMany({
            where: { id: { in: clearIngredientIds } },
            data: { isActive: false },
          });
        }
      }
    });

    const after = await db.ingredient.findMany({
      where: { ownerId, isActive: true },
      select: { name: true, sku: true, notes: true },
      orderBy: { name: "asc" },
    });
    console.log(`\nDone (${doDelete ? "deleted" : "deactivated"}). Active materials now ${after.length}:`);
    for (const i of after) console.log(`  - ${i.name}`);
  } finally {
    await db.$disconnect();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
