"use client";

import { useEffect } from "react";
import { listFontPairs } from "@/lib/website/brand-looks";
import { toSelfHostedFontHref } from "@/lib/storefront/self-hosted-font-href";

/** Prefetch curated fonts (same-origin proxy) so font pickers can preview type. */
export default function FontPairCatalogLoader() {
  useEffect(() => {
    const hrefs = listFontPairs()
      .map((p) => toSelfHostedFontHref(p.googleFontsHref))
      .filter((href): href is string => Boolean(href));
    for (const href of hrefs) {
      if (document.querySelector(`link[data-vendl-font="${href}"]`)) continue;
      const link = document.createElement("link");
      link.rel = "stylesheet";
      link.href = href;
      link.dataset.vendlFont = href;
      document.head.appendChild(link);
    }
  }, []);
  return null;
}
