"use client";

import { useCallback, useEffect, useMemo, useRef, type RefObject } from "react";
import {
  saveStorefrontThemeOverrides,
  type ThemeOverridesPatch,
} from "@/app/dashboard/(gated)/website/studio/page-background-actions";
import type { SiteSettingStatus } from "./useSitePageBackgroundStatus";

const DELAY_MS = 450;

type Subscriber = {
  setStatus: (status: SiteSettingStatus) => void;
  setError: (error: string | null) => void;
};

/**
 * Merges rapid sitewide theme edits into one draft write after a short pause.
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

  useEffect(
    () => () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    },
    [],
  );

  const persist = useCallback(async () => {
    const patch = pendingRef.current;
    const ids = [...pendingIdsRef.current];
    pendingRef.current = {};
    pendingIdsRef.current.clear();
    if (Object.keys(patch).length === 0) return;

    for (const id of ids) {
      const sub = subscribersRef.current.get(id);
      if (!sub) continue;
      sub.setStatus("saving");
      sub.setError(null);
    }

    try {
      const result = await runExclusive(() =>
        saveStorefrontThemeOverrides({ patch, expectedRevision: revisionRef.current }),
      );
      if (result.ok) {
        revisionRef.current = result.revision;
        for (const id of ids) {
          subscribersRef.current.get(id)?.setStatus("saved");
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

  const flush = useCallback(async () => {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    if (Object.keys(pendingRef.current).length === 0) {
      if (flushPromiseRef.current) await flushPromiseRef.current;
      return;
    }
    const run = (flushPromiseRef.current ?? Promise.resolve()).then(persist);
    flushPromiseRef.current = run.then(
      () => undefined,
      () => undefined,
    );
    await flushPromiseRef.current;
    flushPromiseRef.current = null;
  }, [persist]);

  const queue = useCallback(
    (subscriberId: string, patch: ThemeOverridesPatch, subscriber: Subscriber) => {
      subscribersRef.current.set(subscriberId, subscriber);
      pendingIdsRef.current.add(subscriberId);
      pendingRef.current = { ...pendingRef.current, ...patch };
      subscriber.setStatus("idle");
      subscriber.setError(null);
      if (timerRef.current) clearTimeout(timerRef.current);
      timerRef.current = setTimeout(() => {
        timerRef.current = null;
        const run = persist();
        flushPromiseRef.current = run.then(
          () => undefined,
          () => undefined,
        );
        void flushPromiseRef.current.finally(() => {
          flushPromiseRef.current = null;
        });
      }, DELAY_MS);
    },
    [persist],
  );

  return useMemo(() => ({ queue, flush }), [queue, flush]);
}

export type ThemeOverridesCoalesce = ReturnType<typeof useThemeOverridesCoalesce>;
