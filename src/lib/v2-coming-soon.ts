export type V2Section = {
  heading: string;
  tag: string;
  items: readonly string[];
};

export const V2_SECTIONS: readonly V2Section[] = [
  {
    heading: "Pages & Posts",
    tag: "Content",
    items: [
      "Product categories to organise your catalogue",
      "Products, pre-order pages & subscriptions",
      "Custom website pages",
      "Built-in blog with blog categories & posts",
    ],
  },
  {
    heading: "Marketing & Social Kit",
    tag: "Marketing",
    items: [
      "Social Kit: connect Facebook, Instagram, TikTok, Pinterest, YouTube & X",
      "Brand kit, reusable image library, weekly planner & scheduled posts",
      "Video clipping with captions & AI post drafting",
      "Upsells & offers, discounts, customer reviews & product feeds",
      "Communications: email campaigns, newsletters & abandoned cart flows",
    ],
  },
  {
    heading: "Website & Domains",
    tag: "Website",
    items: [
      "Web Studio visual website builder, templates & branding",
      "Buy or connect your own custom domain",
      "URL redirects",
      "Tags & pixels for analytics and ad tracking",
    ],
  },
  {
    heading: "Production & Costing",
    tag: "Production",
    items: [
      "Batches: plan & track production runs",
      "Materials & ingredient inventory",
      "Recipes & unit costing / pricing tools",
      "Profit & loss reporting",
    ],
  },
  {
    heading: "Operations & Farmstand",
    tag: "Operations",
    items: [
      "Dedicated Farmstand & QR codes studio",
      "Inventory tracking, shipping rates & suppliers",
      "Pick Ups & Delivery management",
      "Unified calendar with two-way Google Calendar sync",
      "Data management & imports (Shopify, Wix, WooCommerce, Squarespace, Square)",
    ],
  },
  {
    heading: "Settings, Connectors & Analytics",
    tag: "Platform",
    items: [
      "Business details, tax settings & referrals program",
      "Payments: Stripe, Square & PayPal",
      "Connectors for third-party integrations",
      "Stitchstack Analytics built right into the dashboard",
      "Redesigned sidebar, notifications & updated Guides",
    ],
  },
];

export const V2_SKOOL_HIGHLIGHTS: readonly string[] = [
  "Practical lessons on store setup, social media, email, SEO, paid ads & pricing",
  "A community of makers & producers asking questions and sharing what works",
  "Direct access to Jono & Jono to help shape what we build next",
];
