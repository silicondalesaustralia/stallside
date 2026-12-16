"use client";

import { useCallback, useMemo, useState } from "react";
import type { SiteStyle } from "@/lib/storefront/site-style";
import type { SiteSettingStatus } from "./useSitePageBackgroundStatus";
import type { ThemeOverridesCoalesce } from "./useThemeOverridesCoalesce";

/** Site-wide fonts, colours, sizes, width and spacing: previewed at once, saved with other theme tweaks. */
export function useSiteStyle(input: {
  initial: SiteStyle;
  themeSave: ThemeOverridesCoalesce;
}) {
  const { themeSave } = input;
  const [value, setValue] = useState<SiteStyle>(input.initial);
  const [status, setStatus] = useState<SiteSettingStatus>("idle");
  const [error, setError] = useState<string | null>(null);

  const setSiteStyleField = useCallback(
    <K extends keyof SiteStyle>(key: K, fieldValue: SiteStyle[K] | undefined) => {
      setValue((prev) => {
        const next: SiteStyle = { ...prev };
        if (fieldValue === undefined) delete next[key];
        else next[key] = fieldValue;
        themeSave.queue("siteStyle", { siteStyle: next }, { setStatus, setError });
        return next;
      });
    },
    [themeSave],
  );

  return useMemo(
    () => ({
      siteStyle: value,
      setSiteStyleField,
      siteStyleStatus: status,
      siteStyleError: error,
    }),
    [value, setSiteStyleField, status, error],
  );
}
