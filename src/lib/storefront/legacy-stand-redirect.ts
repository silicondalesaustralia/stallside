import { headers } from "next/headers";
import { permanentRedirect, redirect } from "next/navigation";
import type { CartMode } from "@/generated/prisma/client";
import { standFarmstandUrl } from "@/lib/farmstand/resolve";
import { storefrontPathFromLegacyStand } from "./legacy-stand-path-map";
import {
  storefrontPublicSiteForStand,
  storefrontPublicUrl,
} from "./stand-public-url";
import { publishedWebsiteForStand, standWebsiteUrl } from "./stand-website";

export function legacyStandRedirectsEnabled(): boolean {
  return process.env.LEGACY_STAND_REDIRECTS !== "off";
}

/**
 * Sends legacy apex `/s/{stand}/…` links to the published website on the owner's
 * host (`{sub}.vendl.app/…` or the primary custom domain), keeping the deep path.
 * On the seller host (`/farmstand` rewrite or `/s/…`), stay on the farmstand.
 * Pay / checkout / subscription-manage never redirect.
 * Custom-domain destinations use 308; subdomain moves stay temporary (307).
 * Kill switch: `LEGACY_STAND_REDIRECTS=off`.
 */
export async function redirectStandToFarmstand(standSlug: string): Promise<void> {
  if (!legacyStandRedirectsEnabled()) return;
  const h = await headers();
  const pathname = h.get("x-stallside-pathname") ?? "";
  if (!pathname.startsWith("/s/")) return;
  // Seller host: farmstand surface (including /farmstand → /s/… rewrites).
  if (h.get("x-vendl-tenant-slug")) return;

  const search = h.get("x-stallside-search") ?? "";
  let destination: string | null = null;
  let permanent = false;
  try {
    const key = decodeURIComponent(standSlug);
    const site = await publishedWebsiteForStand(key);
    if (!site) return;
    const shopPath = await storefrontPathFromLegacyStand(key, pathname, site.standId);
    if (shopPath == null) return;
    destination = `${standWebsiteUrl(site, shopPath)}${search}`;
    permanent = Boolean(site.primaryCustomHostname);
  } catch (err) {
    console.error("[stand-redirect] shop lookup failed; serving stand page", err);
  }
  if (!destination) return;
  if (permanent) permanentRedirect(destination);
  redirect(destination);
}

/** The stand's public shop home as owners should see it. */
export async function standPublicHome(
  standSlug: string,
  _cartMode: CartMode | "PRODUCT" | "CUSTOMER_CHOICE",
): Promise<{ url: string; label: string }> {
  const published = await publishedWebsiteForStand(standSlug);
  if (published) {
    const url = standWebsiteUrl(published, "/");
    const { host, pathname } = new URL(url);
    return { url, label: `${host}${pathname === "/" ? "" : pathname}` };
  }
  const site = await storefrontPublicSiteForStand(standSlug);
  if (site) {
    const url = storefrontPublicUrl(site, "/");
    const { host, pathname } = new URL(url);
    return { url, label: `${host}${pathname === "/" ? "" : pathname}` };
  }
  const url = await standFarmstandUrl(standSlug, _cartMode);
  const { host, pathname } = new URL(url);
  return { url, label: `${host}${pathname === "/" ? "" : pathname}` };
}
