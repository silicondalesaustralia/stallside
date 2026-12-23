import { APP_NAME } from "@/lib/constants";

const TRAILING_BRAND = new RegExp(`\\s*(?:\\||·)\\s*${APP_NAME}\\s*$`, "i");

/** Drop a trailing brand so the root title template can append `· Vendl` once. */
export function sellDocumentTitle(title: string): string {
  let next = title.trim();
  while (TRAILING_BRAND.test(next)) {
    next = next.replace(TRAILING_BRAND, "").trim();
  }
  return next;
}

/** Social titles are not passed through `title.template`, so add the brand once. */
export function sellSocialTitle(title: string): string {
  return `${sellDocumentTitle(title)} · ${APP_NAME}`;
}
