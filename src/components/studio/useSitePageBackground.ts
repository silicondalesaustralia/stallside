"use client";

import { useCallback, useMemo, useState } from "react";
import type { SiteSettingStatus } from "./useSitePageBackgroundStatus";
import type { ThemeOverridesCoalesce } from "./useThemeOverridesCoalesce";

export type { SiteSettingStatus } from "./useSitePageBackgroundStatus";

/** Site-wide page background: shown in the editor immediately, saved with other theme tweaks. */
export function useSitePageBackground(input: {
  initial: string | null;
  themeSave: ThemeOverridesCoalesce;
}) {
  const { themeSave } = input;
  const [value, setValue] = useState<string | null>(input.initial);
  const [status, setStatus] = useState<SiteSettingStatus>("idle");
  const [error, setError] = useState<string | null>(null);

  const save = useCallback(
    (next: string | null) => {
      setValue(next);
      themeSave.queue("pageBackground", { pageBackground: next }, { setStatus, setError });
    },
    [themeSave],
  );

  return useMemo(
    () => ({
      sitePageBackground: value,
      setSitePageBackground: save,
      sitePageBackgroundStatus: status,
      sitePageBackgroundError: error,
    }),
    [value, save, status, error],
  );
}
