import type { RangeKey } from "@/lib/date-range";
import { readStitchstackPixel, type StitchstackPixelConfig } from "@/lib/stitchstack-pixel-parse";
import type { StitchstackAnalyticsSnapshot } from "@/lib/stitchstack-analytics";

export type StitchstackAnalyticsRange = {
  range: RangeKey;
  fromParam?: string;
  toParam?: string;
};

export type StitchstackSyncMeta = {
  lastOrderSyncAt?: string;
  lastAnalyticsSyncAt?: string;
  analyticsCache?: StitchstackAnalyticsSnapshot & { fetchedAt: string };
};

export type StoredStitchstackPixel = StitchstackPixelConfig & StitchstackSyncMeta;

export function readStoredStitchstackPixel(raw: unknown): StoredStitchstackPixel | null {
  const pixel = readStitchstackPixel(raw);
  if (!pixel || !raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const obj = raw as Record<string, unknown>;
  const meta: StitchstackSyncMeta = {};
  if (typeof obj.lastOrderSyncAt === "string") meta.lastOrderSyncAt = obj.lastOrderSyncAt;
  if (typeof obj.lastAnalyticsSyncAt === "string") meta.lastAnalyticsSyncAt = obj.lastAnalyticsSyncAt;
  if (obj.analyticsCache && typeof obj.analyticsCache === "object") {
    meta.analyticsCache = obj.analyticsCache as StitchstackSyncMeta["analyticsCache"];
  }
  return { ...pixel, ...meta };
}

/** True when Analytics is linked but historical orders have never been pushed. */
export function needsStitchstackOrderBackfill(raw: unknown): boolean {
  const stored = readStoredStitchstackPixel(raw);
  return Boolean(stored && !stored.lastOrderSyncAt);
}
