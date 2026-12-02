import type { DiscountInputValues, DiscountType } from "@contracts/mobile/discounts";

export type SetDiscountField = <K extends keyof DiscountInputValues>(key: K, value: DiscountInputValues[K]) => void;

export const DISCOUNT_TYPE_OPTIONS = [
  { value: "PERCENT_OFF", label: "% off" },
  { value: "FIXED_OFF", label: "Amount off" },
  { value: "FREE_DELIVERY", label: "Free delivery" },
] as const satisfies readonly { value: DiscountType; label: string }[];

export const DISCOUNT_APPLY_OPTIONS = [
  { value: "CODE", label: "Code" },
  { value: "AUTOMATIC", label: "Automatic" },
] as const satisfies readonly { value: DiscountInputValues["applyMode"]; label: string }[];

/** Settings the app doesn't edit; shown as a hint so they aren't a surprise. */
export function webOnlySettings(input: DiscountInputValues): string | null {
  const parts: string[] = [];
  if (input.applyMode === "AUTOMATIC" && input.trigger !== "MIN_SPEND") {
    parts.push("uses an advanced automatic trigger");
  }
  if (!input.wholeOrder) parts.push("only applies to some products");
  if (input.startsOn || input.endsOn) parts.push("has start or end dates");
  if (input.ctaTease || input.ctaProgress || input.ctaApplied) parts.push("has custom CTA messages");
  const noun = input.applyMode === "AUTOMATIC" ? "discount" : "code";
  return parts.length ? `This ${noun} ${parts.join(" and ")}. Change those on the web.` : null;
}
