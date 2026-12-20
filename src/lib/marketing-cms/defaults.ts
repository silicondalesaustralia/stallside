import { APP_NAME, APP_SEO_DESCRIPTION, APP_SEO_TITLE } from "@/lib/constants";

export type MarketingPageDefault = {
  path: string;
  title: string;
  seoTitle: string;
  seoDescription: string;
};

export const SYSTEM_MARKETING_PAGES: MarketingPageDefault[] = [
  { path: "/", title: "Home", seoTitle: APP_SEO_TITLE, seoDescription: APP_SEO_DESCRIPTION },
  {
    path: "/about",
    title: "About",
    seoTitle: "About",
    seoDescription:
      "It started with a kid, some chooks, and a roadside table. Vendl began about 500 metres from our front door.",
  },
  {
    path: "/sell",
    title: "Sell",
    seoTitle: "Sell What You Make Online — Tools for Makers | Vendl",
    seoDescription:
      "Make products from ingredients, materials or parts? Explore Vendl for 120 maker businesses, with tools for selling, costing, orders and marketing.",
  },
  {
    path: "/features",
    title: "Features",
    seoTitle: "Product Features",
    seoDescription:
      "Explore Vendl product features — online shop, pre-orders, stall checkout, costing, email, social and more.",
  },
  {
    path: "/contact",
    title: "Contact",
    seoTitle: "Contact",
    seoDescription: `Contact ${APP_NAME} with questions about QR checkout for farm stands, pricing, or your account.`,
  },
  {
    path: "/privacy",
    title: "Privacy",
    seoTitle: "Privacy",
    seoDescription: `Privacy policy for ${APP_NAME}. How we handle account, stand, and payment-related data under Australian privacy principles.`,
  },
  {
    path: "/terms",
    title: "Terms",
    seoTitle: "Terms",
    seoDescription: `Terms of use for ${APP_NAME}. SaaS agreement for stall owners, governed by South Australian and Australian law.`,
  },
  {
    path: "/dmca",
    title: "DMCA",
    seoTitle: "DMCA / Copyright",
    seoDescription: `Copyright and DMCA notice process for ${APP_NAME}, including our designated agent.`,
  },
  {
    path: "/changelog",
    title: "Changelog",
    seoTitle: "Changelog",
    seoDescription: `What is new in ${APP_NAME} — customer-facing releases, not every commit.`,
  },
  {
    path: "/testimonials-and-gallery",
    title: "Testimonials and gallery",
    seoTitle: "Testimonials & gallery",
    seoDescription: `Real roadside stands running ${APP_NAME}, and what their owners say about setting up and selling.`,
  },
  {
    path: "/featured-on",
    title: "Featured on",
    seoTitle: "Featured on",
    seoDescription: `Places where ${APP_NAME} has been listed and featured.`,
  },
  {
    path: "/guides",
    title: "Guides",
    seoTitle: "Guides",
    seoDescription:
      "Practical guides for home producers, farm stands and small online sellers: payments, pre-orders, inventory, marketing and selling online.",
  },
  {
    path: "/farms-stand-news",
    title: "Farm Stand News",
    seoTitle: "Farm Stand News",
    seoDescription: "News, guides, and updates for farm stand and honesty stall owners from Vendl.",
  },
  {
    path: "/authors",
    title: "Authors",
    seoTitle: "Authors",
    seoDescription:
      "The people who research, write and review Vendl's guides and news for home producers and small sellers.",
  },
  {
    path: "/editorial-policy",
    title: "Editorial policy",
    seoTitle: "Editorial policy",
    seoDescription:
      "How Vendl chooses, researches, fact-checks, reviews and updates its guides and news for home producers and small sellers.",
  },
  {
    path: "/stall",
    title: "Stall",
    seoTitle: "Unattended stall checkout",
    seoDescription:
      "Leave goods out. Buyers scan a QR, pay cash, PayID or card, and take. Instant sale alerts. Your shop is included - no website needed.",
  },
  {
    path: "/pre-orders",
    title: "Pre-orders",
    seoTitle: "Pre-orders - shop included, no website needed",
    seoDescription:
      "Take pre-orders in a minute. Deposits, order windows, make lists. Your shop is included - no website needed.",
  },
  {
    path: "/sell-food-from-home",
    title: "Sell food from home",
    seoTitle: "Sell food from home in Australia",
    seoDescription:
      "State and territory rules for home-based food businesses in Australia: who to notify, how to start, and where you can sell.",
  },
  {
    path: "/cottage-food-laws",
    title: "Cottage food laws",
    seoTitle: "Cottage food laws in the United States",
    seoDescription:
      "State cottage food laws for selling homemade food: sales caps, approved foods, labelling, and who regulates home kitchen sales.",
  },
];

export const DEFAULT_ROBOTS_ALLOW = ["/"];
export const DEFAULT_ROBOTS_DISALLOW = [
  "/dashboard",
  "/admin",
  "/api",
  "/login",
  "/onboarding",
  "/checkout",
  "/s/*/cart",
  "/studio-preview",
  "/craft-preview",
  "/puck-preview",
  "/*?draft=1",
];

export const LOCKED_ROBOTS_DISALLOW = ["/admin", "/dashboard", "/api", "/login"] as const;

export const HTML_OVERRIDE_PATHS = new Set(["/about", "/privacy", "/terms", "/dmca"]);
