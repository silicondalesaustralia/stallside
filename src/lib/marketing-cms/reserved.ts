import { LOCKED_ROBOTS_DISALLOW } from "@/lib/marketing-cms/defaults";

const RESERVED_PREFIXES = [
  "/admin",
  "/api",
  "/dashboard",
  "/login",
  "/signup",
  "/signup-complete",
  "/onboarding",
  "/checkout",
  "/shop",
  "/s",
  "/supply",
  "/demo",
  "/invite",
  "/blog-pick",
  "/lp",
  "/studio-preview",
  "/craft-preview",
  "/puck-preview",
];

const RESERVED_EXACT = new Set([
  "/",
  "/about",
  "/sell",
  "/features",
  "/contact",
  "/privacy",
  "/terms",
  "/dmca",
  "/changelog",
  "/testimonials-and-gallery",
  "/featured-on",
  "/guides",
  "/farms-stand-news",
  "/authors",
  "/editorial-policy",
  "/stall",
  "/pre-orders",
  "/pre-orders/bakers",
  "/pre-orders/farm-stalls",
  "/pre-orders/firewood",
  "/stall/farm-gate",
  "/stall/honesty-parking",
  "/stall/campsites",
  "/stall/community-fridges",
  "/sell-food-from-home",
  "/cottage-food-laws",
  "/robots.txt",
  "/sitemap.xml",
  "/llms.txt",
]);

export function normalizeMarketingPath(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return "";
  const withSlash = trimmed.startsWith("/") ? trimmed : `/${trimmed}`;
  if (withSlash !== "/" && withSlash.endsWith("/")) return withSlash.slice(0, -1);
  return withSlash;
}

export function isReservedMarketingPath(path: string): boolean {
  const normalized = normalizeMarketingPath(path);
  if (RESERVED_EXACT.has(normalized)) return true;
  return RESERVED_PREFIXES.some(
    (prefix) => normalized === prefix || normalized.startsWith(`${prefix}/`),
  );
}

export function isCustomMarketingPath(path: string): boolean {
  const normalized = normalizeMarketingPath(path);
  return /^\/[a-z0-9]+(?:-[a-z0-9]+)*$/.test(normalized) && !isReservedMarketingPath(normalized);
}

export function withLockedRobotsDisallow(paths: string[]): string[] {
  return [...new Set([...LOCKED_ROBOTS_DISALLOW, ...paths.map((value) => value.trim()).filter(Boolean)])];
}
