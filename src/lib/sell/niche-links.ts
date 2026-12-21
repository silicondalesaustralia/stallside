export const HOME_SELL_NICHES = [
  { href: "/sell/cakes", label: "Cakes" },
  { href: "/sell/candles", label: "Candles" },
  { href: "/sell/soap", label: "Soap" },
  { href: "/sell/spice-blends", label: "Spice blends" },
  { href: "/sell/3d-printed-products", label: "3D printed products" },
  { href: "/sell/dog-treats", label: "Dog treats" },
  { href: "/sell/cookies", label: "Cookies" },
  { href: "/sell/handmade-jewelry", label: "Handmade jewellery" },
] as const;

export const FOOTER_SELL_NICHES = [
  { href: "/sell/cakes", label: "Sell cakes" },
  { href: "/sell/candles", label: "Sell candles" },
  { href: "/sell/soap", label: "Sell soap" },
  { href: "/sell/cookies", label: "Sell cookies" },
  { href: "/sell/dog-treats", label: "Sell dog treats" },
  { href: "/sell/3d-printed-products", label: "Sell 3D printed products" },
  { href: "/sell", label: "All maker businesses" },
] as const;

type GuideLink = { href: string; label: string };

const GUIDES_BY_NICHE: Record<string, GuideLink[]> = {
  "3d-printed-products": [
    { href: "/guides/price-3d-printed-items", label: "How to price 3D printed items" },
  ],
  cupcakes: [{ href: "/guides/how-to-price-cupcakes", label: "How to price cupcakes" }],
  cakes: [
    { href: "/guides/sell-cakes-from-home-licence", label: "Selling cakes from home" },
  ],
  "dog-treats": [
    { href: "/guides/start-dog-treat-business", label: "How to start a dog treat business" },
  ],
  chocolates: [
    { href: "/guides/start-home-chocolate-business", label: "Starting a home chocolate business" },
  ],
  candy: [{ href: "/guides/start-candy-business-home", label: "Starting a candy business from home" }],
  soap: [{ href: "/guides/starting-soap-business", label: "Starting a soap business" }],
  crochet: [{ href: "/guides/price-crochet-items", label: "How to price crochet items" }],
  "handmade-jewelry": [
    { href: "/guides/website-builder-jewellery-makers", label: "A website for jewellery makers" },
  ],
  "baked-goods": [
    { href: "/guides/christmas-bake-pre-orders", label: "Christmas bake pre-orders" },
    {
      href: "/guides/selling-homemade-food-first-order-checklist",
      label: "First-order checklist for homemade food",
    },
  ],
  "prepared-meals": [
    { href: "/guides/home-food-business-victoria", label: "Home food business rules in Victoria" },
    {
      href: "/guides/qld-home-food-product-licence-checklist",
      label: "Queensland home food product checklist",
    },
  ],
};

const NICHES_BY_GUIDE: Record<string, { href: string; label: string }> = {
  "price-3d-printed-items": {
    href: "/sell/3d-printed-products",
    label: "selling 3D printed products online with Vendl",
  },
  "how-to-price-cupcakes": {
    href: "/sell/cupcakes",
    label: "selling cupcakes online with Vendl",
  },
  "sell-cakes-from-home-licence": {
    href: "/sell/cakes",
    label: "selling cakes online with Vendl",
  },
  "start-dog-treat-business": {
    href: "/sell/dog-treats",
    label: "selling dog treats online with Vendl",
  },
  "start-home-chocolate-business": {
    href: "/sell/chocolates",
    label: "selling chocolates online with Vendl",
  },
  "start-candy-business-home": {
    href: "/sell/candy",
    label: "selling candy online with Vendl",
  },
  "starting-soap-business": {
    href: "/sell/soap",
    label: "selling soap online with Vendl",
  },
  "price-crochet-items": {
    href: "/sell/crochet",
    label: "selling crochet online with Vendl",
  },
  "website-builder-jewellery-makers": {
    href: "/sell/handmade-jewelry",
    label: "selling handmade jewellery online with Vendl",
  },
  "christmas-bake-pre-orders": {
    href: "/sell/baked-goods",
    label: "selling baked goods online with Vendl",
  },
  "selling-homemade-food-first-order-checklist": {
    href: "/sell/baked-goods",
    label: "selling baked goods online with Vendl",
  },
  "home-food-business-victoria": {
    href: "/sell/prepared-meals",
    label: "selling prepared meals online with Vendl",
  },
  "qld-home-food-product-licence-checklist": {
    href: "/sell/baked-goods",
    label: "selling baked goods online with Vendl",
  },
};

export function guidesForNiche(slug: string): GuideLink[] {
  return GUIDES_BY_NICHE[slug] ?? [];
}

export function nicheForGuide(slug: string): { href: string; label: string } | null {
  return NICHES_BY_GUIDE[slug] ?? null;
}
