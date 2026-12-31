import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { unitCost, sumScopedInputs } from "./calculator";
import { getMarket, getPublishedMarkets } from "./markets";
import { getNewCalculator, getNewDemoStore, isNewMarket } from "./new-markets";
import marketsNew from "./markets-new.json";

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
    assert.equal(bread?.calculator.inputs[0]?.label, "Flour");
    assert.equal(bread?.calculator.inputs[0]?.value, 10);
    assert.equal(bread?.calculator.examplePrice, 10);
    assert.equal(bread?.calculator.saleUnitPlural, "loaves");
  });
});
