/**
 * Curated customer-facing release notes. Edit by hand — do not auto-publish
 * from git. Optional drafts: `npx tsx scripts/suggest-changelog-draft.ts`.
 */

export type ChangelogEntry = {
  /** ISO date (YYYY-MM-DD) shown on /changelog */
  date: string;
  title: string;
  bullets: readonly string[];
};

/** Newest first. One short bullet per change: what it does for the seller. */
export const CHANGELOG_ENTRIES: readonly ChangelogEntry[] = [
  {
    date: "2026-12-18",
    title: "Version 2",
    bullets: [
      "Web Studio (Pro): build a full website, then publish when you are ready — your farmstand shop link keeps working until you publish.",
      "Production costing & pricing (Pro): see what each product costs to make and set clearer margins.",
      "Pre-orders and subscriptions: sell ahead of a bake or harvest, or offer regular boxes (Free and Pro).",
      "Calendar (Pro): pick-ups, pre-orders and posts in one place, with optional Google Calendar sync.",
      "PayPal checkout (Pro): another way for customers to pay, alongside Stripe or Square.",
      "0% Vendl fee on eligible card sales (Pro) — your payment provider fees still apply.",
      "Email marketing: branded campaigns and newsletters to your customers.",
      "Tags & pixels, SEO, product feeds and analytics (Pro): connect GA, Search Console, ads and social pixels, improve search, and share product feeds.",
      "Guides moved to our Skool community — how-tos, videos and growth discussions live there.",
      "Social design and video tools, plus SMS for pre-orders and subscriptions: coming soon in the dashboard.",
    ],
  },
  {
    date: "2026-08-21",
    title: "Customer Choice checkout, live QR editor, and smoother uploads",
    bullets: [
      "Customer Choice cart: customers enter a total at the stall instead of picking each product — ideal when prices are already on the shelf.",
      "Live QR poster editor: change text and sections with a preview beside the poster before you print.",
      "More reliable product photo uploads from phone, with automatic resize for large images.",
      "Snappier dashboard and checkout.",
      "Sales chart filters for stall sales, pre-orders or subscriptions.",
      "In-app notifications in the dashboard, alongside email and push.",
    ],
  },
  {
    date: "2026-07-14",
    title: "Vendl Version 1",
    bullets: [
      "Online shop and farmstand link for roadside and honesty stalls.",
      "Catalogue, stock, and QR posters so customers can pay at the stand.",
      "Card payments with Stripe or Square, plus cash and bank transfer options.",
      "Owner dashboard for products, orders and your business details.",
    ],
  },
];

export function formatChangelogDate(isoDate: string): string {
  const [y, m, d] = isoDate.split("-").map(Number);
  if (!y || !m || !d) return isoDate;
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString("en-AU", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });
}
