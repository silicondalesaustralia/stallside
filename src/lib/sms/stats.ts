import { prisma } from "@/lib/prisma";

export type SmsOverviewStats = {
  totalMessages: number;
  practiceMessages: number;
  liveOrTestMessages: number;
  delivered: number;
  failed: number;
  marketing: number;
  transactional: number;
  segmentsUsedPractice: number;
};

/**
 * Owner-scoped SMS stats from stored messages (real DB rows).
 * Distinguishes practice (DRY_RUN provider) from genuine/test rows.
 */
export async function loadOwnerSmsOverviewStats(
  ownerId: string,
): Promise<SmsOverviewStats> {
  const rows = await prisma.smsMessage.groupBy({
    by: ["provider", "status", "purpose"],
    where: { ownerId, direction: "OUTBOUND" },
    _count: { _all: true },
    _sum: { segmentCount: true },
  });

  const stats: SmsOverviewStats = {
    totalMessages: 0,
    practiceMessages: 0,
    liveOrTestMessages: 0,
    delivered: 0,
    failed: 0,
    marketing: 0,
    transactional: 0,
    segmentsUsedPractice: 0,
  };

  for (const row of rows) {
    const count = row._count._all;
    const segs = row._sum.segmentCount ?? 0;
    stats.totalMessages += count;
    if (row.purpose === "MARKETING") stats.marketing += count;
    if (row.purpose === "TRANSACTIONAL") stats.transactional += count;
    if (row.status === "DELIVERED") stats.delivered += count;
    if (row.status === "FAILED") stats.failed += count;
    if (row.provider === "DRY_RUN") {
      stats.practiceMessages += count;
      stats.segmentsUsedPractice += segs;
    } else {
      stats.liveOrTestMessages += count;
    }
  }

  return stats;
}
