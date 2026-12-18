/** What stays free on every plan: the core selling tools. */
export const FREE_INCLUDES = [
  "Products, categories and product variants",
  "Pre-order pages, subscriptions and memberships",
  "Orders, refunds, customers, inventory and suppliers",
  "Pick-ups and delivery",
  "Your store page and main QR code",
  "Cash, PayID and local bank payments with no Vendl fee",
  "Card payments through Stripe and Square (2.5% Vendl fee)",
  "Discount codes, automatic offers, cart upsells and restock sign-ups",
  "Email campaigns (25/month) and optional email packs",
  "Sales tax: GST, VAT and US sales tax",
  "Data export, notifications and guides",
  "Social posts, video clips and the video editor with pay-as-you-go credit packs",
];

export const PRO_FAQ = [
  {
    q: "What happens if I go back to Free?",
    a: "Nothing is deleted. Pro tools lock until you upgrade again: email drops to the Free 25/month allowance, upsell rules and shipping rates stop applying at checkout, and the Vendl app stops working. Discount codes stay available. Upgrade again and everything is where you left it.",
  },
  {
    q: "Do Stripe and Square fees still apply on Pro?",
    a: "Yes. Pro removes the 2.5% Vendl fee; Stripe and Square still charge their normal processing fees.",
  },
  {
    q: "Can I cancel anytime?",
    a: "Yes. Cancel in Billing and you keep Pro until the end of the period you've paid for.",
  },
  {
    q: "Do subscriptions, memberships and pre-orders need Pro?",
    a: "No. They're free, along with everything in the list above.",
  },
];
