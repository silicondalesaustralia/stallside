"use client";

import { useCallback, useMemo, useState } from "react";
import type { SiteSettingStatus } from "./useSitePageBackgroundStatus";
import type { ThemeOverridesCoalesce } from "./useThemeOverridesCoalesce";

/** One colour for text links on every page: previewed at once, saved with other theme tweaks. */
export function useSiteLinkColour(input: {
  initial: string | null;
  themeSave: ThemeOverridesCoalesce;
}) {
  const { themeSave } = input;
  const [value, setValue] = useState<string | null>(input.initial);
  const [status, setStatus] = useState<SiteSettingStatus>("idle");
  const [error, setError] = useState<string | null>(null);

  const update = useCallback(
    (next: string | null) => {
      setValue(next);
      themeSave.queue("linkColour", { linkColour: next }, { setStatus, setError });
    },
    [themeSave],
  );

  return useMemo(
    () => ({
      siteLinkColour: value,
      setSiteLinkColour: update,
      siteLinkColourStatus: status,
      siteLinkColourError: error,
    }),
    [value, update, status, error],
  );
}
