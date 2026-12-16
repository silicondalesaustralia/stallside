"use client";

import { useCallback, useMemo, useState } from "react";
import type { SiteSettingStatus } from "./useSitePageBackgroundStatus";
import type { ThemeOverridesCoalesce } from "./useThemeOverridesCoalesce";

/** Header business name text size: previewed at once, saved with other theme tweaks. */
export function useBrandNameSize(input: {
  initial: number | null;
  themeSave: ThemeOverridesCoalesce;
}) {
  const { themeSave } = input;
  const [value, setValue] = useState<number | null>(input.initial);
  const [status, setStatus] = useState<SiteSettingStatus>("idle");
  const [error, setError] = useState<string | null>(null);

  const update = useCallback(
    (next: number | null) => {
      setValue(next);
      themeSave.queue("brandNameSize", { brandNameSize: next }, { setStatus, setError });
    },
    [themeSave],
  );

  return useMemo(
    () => ({
      brandNameSize: value,
      setBrandNameSize: update,
      brandNameSizeStatus: status,
      brandNameSizeError: error,
    }),
    [value, update, status, error],
  );
}
