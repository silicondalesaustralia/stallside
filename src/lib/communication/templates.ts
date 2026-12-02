export type CommunicationTemplate = {
  key: string;
  label: string;
  subject: string;
  previewText: string;
  heading: string;
  body: string;
  ctaLabel: string;
};

/** Starter copy for common farm-stand emails. */
export const COMMUNICATION_TEMPLATES: readonly CommunicationTemplate[] = [
  {
    key: "restock",
    label: "Restock / back in stock",
    subject: "We're restocked — grab it while it lasts",
    previewText: "Fresh batches are ready for you.",
    heading: "Back in stock",
    body: "<p>We've restocked your favourites. Come by or order online before they go again.</p>",
    ctaLabel: "Shop now",
  },
  {
    key: "new_products",
    label: "New products",
    subject: "Something new this week",
    previewText: "A quick look at what's just landed.",
    heading: "New this week",
    body: "<p>We've added a few new things to the stand. Here's what's fresh.</p>",
    ctaLabel: "See what's new",
  },
  {
    key: "market_week",
    label: "Market / stall this week",
    subject: "Find us this week",
    previewText: "Where we'll be and what we're bringing.",
    heading: "This week's stall",
    body: "<p>We'll be out with a full table this week. Drop by for the good stuff.</p>",
    ctaLabel: "Get directions",
  },
  {
    key: "sale",
    label: "Sale / special offer",
    subject: "A little something off for you",
    previewText: "Limited-time offer for our regulars.",
    heading: "Special offer",
    body: "<p>For a short time, enjoy a special on selected products. Use the button below to shop.</p>",
    ctaLabel: "Claim the offer",
  },
  {
    key: "thank_you",
    label: "Thank you / win-back",
    subject: "Thanks for supporting us",
    previewText: "We'd love to see you again soon.",
    heading: "Thank you",
    body: "<p>Thanks for shopping with us. We'd love to have you back — here's an easy way to order again.</p>",
    ctaLabel: "Order again",
  },
];

export function findCommunicationTemplate(key: string) {
  return COMMUNICATION_TEMPLATES.find((t) => t.key === key) ?? null;
}
