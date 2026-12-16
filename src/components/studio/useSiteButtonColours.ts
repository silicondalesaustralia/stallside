"use client";

import { useCallback, useMemo, useState } from "react";
import type { SiteButtonColours } from "@/lib/storefront/site-buttons";
import type { SiteSettingStatus } from "./useSitePageBackgroundStatus";
import type { ThemeOverridesCoalesce } from "./useThemeOverridesCoalesce";

/** One colour for every main button on the site: previewed at once, saved with other theme tweaks. */
export function useSiteButtonColours(input: {
  initial: SiteButtonColours;
  themeSave: ThemeOverridesCoalesce;
}) {
  const { themeSave } = input;
  const [value, setValue] = useState<SiteButtonColours>(input.initial);
  const [status, setStatus] = useState<SiteSettingStatus>("idle");
  const [error, setError] = useState<string | null>(null);

  const update = useCallback(
    (next: SiteButtonColours) => {
      setValue(next);
      themeSave.queue(
        "buttons",
        { buttonColour: next.background, buttonTextColour: next.text },
        { setStatus, setError },
      );
    },
    [themeSave],
  );

  return useMemo(
    () => ({
      siteButtonColours: value,
      setSiteButtonColours: update,
      siteButtonColoursStatus: status,
      siteButtonColoursError: error,
    }),
    [value, update, status, error],
  );
}
