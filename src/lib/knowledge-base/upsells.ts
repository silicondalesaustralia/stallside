import type { KnowledgeArticle } from "./types";

export const upsellArticles: KnowledgeArticle[] = [
  {
    slug: "upsells",
    title: "Cart upsells and pre-order add-ons",
    summary:
      "Offer one extra item in shop carts, or a page-level add-on on a pre-order page.",
    keywords: ["upsell", "add-on", "cross sell", "offer", "cart"],
    related: ["first-order-discount", "discount-codes", "pre-order-pages", "volume-prices"],
    ctas: [{ label: "Upsells & offers", href: "/dashboard/upsells" }],
    steps: [
      "Open Upsells & offers from the sidebar (Marketing).",
      "Under Stall cart upsell, pick a Product to offer and an optional Special upsell price, then tap Save upsells. That is your business default for take-now carts.",
      "Optional: tap + New upsell to add a scoped cart upsell for everywhere, certain categories, or certain products. Those appear in Cart upsells above the business default.",
      "To offer something different with a particular product, open that product and set Cart upsell (take-now) after Add-on options and Variants. It overrides the business default.",
      "Shoppers see the cart upsell offer in their cart and can tap Add to cart.",
      "To change the upsell headline, button label, photo, strikethrough price, sale badge or layout, open Website → Cart & checkout (or Site Wide → Shop → Cart upsell).",
      "For pre-orders, edit a pre-order page and fill in Pre-order add-on (name, price and optional percent or amount off). It uses the same collection day and payment settings as the page.",
      "Under Scarcity, tick Show “Only N left” when stock is low to nudge shoppers.",
    ],
    tips: [
      "The upsell is hidden when the offered product is sold out or already in the cart.",
      "Products marked Available for pre-order pages can't have their own cart upsell.",
      "To offer something only as an upsell, open that product and tap Hide from shop. It stays buyable in the cart offer.",
      "A special upsell price below the product's normal price shows as a strikethrough with the site Sale badge (unless you turn those off in Studio).",
    ],
  },
  {
    slug: "first-order-discount",
    title: "First-order discount",
    summary: "Give new customers a percent or dollar discount on their first order.",
    keywords: ["discount", "coupon", "new customer", "welcome", "promo", "percent off"],
    related: ["upsells", "discount-codes", "qr-signs", "volume-prices"],
    ctas: [{ label: "Upsells & offers", href: "/dashboard/upsells" }],
    steps: [
      "Open Upsells & offers from the sidebar (Marketing).",
      "Under First-order discount, tick Enable first-order discount.",
      "Set Percent off (for example 10), or a fixed amount instead. A fixed amount wins over the percent if you set both.",
      "Tap Save upsells.",
      "At checkout, Vendl checks the shopper's email. If they've never had a paid order at this business, the discount applies.",
      "Tick First-order offer on your QR sign to print First time? Get X off.",
    ],
    tips: ["The discount doesn't apply when the cart uses a volume price."],
  },
  {
    slug: "discount-codes",
    title: "Discount codes and automatic discounts",
    summary:
      "Create a code shoppers type at checkout, or an automatic discount that applies when the cart reaches a minimum spend.",
    keywords: ["discount", "coupon", "code", "promo", "automatic", "minimum spend", "threshold"],
    related: ["first-order-discount", "upsells", "volume-prices"],
    ctas: [{ label: "Discounts", href: "/dashboard/discounts" }],
    steps: [
      "Open Discounts from the sidebar (Marketing). Vendl Pro is required.",
      "Tap + New discount.",
      "Choose How shoppers get it: Discount code (they type it) or Automatic (applies when the cart hits a minimum spend).",
      "Set what they get (percent off, fixed amount, or free shipping), the minimum spend, and who it applies to.",
      "For automatic discounts, the minimum spend is required — for example $50 before 10% off applies on its own.",
      "Tap Save discount. Shoppers see codes in a box on the cart, or the automatic offer when their cart qualifies.",
    ],
    tips: [
      "If a shopper qualifies for more than one offer (code, automatic, or first-order), they get whichever saves more.",
      "You can turn a discount on for the online store, the stall checkout, or both.",
    ],
  },
];
