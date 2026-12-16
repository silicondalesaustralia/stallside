"use client";

import { useCallback, useEffect, useMemo, useRef, type RefObject } from "react";
import {
  saveStorefrontThemeOverrides,
  type ThemeOverridesPatch,
} from "@/app/dashboard/(gated)/website/studio/page-background-actions";
import type { SiteSettingStatus } from "./useSitePageBackgroundStatus";

/** Quiet window after the last tweak before a trailing save. First tweak saves immediately. */
const TRAILING_MS = 120;

type Subscriber = {
  setStatus: (status: SiteSettingStatus) => void;
  setError: (error: string | null) => void;
};

/**
 * Merges rapid sitewide theme edits into one draft write.
 * First change saves right away; further changes within the quiet window coalesce.
 * Call `flush()` before manual Save/Publish so pending patches are not dropped.
 */
export function useThemeOverridesCoalesce(input: {
  revisionRef: RefObject<number>;
  runExclusive: <T>(task: () => Promise<T>) => Promise<T>;
}) {
  const { revisionRef, runExclusive } = input;
  const pendingRef = useRef<ThemeOverridesPatch>({});
  const subscribersRef = useRef<Map<string, Subscriber>>(new Map());
  const pendingIdsRef = useRef<Set<string>>(new Set());
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const flushPromiseRef = useRef<Promise<void> | null>(null);
  /** True while a persist is running or a trailing timer is armed after a leading save. */
  const busyRef = useRef(false);

  useEffect(
    () => () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    },
    [],
  );

  const markSaving = (ids: string[]) => {
    for (const id of ids) {
      const sub = subscribersRef.current.get(id);
      if (!sub) continue;
      sub.setStatus("saving");
      sub.setError(null);
    }
  };

  const persist = useCallback(async () => {
    const patch = pendingRef.current;
    const ids = [...pendingIdsRef.current];
    pendingRef.current = {};
    pendingIdsRef.current.clear();
    if (Object.keys(patch).length === 0) return;

    markSaving(ids);

    try {
      const result = await runExclusive(() =>
        saveStorefrontThemeOverrides({ patch, expectedRevision: revisionRef.current }),
      );
      if (result.ok) {
        revisionRef.current = result.revision;
        for (const id of ids) {
          // Only mark saved if nothing newer is pending for this subscriber.
          if (!pendingIdsRef.current.has(id)) {
            subscribersRef.current.get(id)?.setStatus("saved");
          }
        }
      } else {
        for (const id of ids) {
          const sub = subscribersRef.current.get(id);
          if (!sub) continue;
          sub.setError(result.error);
          sub.setStatus("error");
        }
        pendingRef.current = { ...patch, ...pendingRef.current };
        for (const id of ids) pendingIdsRef.current.add(id);
      }
    } catch (err) {
      console.error("[theme overrides coalesce]", err);
      for (const id of ids) {
        const sub = subscribersRef.current.get(id);
        if (!sub) continue;
        sub.setError("Couldn't reach the server. Try again.");
        sub.setStatus("error");
      }
      pendingRef.current = { ...patch, ...pendingRef.current };
      for (const id of ids) pendingIdsRef.current.add(id);
    }
  }, [revisionRef, runExclusive]);

  const scheduleTrailing = useCallback(() => {
    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => {
      timerRef.current = null;
      const run = persist().finally(() => {
        busyRef.current = Object.keys(pendingRef.current).length > 0 || timerRef.current !== null;
      });
      flushPromiseRef.current = run.then(
        () => undefined,
        () => undefined,
      );
      void flushPromiseRef.current.finally(() => {
        if (flushPromiseRef.current) flushPromiseRef.current = null;
      });
    }, TRAILING_MS);
  }, [persist]);

  const flush = useCallback(async () => {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    if (Object.keys(pendingRef.current).length === 0) {
      if (flushPromiseRef.current) await flushPromiseRef.current;
      busyRef.current = false;
      return;
    }
    const run = (flushPromiseRef.current ?? Promise.resolve()).then(persist);
    flushPromiseRef.current = run.then(
      () => undefined,
      () => undefined,
    );
    await flushPromiseRef.current;
    flushPromiseRef.current = null;
    busyRef.current = Object.keys(pendingRef.current).length > 0;
  }, [persist]);

  const queue = useCallback(
    (subscriberId: string, patch: ThemeOverridesPatch, subscriber: Subscriber) => {
      subscribersRef.current.set(subscriberId, subscriber);
      pendingIdsRef.current.add(subscriberId);
      pendingRef.current = { ...pendingRef.current, ...patch };
      // Immediate feedback — don't wait for the network round-trip to say "Saving…".
      subscriber.setStatus("saving");
      subscriber.setError(null);

      const shouldLead = !busyRef.current && !flushPromiseRef.current && !timerRef.current;
      if (shouldLead) {
        busyRef.current = true;
        // Leading save: take the current patch now, leave room for trailing coalesces.
        const run = persist().finally(() => {
          if (Object.keys(pendingRef.current).length > 0) {
            scheduleTrailing();
          } else {
            busyRef.current = false;
          }
        });
        flushPromiseRef.current = run.then(
          () => undefined,
          () => undefined,
        );
        void flushPromiseRef.current.finally(() => {
          flushPromiseRef.current = null;
        });
        return;
      }

      busyRef.current = true;
      scheduleTrailing();
    },
    [persist, scheduleTrailing],
  );

  return useMemo(() => ({ queue, flush }), [queue, flush]);
}

export type ThemeOverridesCoalesce = ReturnType<typeof useThemeOverridesCoalesce>;
