import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { SELL_CATEGORIES } from "./categories";
import {
  getMarketsByCategory,
  getPublishedMarkets,
  searchMarkets,
} from "./markets";

describe("sell hub coverage", () => {
  it("lists every published /sell slug in a hub category", () => {
    const published = getPublishedMarkets();
    assert.equal(published.length, 170);
    const linked = new Set(
      SELL_CATEGORIES.flatMap((category) =>
        getMarketsByCategory(category.id).map((market) => market.slug),
      ),
    );
    assert.equal(linked.size, published.length);
    for (const market of published) {
      assert.ok(linked.has(market.slug), market.slug);
      assert.ok(
        SELL_CATEGORIES.some((category) => category.id === market.categoryId),
        `${market.slug} category ${market.categoryId}`,
      );
    }
  });

  it("lets hub search find every published slug by label", () => {
    for (const market of getPublishedMarkets()) {
      const hits = searchMarkets(market.label);
      assert.ok(
        hits.some((hit) => hit.slug === market.slug),
        market.slug,
      );
    }
  });
});
