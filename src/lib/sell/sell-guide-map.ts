import { NEW_SELL_TO_GUIDE_SLUGS } from "./sell-guide-map-new";

/** Explicit /sell slug → live /guides slugs. Unpublished guides are skipped at render. */
export const SELL_TO_GUIDE_SLUGS: Record<string, readonly string[]> = {
  soap: ["starting-soap-business", "price-handmade-soap"],
  "3d-printed-products": ["price-3d-printed-items"],
  cakes: ["sell-cakes-from-home-licence", "custom-order-deposits-pickup"],
  cupcakes: ["how-to-price-cupcakes", "custom-order-deposits-pickup"],
  "dog-treats": ["start-dog-treat-business"],
  crochet: ["price-crochet-items"],
  "spice-blends": ["sell-spice-blends-from-home"],
  chocolates: ["start-home-chocolate-business"],
  candy: ["start-candy-business-home"],
  "handmade-jewelry": ["price-handmade-jewellery", "website-builder-jewellery-makers"],
  candles: ["calculate-candle-price", "track-raw-materials-batch-costs"],
  "baked-goods": ["christmas-bake-pre-orders", "weekly-produce-bake-box-subscriptions"],
  cookies: ["christmas-bake-pre-orders", "how-to-price-cupcakes"],
  jam: ["selling-homemade-food-first-order-checklist"],
  sourdough: ["christmas-bake-pre-orders", "selling-homemade-food-first-order-checklist"],
  ...NEW_SELL_TO_GUIDE_SLUGS,
};

/** Guide slug → /sell slug. Empty string means the /sell hub. */
export const GUIDE_TO_SELL_SLUG: Record<string, string> = {
  "starting-soap-business": "soap",
  "price-handmade-soap": "soap",
  "price-3d-printed-items": "3d-printed-products",
  "sell-cakes-from-home-licence": "cakes",
  "custom-order-deposits-pickup": "cakes",
  "how-to-price-cupcakes": "cupcakes",
  "start-dog-treat-business": "dog-treats",
  "price-crochet-items": "crochet",
  "sell-spice-blends-from-home": "spice-blends",
  "start-home-chocolate-business": "chocolates",
  "start-candy-business-home": "candy",
  "price-handmade-jewellery": "handmade-jewelry",
  "website-builder-jewellery-makers": "handmade-jewelry",
  "calculate-candle-price": "candles",
  "track-raw-materials-batch-costs": "candles",
  "christmas-bake-pre-orders": "baked-goods",
  "weekly-produce-bake-box-subscriptions": "baked-goods",
  "selling-homemade-food-first-order-checklist": "",
  "recipe-cost-product-profit": "",
};

export const HOME_SELL_NICHES = [
  "cakes",
  "baked-goods",
  "sourdough",
  "cookies",
  "soap",
  "candles",
  "jam",
  "dog-treats",
  "3d-printed-products",
  "polymer-clay-jewelry",
] as const;
