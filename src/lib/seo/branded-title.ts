import type { Metadata } from "next";

/** Keep a stored title that already includes the brand from picking up the layout suffix. */
export function brandedTitle(title: string): Metadata["title"] {
  const trimmed = title.trim();
  if (/\bVendl\b/i.test(trimmed)) return { absolute: trimmed };
  return trimmed;
}
