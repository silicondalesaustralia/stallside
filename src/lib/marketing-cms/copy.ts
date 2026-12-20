import type { FaqItem } from "@/lib/schema";
import { HOME_FAQS } from "@/lib/home-faqs";

export type HomeCopy = {
  heroEyebrow: string;
  heroTitle: string;
  heroAccent: string;
  heroSupport: string;
  heroNote: string;
  heroCta: string;
  heroFootnote: string;
  faqHeading: string;
  faqs: FaqItem[];
  finalEyebrow: string;
  finalTitle: string;
  finalCta: string;
};

export const DEFAULT_HOME_COPY: HomeCopy = {
  heroEyebrow: "For people who make things",
  heroTitle: "Make it.\nSell it.",
  heroAccent: "Know what you earn.",
  heroSupport:
    "Your online shop, product costs, stock and orders in one place. Built for makers and home producers.",
  heroNote: "Paying too much for Shopify, Wix or Square? Vendl gives makers more for less.",
  heroCta: "Start free",
  heroFootnote: "Free selling tools. Website and production tools with Pro.",
  faqHeading: "A few things\nyou might be wondering.",
  faqs: HOME_FAQS,
  finalEyebrow: "Your next chapter starts here",
  finalTitle: "Made by you.\nBacked by Vendl.",
  finalCta: "Start free",
};

function asString(value: unknown, fallback: string): string {
  return typeof value === "string" && value.trim() ? value : fallback;
}

function asFaqs(value: unknown): FaqItem[] {
  if (!Array.isArray(value)) return DEFAULT_HOME_COPY.faqs;
  const faqs = value.flatMap((item) => {
    if (!item || typeof item !== "object") return [];
    const row = item as { question?: unknown; answer?: unknown };
    if (typeof row.question !== "string" || typeof row.answer !== "string") return [];
    if (!row.question.trim() || !row.answer.trim()) return [];
    return [{ question: row.question, answer: row.answer }];
  });
  return faqs.length > 0 ? faqs : DEFAULT_HOME_COPY.faqs;
}

export function parseHomeCopy(raw: unknown): HomeCopy {
  const copy = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  return {
    heroEyebrow: asString(copy.heroEyebrow, DEFAULT_HOME_COPY.heroEyebrow),
    heroTitle: asString(copy.heroTitle, DEFAULT_HOME_COPY.heroTitle),
    heroAccent: asString(copy.heroAccent, DEFAULT_HOME_COPY.heroAccent),
    heroSupport: asString(copy.heroSupport, DEFAULT_HOME_COPY.heroSupport),
    heroNote: asString(copy.heroNote, DEFAULT_HOME_COPY.heroNote),
    heroCta: asString(copy.heroCta, DEFAULT_HOME_COPY.heroCta),
    heroFootnote: asString(copy.heroFootnote, DEFAULT_HOME_COPY.heroFootnote),
    faqHeading: asString(copy.faqHeading, DEFAULT_HOME_COPY.faqHeading),
    faqs: asFaqs(copy.faqs),
    finalEyebrow: asString(copy.finalEyebrow, DEFAULT_HOME_COPY.finalEyebrow),
    finalTitle: asString(copy.finalTitle, DEFAULT_HOME_COPY.finalTitle),
    finalCta: asString(copy.finalCta, DEFAULT_HOME_COPY.finalCta),
  };
}

export function headingLines(value: string): string[] {
  return value.split("\n").map((line) => line.trim()).filter(Boolean);
}
