import { prisma } from "@/lib/prisma";
import { resolveStorefrontBranding } from "@/lib/storefront/branding";
import { parseStorefrontConfig } from "@/lib/storefront/config";
import { colourHex, paletteOf, resolvedTextColour } from "@/lib/website/sections/colour";
import type { EmailBrand } from "./email-document";

export const EMAIL_BRAND_FALLBACK: Required<EmailBrand> = {
  primaryColor: "#1a1a1a",
  buttonColor: "#2e7d3f",
  buttonTextColor: "#ffffff",
  saleBadgeColor: "#8a2e2e",
  saleBadgeTextColor: "#ffffff",
};

/** Hex brand colours for email, taken from the website when possible. */
export async function loadEmailBrandFromSite(ownerId: string): Promise<Required<EmailBrand>> {
  const [owner, stand, storefront] = await Promise.all([
    prisma.owner.findUnique({ where: { id: ownerId } }),
    prisma.stand.findFirst({
      where: { ownerId, isActive: true },
      orderBy: { createdAt: "asc" },
    }),
    prisma.storefront.findUnique({ where: { ownerId } }),
  ]);
  if (!owner || !stand) return { ...EMAIL_BRAND_FALLBACK };

  const config = parseStorefrontConfig(
    storefront?.publishedConfig ?? storefront?.draftConfig ?? {},
  );
  const branding = resolveStorefrontBranding({
    owner,
    stand,
    storefront: {
      headline: storefront?.headline ?? null,
      subheadline: storefront?.subheadline ?? null,
      about: storefront?.about ?? null,
      heroImageUrl: storefront?.heroImageUrl ?? null,
      faviconUrl: storefront?.faviconUrl ?? null,
      themePreset: storefront?.themePreset ?? "market",
      contactEmail: storefront?.contactEmail ?? null,
      showPhone: storefront?.showPhone ?? true,
    },
    config,
  });
  const palette = paletteOf(branding);
  const style = branding.siteStyle;
  const buttonBg = branding.buttonColour ?? "accent";
  const buttonFg =
    branding.buttonTextColour ??
    resolvedTextColour({ background: buttonBg }, palette) ??
    "light";

  return {
    primaryColor: colourHex(style.headingColour ?? "dark", palette),
    buttonColor: colourHex(buttonBg, palette),
    buttonTextColor: colourHex(buttonFg, palette),
    saleBadgeColor: colourHex(style.saleBadgeBackground ?? EMAIL_BRAND_FALLBACK.saleBadgeColor, palette),
    saleBadgeTextColor: colourHex(style.saleBadgeColour ?? "light", palette),
  };
}

export function withEmailBrand<T extends { brand?: EmailBrand }>(doc: T, brand: EmailBrand): T {
  return { ...doc, brand: { ...brand } };
}
