import { prisma } from "@/lib/prisma";

export type SmsOverviewStats = {
  totalMessages: number;
  practiceMessages: number;
  testMessages: number;
  liveMessages: number;
  delivered: number;
  failed: number;
  marketing: number;
  transactional: number;
  /** Practice credits (segments) deducted this period from stored practice messages. */
  practiceCreditsUsed: number;
};

/**
 * Owner-scoped SMS stats from stored messages (real DB rows).
 * Distinguishes practice (DRY_RUN provider) from genuine/test rows.
 */
export async function loadOwnerSmsOverviewStats(
  ownerId: string,
): Promise<SmsOverviewStats> {
  const rows = await prisma.smsMessage.findMany({
    where: { ownerId, direction: "OUTBOUND" },
    select: {
      provider: true,
      status: true,
      purpose: true,
      segmentCount: true,
      attribution: true,
      idempotencyKey: true,
    },
  });

  const stats: SmsOverviewStats = {
    totalMessages: 0,
    practiceMessages: 0,
    testMessages: 0,
    liveMessages: 0,
    delivered: 0,
    failed: 0,
    marketing: 0,
    transactional: 0,
    practiceCreditsUsed: 0,
  };

  for (const row of rows) {
    stats.totalMessages += 1;
    if (row.purpose === "MARKETING") stats.marketing += 1;
    if (row.purpose === "TRANSACTIONAL") stats.transactional += 1;
    if (row.status === "DELIVERED") stats.delivered += 1;
    if (row.status === "FAILED") stats.failed += 1;
    if (row.provider === "DRY_RUN") {
      stats.practiceMessages += 1;
      stats.practiceCreditsUsed += row.segmentCount;
    } else {
      const attr = (row.attribution ?? "").toLowerCase();
      const key = (row.idempotencyKey ?? "").toLowerCase();
      const isTest = attr.includes("test") || key.startsWith("test:");
      if (isTest) stats.testMessages += 1;
      else stats.liveMessages += 1;
    }
  }

  return stats;
}
