import { createDefaultDocument, newBlockId, type EmailDocument } from "./email-document";

export type CommunicationTemplate = {
  key: string;
  label: string;
  subject: string;
  previewText: string;
  document: () => EmailDocument;
};

/** Starter block documents for common farm-stand emails. */
export const COMMUNICATION_TEMPLATES: readonly CommunicationTemplate[] = [
  {
    key: "restock",
    label: "Restock / back in stock",
    subject: "We're restocked — grab it while it lasts",
    previewText: "Fresh batches are ready for you.",
    document: () => ({
      version: 1,
      blocks: [
        { id: newBlockId(), type: "hero", heading: "Back in stock", subheading: "Your favourites are ready again." },
        { id: newBlockId(), type: "text", html: "<p>We've restocked. Come by or order online before they go again.</p>" },
        { id: newBlockId(), type: "button", label: "Shop now", url: "", align: "center" },
      ],
    }),
  },
  {
    key: "new_products",
    label: "New products",
    subject: "Something new this week",
    previewText: "A quick look at what's just landed.",
    document: () => ({
      version: 1,
      blocks: [
        { id: newBlockId(), type: "hero", heading: "New this week" },
        { id: newBlockId(), type: "text", html: "<p>We've added a few new things to the stand. Here's what's fresh.</p>" },
        { id: newBlockId(), type: "products", productIds: [], columns: 2 },
        { id: newBlockId(), type: "button", label: "See what's new", url: "", align: "center" },
      ],
    }),
  },
  {
    key: "market_week",
    label: "Market / stall this week",
    subject: "Find us this week",
    previewText: "Where we'll be and what we're bringing.",
    document: () => ({
      version: 1,
      blocks: [
        { id: newBlockId(), type: "hero", heading: "This week's stall" },
        { id: newBlockId(), type: "text", html: "<p>We'll be out with a full table this week. Drop by for the good stuff.</p>" },
        { id: newBlockId(), type: "button", label: "Get directions", url: "", align: "center" },
      ],
    }),
  },
  {
    key: "sale",
    label: "Sale / special offer",
    subject: "A little something off for you",
    previewText: "Limited-time offer for our regulars.",
    document: () => ({
      version: 1,
      blocks: [
        { id: newBlockId(), type: "hero", heading: "Special offer" },
        { id: newBlockId(), type: "text", html: "<p>For a short time, enjoy a special on selected products.</p>" },
        { id: newBlockId(), type: "button", label: "Claim the offer", url: "", align: "center" },
      ],
    }),
  },
  {
    key: "thank_you",
    label: "Thank you / win-back",
    subject: "Thanks for supporting us",
    previewText: "We'd love to see you again soon.",
    document: () => ({
      version: 1,
      blocks: [
        { id: newBlockId(), type: "hero", heading: "Thank you" },
        { id: newBlockId(), type: "text", html: "<p>Thanks for shopping with us. We'd love to have you back.</p>" },
        { id: newBlockId(), type: "button", label: "Order again", url: "", align: "center" },
      ],
    }),
  },
];

export function findCommunicationTemplate(key: string) {
  return COMMUNICATION_TEMPLATES.find((t) => t.key === key) ?? null;
}

export function templateToDocument(key: string, shopUrl: string): EmailDocument {
  const t = findCommunicationTemplate(key);
  const doc = t ? t.document() : createDefaultDocument();
  return {
    ...doc,
    blocks: doc.blocks.map((b) =>
      b.type === "button" && !b.url && shopUrl ? { ...b, url: shopUrl } : b,
    ),
  };
}
