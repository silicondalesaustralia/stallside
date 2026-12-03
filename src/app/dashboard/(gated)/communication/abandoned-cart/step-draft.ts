import {
  createDefaultDocument,
  parseEmailDocument,
  type EmailDocument,
} from "@/lib/communication/email-document";
import type { StepDraft } from "./SequenceStepEditor";

export function asDocument(raw: unknown, shopUrl: string): EmailDocument {
  const parsed = parseEmailDocument(raw);
  if (parsed) return parsed;
  const doc = createDefaultDocument();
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
): StepDraft {
  return {
    delayHours: Math.max(0.25, s.delayMinutes / 60),
    subject: s.subject,
    previewText: s.previewText ?? "",
    document: asDocument(s.document, shopUrl),
  };
}

export function blankStep(shopUrl: string): StepDraft {
  const doc = createDefaultDocument();
  const btn = doc.blocks.find((b) => b.type === "button");
  if (btn && btn.type === "button") btn.url = shopUrl;
  return { delayHours: 24, subject: "Still interested?", previewText: "", document: doc };
}
