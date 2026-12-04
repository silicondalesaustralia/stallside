import {
  createDefaultDocument,
  parseEmailDocument,
  type EmailBrand,
  type EmailDocument,
} from "@/lib/communication/email-document";
import { withEmailBrand } from "@/lib/communication/email-brand-from-site";
import type { StepDraft } from "./SequenceStepEditor";

export function asDocument(raw: unknown, shopUrl: string, siteBrand: EmailBrand): EmailDocument {
  const parsed = parseEmailDocument(raw);
  if (parsed) return parsed.brand ? parsed : withEmailBrand(parsed, siteBrand);
  const doc = withEmailBrand(createDefaultDocument(), siteBrand);
  const btn = doc.blocks.find((b) => b.type === "button");
  if (btn && btn.type === "button" && shopUrl) btn.url = shopUrl;
  return doc;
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
  const doc = withEmailBrand(createDefaultDocument(), siteBrand);
  const btn = doc.blocks.find((b) => b.type === "button");
  if (btn && btn.type === "button") btn.url = shopUrl;
  return { delayHours: 24, subject: "Still interested?", previewText: "", document: doc };
}
