import {
  createDefaultDocument,
  newBlockId,
  parseEmailDocument,
  type EmailBrand,
  type EmailDocument,
} from "@/lib/communication/email-document";
import { withEmailBrand } from "@/lib/communication/email-brand";
import type { StepDraft } from "./SequenceStepEditor";

function withShopButton(doc: EmailDocument, shopUrl: string): EmailDocument {
  const btn = doc.blocks.find((b) => b.type === "button");
  if (btn && btn.type === "button" && shopUrl) btn.url = shopUrl;
  return doc;
}

function abandonedStarter(shopUrl: string, siteBrand: EmailBrand): EmailDocument {
  const doc = withEmailBrand(createDefaultDocument(), siteBrand);
  doc.blocks = [
    {
      id: newBlockId(),
      type: "hero",
      heading: "Still thinking it over?",
      subheading: "Your checkout was left open — grab your items before they go.",
      align: "left",
    },
    {
      id: newBlockId(),
      type: "text",
      html: "<p>You started an order but didn&apos;t finish paying. Here&apos;s what you left behind:</p>",
      align: "left",
    },
    {
      id: newBlockId(),
      type: "cart",
      imageSize: "md",
      align: "left",
      showTotal: true,
      showButton: true,
      buttonLabel: "Complete order",
    },
    {
      id: newBlockId(),
      type: "button",
      label: "Return to shop",
      url: shopUrl,
      align: "center",
    },
  ];
  return doc;
}

export function asDocument(raw: unknown, shopUrl: string, siteBrand: EmailBrand): EmailDocument {
  const parsed = parseEmailDocument(raw);
  if (parsed) return parsed.brand ? parsed : withEmailBrand(parsed, siteBrand);
  return withShopButton(withEmailBrand(createDefaultDocument(), siteBrand), shopUrl);
}

export function toDraft(
  s: {
    delayMinutes: number;
    subject: string;
    previewText: string | null;
    document: unknown;
  },
  shopUrl: string,
  siteBrand: EmailBrand,
): StepDraft {
  return {
    delayHours: Math.max(0.25, s.delayMinutes / 60),
    subject: s.subject,
    previewText: s.previewText ?? "",
    document: asDocument(s.document, shopUrl, siteBrand),
  };
}

export function blankStep(shopUrl: string, siteBrand: EmailBrand): StepDraft {
  return {
    delayHours: 24,
    subject: "Still interested?",
    previewText: "",
    document: abandonedStarter(shopUrl, siteBrand),
  };
}
