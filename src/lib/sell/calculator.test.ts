import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { contribution, contributionRate, unitCost } from "./calculator";
import { getCalculatorExample } from "./calculator-examples";
import { getPublishedMarkets } from "./markets";
import { sumScopedInputs } from "./calculator";

const NON_COST_LABEL =
  /\b(yield|saleable volume|saleable jars|batch yield|batter yield|filled weight|usable grams|failed units)\b/i;

describe("sell calculator", () => {
  it("matches the bread example figures", () => {
    const example = getCalculatorExample("bread");
    const batch = example.batchLines.reduce((sum, line) => sum + line.value, 0);
    const cost = unitCost(batch, example.saleableYield, example.packagingPerUnit);
    assert.equal(example.saleableYield, 10);
    assert.equal(batch + example.packagingPerUnit * example.saleableYield, 48);
    assert.equal(cost, 4.8);
    const contrib = contribution(example.examplePrice, cost);
    assert.equal(contrib, 3.2);
    assert.equal(contributionRate(example.examplePrice, contrib), 40);
  });

  it("matches candy, slime, muffins and polymer-clay jewellery examples", () => {
    const candy = getCalculatorExample("candy");
    const candyBatch = candy.batchLines.reduce((sum, line) => sum + line.value, 0);
    assert.equal(candy.saleableYield, 10);
    assert.equal(candyBatch + candy.packagingPerUnit * candy.saleableYield, 55);
    assert.equal(
      unitCost(candyBatch, candy.saleableYield, candy.packagingPerUnit),
      5.5,
    );
    const expected: Record<string, number> = {
      slime: 4.48,
      muffins: 8.37,
      "polymer-clay-jewelry": 7.6,
    };
    for (const [slug, cost] of Object.entries(expected)) {
      const example = getCalculatorExample(slug);
      const batch = example.batchLines.reduce((sum, line) => sum + line.value, 0);
      assert.equal(
        unitCost(batch, example.saleableYield, example.packagingPerUnit),
        cost,
        slug,
      );
    }
  });

  it("rounds half-cent unit costs away from zero", () => {
    assert.equal(unitCost(43.5, 12, 0.85), 4.48);
  });

  it("rejects non-positive yield", () => {
    assert.throws(() => unitCost(10, 0, 1), /greater than zero/i);
  });
});

describe("sell calculator examples", () => {
  it("gives every published market labour, separated yield, and selling price above cost", () => {
    const markets = getPublishedMarkets();
    assert.equal(markets.length, 170);
    for (const market of markets) {
      const labels = market.calculator.inputs.map((input) => input.label);
      assert.ok(
        labels.some((label) => /labour/i.test(label)),
        `${market.slug} missing labour`,
      );
      for (const label of labels) {
        assert.equal(
          NON_COST_LABEL.test(label),
          false,
          `${market.slug} treats non-cost label as dollars: ${label}`,
        );
      }
      assert.ok(market.calculator.saleableYield >= 1, market.slug);
      assert.equal(
        ["loafs", "boxs", "pouchs", "leashs"].includes(
          market.calculator.saleUnitPlural,
        ),
        false,
        market.slug,
      );
      const batch = sumScopedInputs(market.calculator.inputs, "batch");
      const packaging = sumScopedInputs(market.calculator.inputs, "unit");
      const cost = unitCost(batch, market.calculator.saleableYield, packaging);
      assert.ok(
        market.calculator.examplePrice > cost,
        `${market.slug} price ${market.calculator.examplePrice} <= cost ${cost}`,
      );
      assert.equal(
        /saleable .+ s$/i.test(`Saleable ${market.calculator.saleUnitPlural}`),
        false,
        market.slug,
      );
    }
  });
});
