import type { KnowledgeArticle } from "./types";

export const communicationArticles: KnowledgeArticle[] = [
  {
    slug: "email-campaigns",
    title: "Send an email to your customers",
    summary:
      "Write a formatted email to a list, everyone who bought a product or pre-order, or one customer. Save drafts, schedule, and track sends.",
    keywords: ["campaign", "newsletter", "broadcast", "email", "marketing", "message", "communication", "draft"],
    related: ["customer-lists", "restock-emails", "customers"],
    ctas: [{ label: "New message", href: "/dashboard/communication/new" }],
    steps: [
      "Open Communication and tap + New message.",
      "Optionally pick a Template (restock, new products, market week, sale, or thank you).",
      "Under Who, choose Everyone opted into marketing, a Saved list, people who Bought via a pre-order page, people who Bought these products, or One customer.",
      "For a saved list, untick anyone you want to leave out in Recipients.",
      "Enter Subject and Preview text, then build the email with blocks: Hero, Text, Button, Products, Category, Image, Divider, Spacer. Reorder with ↑ ↓.",
      "The right-hand preview shows the real 600px email (desktop or mobile). Hero images work best at 1200×600. Save draft, Send test, Schedule, or Send.",
    ],
    tips: [
      "Free includes 25 campaign emails per month; Pro includes 1,000. Buy extra packs anytime on the Communication page.",
      "Daily caps: 25 on Free, 200 on Pro (UTC).",
      "Up to 500 recipients per message. Large sends finish in the background; refresh after a minute.",
      "Every email has an unsubscribe link, and unsubscribed people are skipped automatically.",
    ],
  },
  {
    slug: "restock-emails",
    title: "Tell customers when you've restocked",
    summary: "Shoppers opt in after checkout. When you restock, send everyone one email.",
    keywords: ["restock", "back in stock", "notify", "waitlist", "opt in", "sold out"],
    related: ["email-campaigns", "customers", "alerts-push"],
    ctas: [{ label: "Communication", href: "/dashboard/communication" }],
    steps: [
      "After paying, shoppers see Get notified when we're back and can tap Yes, email me. They join your Restock alerts list.",
      "When you've restocked, open Communication. Under Standing lists, find Restock alerts and tap Broadcast.",
      "Check the recipients, write a short subject and message (for example Fresh sourdough is back this Saturday), and add a button to your shop if you like.",
      "Tap Send — or Save draft if you're not ready yet.",
    ],
    tips: [
      "Sign-ups collect on every plan; sending uses your monthly email allowance (or bought credits).",
      "Restock alerts collects sign-ups from all your businesses in one list.",
      "People who opt in also appear in Customers as happy to get marketing.",
    ],
  },
];
