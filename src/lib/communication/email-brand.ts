import type { EmailBrand } from "./email-document";

export const EMAIL_BRAND_FALLBACK: Required<EmailBrand> = {
  primaryColor: "#1a1a1a",
  buttonColor: "#2e7d3f",
  buttonTextColor: "#ffffff",
  saleBadgeColor: "#8a2e2e",
  saleBadgeTextColor: "#ffffff",
};

/** Client-safe: stamp brand colours onto an email document. */
export function withEmailBrand<T extends { brand?: EmailBrand }>(doc: T, brand: EmailBrand): T {
  return { ...doc, brand: { ...brand } };
}
