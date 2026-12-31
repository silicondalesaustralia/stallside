import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { unitCost, sumScopedInputs } from "./calculator";
import { getMarket, getPublishedMarkets } from "./markets";
import { getNewCalculator, getNewDemoStore, isNewMarket } from "./new-markets";
import { SELL_TO_GUIDE_SLUGS } from "./sell-guide-map";
import marketsNew from "./markets-new.json";
import newCopy from "./new-market-copy.json";

describe("new sell markets", () => {
  it("adds 50 unique published pages with labour, unique copy and demo products", () => {
    assert.equal(marketsNew.length, 50);
    const markets = getPublishedMarkets();
    assert.equal(markets.length, 170);
    const existing = new Set(
      markets.filter((m) => !isNewMarket(m.slug)).map((m) => m.slug),
    );
    assert.equal(existing.size, 120);

    for (const seed of marketsNew as Array<{ slug: string }>) {
      const market = getMarket(seed.slug);
      assert.ok(market, seed.slug);
      assert.equal(market?.status, "published");
      assert.ok((market?.hero.heading.length ?? 0) > 20, seed.slug);
      assert.ok((market?.operations.steps.length ?? 0) >= 4, seed.slug);
      assert.ok((market?.operations.steps.length ?? 0) <= 6, seed.slug);
      assert.ok((market?.faqs.length ?? 0) >= 5, seed.slug);
      assert.match(
        market?.faqs.at(-1)?.answer ?? "",
        /2\.5% Vendl fee/,
        seed.slug,
      );
      const calc = getNewCalculator(seed.slug);
      assert.ok(calc, seed.slug);
      assert.ok(
        market?.calculator.inputs.some((input) => /labour/i.test(input.label)),
        seed.slug,
      );
      const batch = sumScopedInputs(market!.calculator.inputs, "batch");
      const packaging = sumScopedInputs(market!.calculator.inputs, "unit");
      const cost = unitCost(batch, market!.calculator.saleableYield, packaging);
      assert.ok(calc!.examplePrice > cost, `${seed.slug} ${calc!.examplePrice} ${cost}`);
      const store = getNewDemoStore(seed.slug);
      assert.equal(store?.products.length, 3, seed.slug);
      assert.equal(
        store?.products.some((p) => p.name === "Forest Amber"),
        false,
        seed.slug,
      );
    }
  });

  it("keeps original pages on PR 1 realistic calculator figures", () => {
    const bread = getMarket("bread");
    assert.ok(bread);
    assert.equal(isNewMarket("bread"), false);
    assert.equal(bread?.calculator.inputs[0]?.label, "Ingredients");
    assert.equal(bread?.calculator.inputs[0]?.value, 10);
    assert.equal(bread?.calculator.examplePrice, 8);
    assert.equal(bread?.calculator.saleableYield, 10);
    assert.equal(bread?.calculator.saleUnitPlural, "loaves");
  });

  it("uses title-case SEO titles, guide links, and sane related pages", () => {
    const verifiedGuides = new Set([
      "best-website-builder-florist",
      "selling-homemade-food-first-order-checklist",
      "recipe-cost-product-profit",
      "weekly-produce-bake-box-subscriptions",
      "start-dog-treat-business",
      "starting-soap-business",
      "track-raw-materials-batch-costs",
      "etsy-or-own-website",
      "etsy-alternatives-for-handmade-sellers",
      "price-crochet-items",
      "custom-order-deposits-pickup",
    ]);
    for (const seed of marketsNew as Array<{
      slug: string;
      relatedSlugs: string[];
    }>) {
      const market = getMarket(seed.slug);
      assert.ok(market, seed.slug);
      assert.match(
        market!.seo.title,
        /^Sell (?:[A-Z0-9][\w'/-]*(?: [A-Z0-9][\w'/-]*)*) Online — Tools for Makers$/,
        market!.seo.title,
      );
      const guides = SELL_TO_GUIDE_SLUGS[seed.slug] ?? [];
      assert.ok(guides.length > 0, `${seed.slug} missing guide links`);
      for (const guide of guides) {
        assert.ok(verifiedGuides.has(guide), `${seed.slug} -> ${guide}`);
      }
      assert.equal(seed.relatedSlugs.includes("cut-flowers") && seed.slug === "handmade-journals", false);
      assert.equal(seed.relatedSlugs.includes(seed.slug), false, seed.slug);
    }
    const journals = getMarket("handmade-journals");
    assert.deepEqual(journals?.relatedSlugs, ["notebooks", "zines", "calligraphy"]);
    const eggs = getNewCalculator("farm-eggs");
    assert.equal(
      eggs?.batchLines.some((line) => /carton/i.test(line.label)),
      false,
    );
    assert.match(eggs?.packagingLabel ?? "", /carton/i);
    const copyBlob = JSON.stringify(newCopy);
    assert.equal(copyBlob.includes("paddock"), false);
  });
});
