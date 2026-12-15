import { APP_DOMAIN } from "@/lib/constants";

/**
 * Marketing robots/sitemap only on the public apex (vendl.app).
 * www permanently redirects to apex; seller subdomains, custom domains, beta,
 * staging, and previews stay noindex.
 */
export function isIndexableMarketingHost(hostname: string | null | undefined): boolean {
  const host = (hostname ?? "").trim().toLowerCase().replace(/\.$/, "");
  if (!host) return false;
  if (process.env.VENDL_BETA_APP === "1") return false;
  return host === APP_DOMAIN;
}
