import { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import { isStitchstackPartnerConfigured } from "@/lib/stitchstack";
import { fetchStitchstackAnalytics } from "@/lib/stitchstack-analytics";
import { readStitchstackPixel } from "@/lib/stitchstack-pixel-parse";
import { pushOrdersToStitchstack } from "@/lib/stitchstack-orders-sync";
import {
  needsStitchstackOrderBackfill,
  readStoredStitchstackPixel,
  type StitchstackAnalyticsRange,
  type StoredStitchstackPixel,
  type StitchstackSyncMeta,
} from "@/lib/stitchstack-sync-meta";

export type { StitchstackAnalyticsRange, StoredStitchstackPixel, StitchstackSyncMeta };
export { needsStitchstackOrderBackfill, readStoredStitchstackPixel };

async function saveStoredPixel(ownerId: string, stored: StoredStitchstackPixel) {
  await prisma.storefront.updateMany({
    where: { ownerId },
    data: { stitchstackPixel: stored as unknown as Prisma.InputJsonValue },
  });
}

/**
 * Bidirectional sync for one owner:
 * Vendl → SS orders (full history on first sync, then incremental by watermark)
 * SS → Vendl pixel analytics cache (matches dashboard date picker when provided)
 */
export async function syncStitchstackForOwner(
  ownerId: string,
  analyticsRange?: StitchstackAnalyticsRange,
): Promise<{
  upserted: number;
  analytics: boolean;
}> {
  if (!isStitchstackPartnerConfigured()) {
    throw new Error("STITCHSTACK_PARTNER_API_KEY is not configured.");
  }

  const storefront = await prisma.storefront.findFirst({
    where: { ownerId },
    select: { stitchstackPixel: true },
  });
  const stored = readStoredStitchstackPixel(storefront?.stitchstackPixel);
  const since = stored?.lastOrderSyncAt ? new Date(stored.lastOrderSyncAt) : null;
  // First enable / re-link: full historical backfill. Else watermark − 24h overlap.
  const sinceWithOverlap =
    since && !Number.isNaN(since.getTime())
      ? new Date(since.getTime() - 24 * 60 * 60 * 1000)
      : null;

  const pushed = await pushOrdersToStitchstack(ownerId, { since: sinceWithOverlap });

  const range = analyticsRange?.range ?? "30d";
  const analytics = stored
    ? await fetchStitchstackAnalytics({
        externalAccountId: ownerId,
        range,
        fromParam: analyticsRange?.fromParam ?? "",
        toParam: analyticsRange?.toParam ?? "",
      })
    : null;

  const nowIso = new Date().toISOString();
  if (stored) {
    const next: StoredStitchstackPixel = {
      ...stored,
      lastOrderSyncAt: nowIso,
      lastAnalyticsSyncAt: analytics ? nowIso : stored.lastAnalyticsSyncAt,
      ...(analytics
        ? { analyticsCache: { ...analytics, fetchedAt: nowIso } }
        : stored.analyticsCache
          ? { analyticsCache: stored.analyticsCache }
          : {}),
    };
    await saveStoredPixel(ownerId, next);
  } else {
    console.warn("[vendl] Stitchstack order sync completed without local pixel; analytics cache skipped", {
      ownerId,
      upserted: pushed.upserted,
    });
  }

  return { upserted: pushed.upserted, analytics: Boolean(analytics) };
}

/** Owners who already installed the Stitchstack pixel (eligible for cron sync). */
export async function listStitchstackSyncOwnerIds(limit = 200): Promise<string[]> {
  const rows = await prisma.storefront.findMany({
    where: { stitchstackPixel: { not: Prisma.DbNull } },
    select: { ownerId: true, stitchstackPixel: true },
    take: limit,
  });
  return rows
    .filter((row) => Boolean(readStitchstackPixel(row.stitchstackPixel)))
    .map((row) => row.ownerId);
}
