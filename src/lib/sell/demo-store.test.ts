import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { getDemoStore } from "./demo-store";
import { getPublishedMarkets } from "./markets";

const CANDLE_NAMES = ["Forest Amber", "Vanilla Grove", "Cedar & Fig"];

describe("sell demo stores", () => {
  it("gives every market three category-matched products", () => {
    const markets = getPublishedMarkets();
    assert.equal(markets.length, 170);
    for (const market of markets) {
      const store = getDemoStore(market.slug);
      assert.equal(store.products.length, 3, market.slug);
      const names = store.products.map((product) => product.name);
      assert.equal(new Set(names).size, 3, market.slug);
      if (market.slug !== "candles") {
        for (const candle of CANDLE_NAMES) {
          assert.equal(names.includes(candle), false, `${market.slug} ${candle}`);
        }
      }
      for (const product of store.products) {
        assert.ok(product.price > 0, `${market.slug} ${product.name}`);
      }
    }
  });
});
